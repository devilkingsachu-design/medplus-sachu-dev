import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { getUltronAudioLevel, isUltronAudioPlaying } from '../utils/ultronAudioEngine';
import type { ActiveThemeColorRefValue } from '../utils/jarvisThemePalette';
import type { HandGestureTarget } from '../utils/useHandGestureControl';
import type { JarvisCoreState } from './JarvisCoreOrb';

interface JarvisHologram3DProps {
  state: JarvisCoreState;
  ambient: boolean;
  className?: string;
  handTargetRef?: React.MutableRefObject<HandGestureTarget>;
  activeThemeColorRef?: React.MutableRefObject<ActiveThemeColorRefValue>;
  isCoreSplitRef?: React.MutableRefObject<boolean>;
  isExplodedRef?: React.MutableRefObject<boolean>;
  openPalmHoldMsRef?: React.MutableRefObject<number>;
}

interface CoreStateMotion {
  latticeSpeed: number;
  bandSpeed: number;
  orbitSpeed: number;
  pulseFreq: number;
  pulseAmp: number;
  targetScale: number;
  bloomStrength: number;
  haloOpacity: number;
}

const BASE_CORE_SCALE = 0.56;
const EXP_CENTER_Y = -0.14;
const EXPLOSION_PARTICLE_COUNT = 1800;

// Exact requested signature palette for the 4-layer core:
// Layer 1: Blinding pure white center (#ffffff)
// Layer 2: Violet-magenta plasma aura (#c084fc inner, #9333ea outer)
// Layer 3: Olive-lime mechanical micro-lattice shell (#a3e635 / #bef264)
// Layer 4: 3 tilted purple orbital ellipses (#a855f7) + 2 white/purple electron nodes each
const SIG_WHITE = 0xffffff;
const SIG_VIOLET_INNER = 0xc084fc;
const SIG_VIOLET_OUTER = 0x9333ea;
const SIG_LIME = 0xa3e635;
const SIG_LIME_BRIGHT = 0xbef264;
const SIG_ORBIT_PURPLE = 0xa855f7;
const SIG_ORBIT_NODE_GLOW = 0xd8b4fe;

const CORE_MOTION_CONFIG: Record<JarvisCoreState, CoreStateMotion> = {
  idle: {
    latticeSpeed: 0.24,
    bandSpeed: 0.36,
    orbitSpeed: 0.58,
    pulseFreq: 1.9,
    pulseAmp: 0.032,
    targetScale: 1.0,
    bloomStrength: 0.52,
    haloOpacity: 0.42,
  },
  listening: {
    latticeSpeed: 0.42,
    bandSpeed: 0.62,
    orbitSpeed: 0.92,
    pulseFreq: 4.5,
    pulseAmp: 0.048,
    targetScale: 1.04,
    bloomStrength: 0.58,
    haloOpacity: 0.48,
  },
  thinking: {
    latticeSpeed: 0.85,
    bandSpeed: 1.25,
    orbitSpeed: 1.55,
    pulseFreq: 6.2,
    pulseAmp: 0.058,
    targetScale: 1.07,
    bloomStrength: 0.64,
    haloOpacity: 0.54,
  },
  speaking: {
    latticeSpeed: 0.98,
    bandSpeed: 1.42,
    orbitSpeed: 1.72,
    pulseFreq: 7.8,
    pulseAmp: 0.068,
    targetScale: 1.10,
    bloomStrength: 0.68,
    haloOpacity: 0.58,
  },
};

function createCrispParticleTexture(): THREE.CanvasTexture {
  const size = 48;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.18, 'rgba(255,255,255,0.92)');
    g.addColorStop(0.42, 'rgba(255,255,255,0.28)');
    g.addColorStop(0.75, 'rgba(255,255,255,0.03)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftRadialGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.14, 'rgba(255,255,255,0.82)');
    g.addColorStop(0.32, 'rgba(255,255,255,0.34)');
    g.addColorStop(0.58, 'rgba(255,255,255,0.08)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Custom additive Fresnel aura shell shader so the violet-magenta glow shells around
 * the white-hot core look seamlessly luminous with zero hard spherical silhouette edge.
 */
function createPlasmaAuraShaderMaterial(hexColor: number, opacity: number, power: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(hexColor) },
      uOpacity: { value: opacity },
      uPower: { value: power },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uPower;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float ndotv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
        float centerGlow = pow(ndotv, uPower);
        float rimAccent = pow(1.0 - ndotv, 2.6) * 0.45 * smoothstep(0.0, 0.25, ndotv);
        float alpha = (centerGlow + rimAccent) * uOpacity;
        gl_FragColor = vec4(uColor * (0.9 + centerGlow * 0.55), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
}

/**
 * Layer 3A: Generates 3,800 fine olive-lime micro-particles arranged in a thick,
 * concentric stepped toroidal/spherical cybernetic lattice shell around the purple aura.
 */
function buildLimeMicroLatticePoints(count: number): THREE.BufferGeometry {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  const cBase = new THREE.Color(SIG_LIME);
  const cBright = new THREE.Color(SIG_LIME_BRIGHT);
  const cTmp = new THREE.Color();

  // Expanded concentric stepped turbine bands spanning r = 1.05 to 3.60
  const bandRadii = [1.08, 1.32, 1.56, 1.82, 2.08, 2.34, 2.60, 2.86, 3.12, 3.36, 3.58];

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const mode = i % 10;
    let x = 0;
    let y = 0;
    let z = 0;
    let brightness = 0.46 + Math.random() * 0.54;

    if (mode < 4) {
      // Stepped toroidal turbine bands (dense concentric rings across r = 1.08..3.58)
      const bandIdx = i % bandRadii.length;
      const bandR = bandRadii[bandIdx] + (Math.random() - 0.5) * 0.08;
      const theta = Math.random() * Math.PI * 2;
      const latBand = (bandIdx - 5) * 0.10 + (Math.random() - 0.5) * 0.12;
      const ringR = bandR * Math.cos(latBand);
      x = Math.cos(theta) * ringR;
      y = Math.sin(latBand) * bandR;
      z = Math.sin(theta) * ringR;
      brightness = 0.54 + Math.random() * 0.46;
    } else if (mode < 7) {
      // Precision spherical micro-lattice grid (quantized latitude/longitude clusters, r = 1.06..3.60)
      const latSteps = 26;
      const lonSteps = 72;
      const lat = ((Math.floor(Math.random() * latSteps) + 0.5) / latSteps - 0.5) * Math.PI * 0.88;
      const lon = (Math.floor(Math.random() * lonSteps) / lonSteps) * Math.PI * 2;
      const r = 1.06 + Math.random() * 2.54;
      const jitter = 0.026;
      x = Math.cos(lat) * Math.cos(lon) * r + (Math.random() - 0.5) * jitter;
      y = Math.sin(lat) * r + (Math.random() - 0.5) * jitter;
      z = Math.cos(lat) * Math.sin(lon) * r + (Math.random() - 0.5) * jitter;
      brightness = 0.34 + Math.random() * 0.62;
    } else {
      // Wide radial torus volume shell keeping a clean dark gap inside r = 1.05 up to r = 3.60
      const majorR = 2.32;
      const minorR = 0.32 + Math.random() * 0.94;
      const u = Math.random() * Math.PI * 2;
      const v = Math.random() * Math.PI * 2;
      const r = Math.max(1.05, Math.min(3.60, majorR + Math.cos(v) * minorR));
      x = Math.cos(u) * r;
      y = Math.sin(v) * minorR * 0.92;
      z = Math.sin(u) * r;
      brightness = 0.40 + Math.random() * 0.54;
    }

    positions[i3] = x;
    positions[i3 + 1] = y;
    positions[i3 + 2] = z;

    cTmp.copy(cBase).lerp(cBright, Math.random() * 0.65);
    colors[i3] = cTmp.r * brightness;
    colors[i3 + 1] = cTmp.g * brightness;
    colors[i3 + 2] = cTmp.b * brightness;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Layer 3B: Generates radial circuit ticks and multi-tiered segmented wireframe rings
 * arranged in concentric stepped bands like a holographic cybernetic turbine.
 */
function buildSteppedTurbineWireframe(
  ringConfigs: Array<{ radius: number; yOffset: number; segs: number; dashRatio: number; tiltX?: number; tiltZ?: number; tickCount?: number; tickLen?: number }>
): THREE.BufferGeometry {
  const verts: number[] = [];
  const colors: number[] = [];

  const cBase = new THREE.Color(SIG_LIME);
  const cBright = new THREE.Color(SIG_LIME_BRIGHT);
  const cTmp = new THREE.Color();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();

  for (const cfg of ringConfigs) {
    e.set(cfg.tiltX ?? 0, 0, cfg.tiltZ ?? 0);
    q.setFromEuler(e);

    // Segmented wireframe ring arcs
    for (let s = 0; s < cfg.segs; s++) {
      // Leave crisp mechanical gaps to form segmented turbine arcs
      const mod = s % 6;
      if (cfg.dashRatio < 1 && mod >= Math.round(cfg.dashRatio * 6)) continue;

      const a0 = (s / cfg.segs) * Math.PI * 2;
      const a1 = ((s + 0.88) / cfg.segs) * Math.PI * 2;
      p0.set(Math.cos(a0) * cfg.radius, cfg.yOffset, Math.sin(a0) * cfg.radius).applyQuaternion(q);
      p1.set(Math.cos(a1) * cfg.radius, cfg.yOffset, Math.sin(a1) * cfg.radius).applyQuaternion(q);

      verts.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
      const intensity = mod === 0 ? 0.95 : 0.62;
      cTmp.copy(mod === 0 ? cBright : cBase);
      colors.push(
        cTmp.r * intensity, cTmp.g * intensity, cTmp.b * intensity,
        cTmp.r * intensity, cTmp.g * intensity, cTmp.b * intensity
      );
    }

    // Radial circuit ticks protruding from the stepped band
    const ticks = cfg.tickCount ?? 0;
    const tLen = cfg.tickLen ?? 0.10;
    for (let t = 0; t < ticks; t++) {
      const a = (t / ticks) * Math.PI * 2;
      const isMajor = t % 4 === 0;
      const inner = cfg.radius - (isMajor ? tLen * 0.65 : tLen * 0.28);
      const outer = cfg.radius + (isMajor ? tLen * 1.15 : tLen * 0.55);
      p0.set(Math.cos(a) * inner, cfg.yOffset, Math.sin(a) * inner).applyQuaternion(q);
      p1.set(Math.cos(a) * outer, cfg.yOffset, Math.sin(a) * outer).applyQuaternion(q);

      verts.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
      const intensity = isMajor ? 0.92 : 0.45;
      cTmp.copy(isMajor ? cBright : cBase);
      colors.push(
        cTmp.r * intensity, cTmp.g * intensity, cTmp.b * intensity,
        cTmp.r * intensity, cTmp.g * intensity, cTmp.b * intensity
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

/**
 * Generates vertical meridian circuit struts linking stepped latitude bands
 * to reinforce the mechanical micro-lattice turbine structure.
 */
function buildMeridianStrutsGeometry(meridians: number, rInner: number, rOuter: number): THREE.BufferGeometry {
  const verts: number[] = [];
  const colors: number[] = [];
  const cBase = new THREE.Color(SIG_LIME);

  for (let m = 0; m < meridians; m++) {
    const lon = (m / meridians) * Math.PI * 2;
    const isMajor = m % 3 === 0;
    const latLimit = isMajor ? 0.68 : 0.42;
    const steps = 4;
    for (let s = -steps; s < steps; s++) {
      if (!isMajor && (s & 1) === 0) continue;
      const lat0 = (s / steps) * latLimit;
      const lat1 = ((s + 0.65) / steps) * latLimit;
      const r0 = isMajor ? rOuter : rInner;
      const r1 = r0 + (isMajor ? 0.05 : 0.02);

      verts.push(
        Math.cos(lat0) * Math.cos(lon) * r0, Math.sin(lat0) * r0, Math.cos(lat0) * Math.sin(lon) * r0,
        Math.cos(lat1) * Math.cos(lon) * r1, Math.sin(lat1) * r1, Math.cos(lat1) * Math.sin(lon) * r1
      );
      const a = isMajor ? 0.58 : 0.34;
      colors.push(
        cBase.r * a, cBase.g * a, cBase.b * a,
        cBase.r * a, cBase.g * a, cBase.b * a
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

/**
 * Generates a crisp wide elliptical orbital line geometry on the XZ plane.
 */
function buildEllipseLoopGeometry(rx: number, rz: number, segments = 160): THREE.BufferGeometry {
  const pts: number[] = [];
  for (let i = 0; i < segments; i++) {
    const t = (i / segments) * Math.PI * 2;
    pts.push(Math.cos(t) * rx, 0, Math.sin(t) * rz);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return geo;
}

/**
 * Rebuilt 4-Layer 3D Jarvis Hologram Core on pure pitch-black (#000000):
 *  - Layer 1: Blinding white-hot inner center sphere (#ffffff) + pinpoint luminosity
 *  - Layer 2: Dual nested translucent violet-magenta plasma aura shells (#c084fc & #9333ea)
 *  - Layer 3: Dense olive-lime mechanical micro-lattice shell (3,800+ fine particles, radial circuit ticks,
 *             concentric stepped segmented wireframe turbine bands & meridian struts in #a3e635 / #bef264)
 *  - Layer 4: 3 tilted purple elliptical orbital rings (#a855f7) each carrying 2 glowing purple/white orbiting nodes
 *
 * Preserves full 360° quaternion touch/mouse rotation, MediaPipe 2-hand 1,800-particle explosion
 * (hiding all solid layers/rings), hand-following drift physics, and 5.0-second open-palm reformation.
 */
export function JarvisHologram3D({
  state,
  ambient,
  className = '',
  handTargetRef,
  activeThemeColorRef,
  isExplodedRef,
  openPalmHoldMsRef,
}: JarvisHologram3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<JarvisCoreState>(state);
  const ambientRef = useRef<boolean>(ambient);
  const handPropRef = useRef(handTargetRef);
  const themePropRef = useRef(activeThemeColorRef);
  const explodedPropRef = useRef(isExplodedRef);
  const reformHoldPropRef = useRef(openPalmHoldMsRef);

  stateRef.current = state;
  ambientRef.current = ambient;
  handPropRef.current = handTargetRef;
  themePropRef.current = activeThemeColorRef;
  explodedPropRef.current = isExplodedRef;
  reformHoldPropRef.current = openPalmHoldMsRef;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2') || probe.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 1);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.cursor = 'grab';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);

    const initialW = Math.max(container.clientWidth, 1);
    const initialH = Math.max(container.clientHeight, 1);
    renderer.setSize(initialW, initialH, false);

    const camera = new THREE.PerspectiveCamera(42, initialW / initialH, 0.1, 80);
    camera.position.set(0, 0, 6.2);

    // Unlimited 360° Quaternion free-rotation state
    const MIN_ZOOM = 1.4;
    const MAX_ZOOM = 13.0;
    let targetZoom = 6.2;
    let currentZoom = 6.2;
    let isDragging = false;
    const activePointers = new Map<number, { x: number; y: number }>();
    let lastPinchDist = 0;
    let lastTwistAngle = 0;
    let angVelX = 0;
    let angVelY = 0;
    let angVelZ = 0;
    const axisX = new THREE.Vector3(1, 0, 0);
    const axisY = new THREE.Vector3(0, 1, 0);
    const axisZ = new THREE.Vector3(0, 0, 1);
    const deltaQuatX = new THREE.Quaternion();
    const deltaQuatY = new THREE.Quaternion();
    const deltaQuatZ = new THREE.Quaternion();
    const deltaRotationQuaternion = new THREE.Quaternion();
    const handEuler = new THREE.Euler();
    const handTargetQuat = new THREE.Quaternion();
    let smoothHandX = 0;
    let smoothHandY = 0;
    let smoothHandRoll = 0;
    let lastDoublePinchDist: number | null = null;

    const rootGroupRefHolder: { group: THREE.Group | null } = { group: null };

    const applyOrbDeltaRotation = (rx: number, ry: number, rz: number) => {
      deltaQuatY.setFromAxisAngle(axisY, ry);
      deltaQuatX.setFromAxisAngle(axisX, rx);
      deltaQuatZ.setFromAxisAngle(axisZ, rz);
      deltaRotationQuaternion.multiplyQuaternions(deltaQuatY, deltaQuatX).multiply(deltaQuatZ);
      rootGroupRefHolder.group?.quaternion.premultiply(deltaRotationQuaternion);
    };

    const getTwoPointerMetrics = () => {
      const pts = Array.from(activePointers.values());
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      return { dist: Math.hypot(dx, dy), angle: Math.atan2(dy, dx) };
    };

    const domEl = renderer.domElement;
    const onPointerDown = (e: PointerEvent) => {
      if (ambientRef.current) return;
      domEl.setPointerCapture?.(e.pointerId);
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size === 1) {
        isDragging = true;
        domEl.style.cursor = 'grabbing';
      } else if (activePointers.size === 2) {
        const metrics = getTwoPointerMetrics();
        lastPinchDist = metrics.dist;
        lastTwistAngle = metrics.angle;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!activePointers.has(e.pointerId)) return;
      const prev = activePointers.get(e.pointerId)!;
      const curr = { x: e.clientX, y: e.clientY };
      activePointers.set(e.pointerId, curr);

      if (activePointers.size === 1 && isDragging) {
        const dx = curr.x - prev.x;
        const dy = curr.y - prev.y;
        const sensitivity = 0.0085;
        if (e.shiftKey) {
          const rz = dx * sensitivity;
          const rx = dy * sensitivity;
          applyOrbDeltaRotation(rx, 0, rz);
          angVelX = rx;
          angVelZ = rz;
          angVelY *= 0.6;
        } else {
          const ry = dx * sensitivity;
          const rx = dy * sensitivity;
          applyOrbDeltaRotation(rx, ry, 0);
          angVelX = rx;
          angVelY = ry;
        }
      } else if (activePointers.size >= 2) {
        const metrics = getTwoPointerMetrics();
        if (lastPinchDist > 0) {
          const pinchDelta = lastPinchDist - metrics.dist;
          targetZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, targetZoom + pinchDelta * 0.015));
        }
        let twistDelta = metrics.angle - lastTwistAngle;
        if (twistDelta > Math.PI) twistDelta -= Math.PI * 2;
        if (twistDelta < -Math.PI) twistDelta += Math.PI * 2;
        applyOrbDeltaRotation(0, 0, -twistDelta);
        angVelZ = -twistDelta * 0.6;
        lastPinchDist = metrics.dist;
        lastTwistAngle = metrics.angle;
      }
    };

    const onPointerUpOrCancel = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      try {
        domEl.releasePointerCapture?.(e.pointerId);
      } catch {
        // Ignore if not captured
      }
      if (activePointers.size === 0) {
        isDragging = false;
        lastPinchDist = 0;
        domEl.style.cursor = 'grab';
      } else if (activePointers.size === 1) {
        lastPinchDist = 0;
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (ambientRef.current) return;
      e.preventDefault();
      targetZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, targetZoom + e.deltaY * 0.0045));
    };

    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('pointermove', onPointerMove);
    domEl.addEventListener('pointerup', onPointerUpOrCancel);
    domEl.addEventListener('pointercancel', onPointerUpOrCancel);
    domEl.addEventListener('wheel', onWheel, { passive: false });

    // Controlled UnrealBloomPass for radiant white-hot core + glowing purple/lime halo
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      try {
        composer = new EffectComposer(renderer);
        composer.addPass(new RenderPass(scene, camera));
        bloomPass = new UnrealBloomPass(
          new THREE.Vector2(initialW, initialH),
          CORE_MOTION_CONFIG[stateRef.current].bloomStrength,
          0.34,
          0.32
        );
        composer.addPass(bloomPass);
      } catch {
        composer = null;
        bloomPass = null;
      }
    }

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(res: T): T => {
      disposables.push(res);
      return res;
    };

    const crispParticleTex = track(createCrispParticleTexture());
    const softGlowTex = track(createSoftRadialGlowTexture());

    const rootGroup = new THREE.Group();
    rootGroup.scale.setScalar(BASE_CORE_SCALE);
    rootGroup.position.set(0, EXP_CENTER_Y, 0);
    rootGroupRefHolder.group = rootGroup;
    scene.add(rootGroup);

    // =========================================================================
    // LAYER 1: Compact Pinpoint White-Hot Center (radius = 0.28, #ffffff)
    // =========================================================================
    const whiteCoreGeo = track(new THREE.SphereGeometry(0.28, 36, 36));
    const whiteCoreMat = track(
      new THREE.MeshBasicMaterial({
        color: SIG_WHITE,
        transparent: true,
        opacity: 1.0,
      })
    );
    const whiteCoreMesh = new THREE.Mesh(whiteCoreGeo, whiteCoreMat);
    rootGroup.add(whiteCoreMesh);

    const whiteCoreSpriteMat = track(
      new THREE.SpriteMaterial({
        map: softGlowTex,
        color: SIG_WHITE,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const whiteCoreSprite = new THREE.Sprite(whiteCoreSpriteMat);
    whiteCoreSprite.scale.set(0.72, 0.72, 1);
    rootGroup.add(whiteCoreSprite);

    const corePointLight = new THREE.PointLight(SIG_VIOLET_INNER, 1.8, 10);
    rootGroup.add(corePointLight);

    // =========================================================================
    // LAYER 2: Tight Translucent Violet-Magenta Halo (r = 0.45 / 0.68, opacity = 0.38)
    // Clean dark gap separates the inner halo from the outer lime turbine shell (r = 1.05..2.25)
    // =========================================================================
    const innerAuraGeo = track(new THREE.SphereGeometry(0.45, 36, 36));
    const innerAuraMat = track(createPlasmaAuraShaderMaterial(SIG_VIOLET_INNER, 0.38, 2.0));
    const innerAuraShell = new THREE.Mesh(innerAuraGeo, innerAuraMat);
    rootGroup.add(innerAuraShell);

    const outerAuraGeo = track(new THREE.SphereGeometry(0.68, 36, 36));
    const outerAuraMat = track(createPlasmaAuraShaderMaterial(SIG_VIOLET_OUTER, 0.38, 2.65));
    const outerAuraShell = new THREE.Mesh(outerAuraGeo, outerAuraMat);
    rootGroup.add(outerAuraShell);

    const purpleHaloMat = track(
      new THREE.SpriteMaterial({
        map: softGlowTex,
        color: SIG_VIOLET_INNER,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const purpleHaloSprite = new THREE.Sprite(purpleHaloMat);
    purpleHaloSprite.scale.set(1.42, 1.42, 1);
    rootGroup.add(purpleHaloSprite);

    const deepPurpleHaloMat = track(
      new THREE.SpriteMaterial({
        map: softGlowTex,
        color: SIG_VIOLET_OUTER,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const deepPurpleHaloSprite = new THREE.Sprite(deepPurpleHaloMat);
    deepPurpleHaloSprite.scale.set(1.88, 1.88, 1);
    rootGroup.add(deepPurpleHaloSprite);

    // =========================================================================
    // LAYER 3: Expanded Olive-Lime Mechanical Turbine Shell (r = 1.05..3.60)
    // 13,500 ultra-fine micro-particles (size = 0.016) + outer circuit arcs & radial ticks
    // =========================================================================
    const latticeGroup = new THREE.Group();
    rootGroup.add(latticeGroup);

    const latticePointsGeo = track(buildLimeMicroLatticePoints(13500));
    const latticePointsMat = track(
      new THREE.PointsMaterial({
        map: crispParticleTex,
        color: 0xffffff,
        vertexColors: true,
        size: 0.016,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    const latticePoints = new THREE.Points(latticePointsGeo, latticePointsMat);
    latticeGroup.add(latticePoints);

    // Concentric circuit wireframe arcs (r = 1.08 .. 3.58) with radial harmonic ticks
    const bandGroupA = new THREE.Group();
    const bandGeoA = track(
      buildSteppedTurbineWireframe([
        { radius: 1.08, yOffset: 0.0, segs: 120, dashRatio: 0.72, tickCount: 60, tickLen: 0.09 },
        { radius: 1.38, yOffset: 0.07, segs: 132, dashRatio: 0.64, tickCount: 72, tickLen: 0.11 },
        { radius: 1.68, yOffset: -0.07, segs: 144, dashRatio: 0.60, tickCount: 84, tickLen: 0.12 },
        { radius: 1.98, yOffset: 0.0, segs: 156, dashRatio: 0.56, tickCount: 96, tickLen: 0.13 },
        { radius: 2.30, yOffset: 0.06, segs: 168, dashRatio: 0.52, tickCount: 108, tickLen: 0.14 },
        { radius: 2.62, yOffset: -0.06, segs: 180, dashRatio: 0.48, tickCount: 108, tickLen: 0.15 },
        { radius: 2.94, yOffset: 0.04, segs: 192, dashRatio: 0.44, tickCount: 120, tickLen: 0.16 },
        { radius: 3.26, yOffset: -0.04, segs: 204, dashRatio: 0.40, tickCount: 120, tickLen: 0.15 },
        { radius: 3.56, yOffset: 0.0, segs: 216, dashRatio: 0.36, tickCount: 144, tickLen: 0.14 },
      ])
    );
    const bandMatA = track(
      new THREE.LineBasicMaterial({
        color: 0xffffff,
        vertexColors: true,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    bandGroupA.add(new THREE.LineSegments(bandGeoA, bandMatA));

    // Crisp radial spoke lines connecting inner ring (1.05) across to outer turbine ring (3.58)
    const spokeVerts: number[] = [];
    const spokeColors: number[] = [];
    const spokeColorBase = new THREE.Color(SIG_LIME);
    const spokeColorBright = new THREE.Color(SIG_LIME_BRIGHT);
    const spokeCount = 60;
    for (let s = 0; s < spokeCount; s++) {
      const ang = (s / spokeCount) * Math.PI * 2;
      const isMajor = s % 5 === 0;
      const rStart = isMajor ? 1.05 : 1.48;
      const rEnd = isMajor ? 3.58 : 3.12;
      const yTilt = isMajor ? 0.0 : Math.sin(ang * 4) * 0.18;
      spokeVerts.push(
        Math.cos(ang) * rStart, yTilt, Math.sin(ang) * rStart,
        Math.cos(ang) * rEnd, -yTilt, Math.sin(ang) * rEnd
      );
      const col = isMajor ? spokeColorBright : spokeColorBase;
      const a = isMajor ? 0.56 : 0.26;
      spokeColors.push(col.r * a, col.g * a, col.b * a, col.r * (a * 0.42), col.g * (a * 0.42), col.b * (a * 0.42));
    }
    const spokeGeo = track(new THREE.BufferGeometry());
    spokeGeo.setAttribute('position', new THREE.Float32BufferAttribute(spokeVerts, 3));
    spokeGeo.setAttribute('color', new THREE.Float32BufferAttribute(spokeColors, 3));
    const spokeMat = track(
      new THREE.LineBasicMaterial({
        color: 0xffffff,
        vertexColors: true,
        transparent: true,
        opacity: 0.64,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    bandGroupA.add(new THREE.LineSegments(spokeGeo, spokeMat));
    latticeGroup.add(bandGroupA);

    // Stepped tilted outer turbine band set B & vertical meridian struts (spanning 1.36..3.42)
    const bandGroupB = new THREE.Group();
    const bandGeoB = track(
      buildSteppedTurbineWireframe([
        { radius: 1.36, yOffset: 0.36, segs: 108, dashRatio: 0.54, tiltX: 0.16, tickCount: 44, tickLen: 0.08 },
        { radius: 1.36, yOffset: -0.36, segs: 108, dashRatio: 0.54, tiltX: -0.16, tickCount: 44, tickLen: 0.08 },
        { radius: 2.08, yOffset: 0.28, segs: 140, dashRatio: 0.48, tiltZ: 0.24, tickCount: 64, tickLen: 0.11 },
        { radius: 2.08, yOffset: -0.28, segs: 140, dashRatio: 0.48, tiltZ: -0.24, tickCount: 64, tickLen: 0.11 },
        { radius: 2.82, yOffset: 0.16, segs: 168, dashRatio: 0.42, tiltX: 0.28, tiltZ: -0.22, tickCount: 72, tickLen: 0.13 },
        { radius: 2.82, yOffset: -0.16, segs: 168, dashRatio: 0.42, tiltX: -0.28, tiltZ: 0.22, tickCount: 72, tickLen: 0.13 },
        { radius: 3.42, yOffset: 0.0, segs: 196, dashRatio: 0.38, tiltX: 0.36, tiltZ: -0.28, tickCount: 84, tickLen: 0.14 },
      ])
    );
    const bandMatB = track(
      new THREE.LineBasicMaterial({
        color: 0xffffff,
        vertexColors: true,
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    bandGroupB.add(new THREE.LineSegments(bandGeoB, bandMatB));

    const meridianGeo = track(buildMeridianStrutsGeometry(54, 1.24, 3.22));
    const meridianMat = track(
      new THREE.LineBasicMaterial({
        color: 0xffffff,
        vertexColors: true,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    bandGroupB.add(new THREE.LineSegments(meridianGeo, meridianMat));
    latticeGroup.add(bandGroupB);

    // =========================================================================
    // LAYER 4: 3 Tilted Purple Orbital Ellipses (#a855f7, rx = 3.75, rz = 1.75) + 2 Electron Nodes Each
    // =========================================================================
    const orbitConfigs = [
      { rx: 3.75, rz: 1.75, rot: [0.34, 0.28, 0.42] as const, speed: 0.92, phaseOffset: 0.0 },
      { rx: 3.86, rz: 1.82, rot: [-0.48, 0.88, -0.58] as const, speed: -0.76, phaseOffset: 1.1 },
      { rx: 3.68, rz: 1.69, rot: [0.74, -0.62, 0.18] as const, speed: 1.08, phaseOffset: 2.3 },
    ];

    const electronNodeGeo = track(new THREE.SphereGeometry(0.035, 14, 14));
    const electronCoreMat = track(
      new THREE.MeshBasicMaterial({
        color: SIG_WHITE,
        transparent: true,
        opacity: 1.0,
      })
    );
    const electronGlowMat = track(
      new THREE.SpriteMaterial({
        map: softGlowTex,
        color: SIG_ORBIT_NODE_GLOW,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const electronOuterGlowMat = track(
      new THREE.SpriteMaterial({
        map: softGlowTex,
        color: SIG_ORBIT_PURPLE,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const orbitLineMat = track(
      new THREE.LineBasicMaterial({
        color: SIG_ORBIT_PURPLE,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const orbitLineInnerMat = track(
      new THREE.LineBasicMaterial({
        color: SIG_VIOLET_INNER,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

    const orbitEntries: Array<{
      group: THREE.Group;
      rx: number;
      rz: number;
      speed: number;
      phaseOffset: number;
      nodes: [THREE.Group, THREE.Group];
    }> = [];

    for (const oc of orbitConfigs) {
      const oGroup = new THREE.Group();
      oGroup.rotation.set(oc.rot[0], oc.rot[1], oc.rot[2]);

      const loopGeo = track(buildEllipseLoopGeometry(oc.rx, oc.rz, 160));
      oGroup.add(new THREE.LineLoop(loopGeo, orbitLineMat));

      const loopInnerGeo = track(buildEllipseLoopGeometry(oc.rx * 0.975, oc.rz * 0.975, 160));
      oGroup.add(new THREE.LineLoop(loopInnerGeo, orbitLineInnerMat));

      const makeElectronNode = () => {
        const node = new THREE.Group();
        const core = new THREE.Mesh(electronNodeGeo, electronCoreMat);
        node.add(core);
        const innerHalo = new THREE.Sprite(electronGlowMat);
        innerHalo.scale.set(0.14, 0.14, 1);
        node.add(innerHalo);
        const outerHalo = new THREE.Sprite(electronOuterGlowMat);
        outerHalo.scale.set(0.25, 0.25, 1);
        node.add(outerHalo);
        oGroup.add(node);
        return node;
      };

      const n0 = makeElectronNode();
      const n1 = makeElectronNode();
      rootGroup.add(oGroup);

      orbitEntries.push({
        group: oGroup,
        rx: oc.rx,
        rz: oc.rz,
        speed: oc.speed,
        phaseOffset: oc.phaseOffset,
        nodes: [n0, n1],
      });
    }

    // Bright expanding shockwave ring triggered when the 4-layer core reforms/re-ignites
    const fusionRingGeo = track(new THREE.TorusGeometry(0.45, 0.024, 10, 84));
    const fusionRingMat = track(
      new THREE.MeshBasicMaterial({
        color: SIG_WHITE,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const fusionRing = new THREE.Mesh(fusionRingGeo, fusionRingMat);
    fusionRing.visible = false;
    scene.add(fusionRing);

    // =========================================================================
    // 1,800-PARTICLE FREE-FLOATING EXPLOSION & 5.0s REFORMATION CLOUD
    // (Preserves 2-hand pull-apart explosion + hand follow + 5.0s open-palm reform)
    // =========================================================================
    const expPos = new Float32Array(EXPLOSION_PARTICLE_COUNT * 3);
    const expVel = new Float32Array(EXPLOSION_PARTICLE_COUNT * 3);
    const expHome = new Float32Array(EXPLOSION_PARTICLE_COUNT * 3);
    const expColors = new Float32Array(EXPLOSION_PARTICLE_COUNT * 3);
    const expSeeds = new Float32Array(EXPLOSION_PARTICLE_COUNT);

    const cExpLime = new THREE.Color(SIG_LIME_BRIGHT);
    const cExpPurple = new THREE.Color(SIG_VIOLET_INNER);
    const cExpMix = new THREE.Color();

    for (let i = 0; i < EXPLOSION_PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = i % 3 === 0 ? 0.65 + Math.random() * 0.6 : 1.05 + Math.random() * 0.85;

      const hx = Math.sin(phi) * Math.cos(theta) * r;
      const hy = Math.cos(phi) * r;
      const hz = Math.sin(phi) * Math.sin(theta) * r;

      expHome[i3] = hx;
      expHome[i3 + 1] = hy;
      expHome[i3 + 2] = hz;

      expPos[i3] = hx;
      expPos[i3 + 1] = hy + EXP_CENTER_Y;
      expPos[i3 + 2] = hz;

      expSeeds[i] = Math.random() * Math.PI * 2;

      const brightness = 0.42 + Math.pow(Math.random(), 1.15) * 0.58;
      // Signature lime + violet mix inside the exploded free-particle cloud
      cExpMix.copy(i % 2 === 0 ? cExpLime : cExpPurple);
      expColors[i3] = cExpMix.r * brightness;
      expColors[i3 + 1] = cExpMix.g * brightness;
      expColors[i3 + 2] = cExpMix.b * brightness;
    }

    const expGeo = track(new THREE.BufferGeometry());
    expGeo.setAttribute('position', new THREE.BufferAttribute(expPos, 3));
    expGeo.setAttribute('color', new THREE.BufferAttribute(expColors, 3));
    const expMat = track(
      new THREE.PointsMaterial({
        map: crispParticleTex,
        color: 0xffffff,
        vertexColors: true,
        size: 0.056,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    const expPoints = new THREE.Points(expGeo, expMat);
    expPoints.frustumCulled = false;
    scene.add(expPoints);
    const expPosAttr = expGeo.getAttribute('position') as THREE.BufferAttribute;

    // Reusable color objects (zero GC in loop)
    const sigWhiteColor = new THREE.Color(SIG_WHITE);
    const sigInnerViolet = new THREE.Color(SIG_VIOLET_INNER);
    const sigOuterViolet = new THREE.Color(SIG_VIOLET_OUTER);
    const sigOrbitPurple = new THREE.Color(SIG_ORBIT_PURPLE);
    const liveInnerAura = new THREE.Color(SIG_VIOLET_INNER);
    const liveOuterAura = new THREE.Color(SIG_VIOLET_OUTER);
    const liveOrbitPurple = new THREE.Color(SIG_ORBIT_PURPLE);
    const themeTint = new THREE.Color();

    let wasExploded = false;
    let explosionFlash = 0;
    let lastFusionCount = 0;
    let fusionFlash = 0;
    let reformIgnitionScale = 1.0;
    let expOrbitAngle = 0;

    const initCfg = CORE_MOTION_CONFIG[stateRef.current];
    let currentLatticeSpeed = initCfg.latticeSpeed;
    let currentBandSpeed = initCfg.bandSpeed;
    let currentOrbitSpeed = initCfg.orbitSpeed;
    let currentBloom = initCfg.bloomStrength;
    let currentHaloOpacity = initCfg.haloOpacity;
    let currentCoreScale = initCfg.targetScale;

    let rafId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;

    const renderFrame = () => {
      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(rafId);
    };
    const handleContextRestored = () => {
      if (!disposed) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(animate);
      }
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const animate = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const activeState = stateRef.current;
      const cfg = CORE_MOTION_CONFIG[activeState];
      const liveAudioLevel = getUltronAudioLevel();
      const usingLiveAnalyser = activeState === 'speaking' && (isUltronAudioPlaying() || liveAudioLevel > 0.02);

      const speechSurge =
        activeState === 'speaking'
          ? usingLiveAnalyser
            ? liveAudioLevel * 0.16
            : 0.05 * Math.sin(elapsed * 10.5) + 0.028 * Math.sin(elapsed * 17.5)
          : activeState === 'thinking'
            ? 0.036 * Math.sin(elapsed * 7.2)
            : activeState === 'listening'
              ? 0.026 * Math.sin(elapsed * 5.2)
              : 0.012 * Math.sin(elapsed * 1.4);

      const dampFast = Math.min(1, dt * 6.5);
      currentLatticeSpeed += (cfg.latticeSpeed + (usingLiveAnalyser ? liveAudioLevel * 0.85 : 0) - currentLatticeSpeed) * dampFast;
      currentBandSpeed += (cfg.bandSpeed + (usingLiveAnalyser ? liveAudioLevel * 1.0 : 0) - currentBandSpeed) * dampFast;
      currentOrbitSpeed += (cfg.orbitSpeed + (usingLiveAnalyser ? liveAudioLevel * 0.9 : 0) - currentOrbitSpeed) * dampFast;
      currentHaloOpacity += (cfg.haloOpacity - currentHaloOpacity) * dampFast;
      currentCoreScale += (cfg.targetScale + speechSurge - currentCoreScale) * Math.min(1, dt * (usingLiveAnalyser ? 11.5 : 5.5));

      // Keep exact signature Violet-Magenta / Lime-Olive / Purple palette in idle Auto mode,
      // gently blending subtle reactive energy when speaking/thinking/manual override is active.
      const liveTheme = themePropRef.current?.current;
      const isReactiveState = activeState === 'speaking' || activeState === 'thinking';
      const tintAmount = liveTheme && isReactiveState ? 0.24 : 0.0;

      if (liveTheme && tintAmount > 0) {
        themeTint.copy(liveTheme.primary);
        liveInnerAura.copy(sigInnerViolet).lerp(themeTint, tintAmount);
        liveOuterAura.copy(sigOuterViolet).lerp(themeTint, tintAmount * 0.85);
        liveOrbitPurple.copy(sigOrbitPurple).lerp(themeTint, tintAmount * 0.7);
      } else {
        liveInnerAura.copy(sigInnerViolet);
        liveOuterAura.copy(sigOuterViolet);
        liveOrbitPurple.copy(sigOrbitPurple);
      }

      innerAuraMat.uniforms.uColor.value.copy(liveInnerAura);
      outerAuraMat.uniforms.uColor.value.copy(liveOuterAura);
      purpleHaloMat.color.copy(liveInnerAura);
      deepPurpleHaloMat.color.copy(liveOuterAura);
      orbitLineMat.color.copy(liveOrbitPurple);
      orbitLineInnerMat.color.copy(liveInnerAura);
      electronOuterGlowMat.color.copy(liveOrbitPurple);
      corePointLight.color.copy(liveInnerAura);

      // Smooth breathing pulse for Layer 1 & Layer 2
      const pulse = 1 + Math.sin(elapsed * cfg.pulseFreq) * cfg.pulseAmp + speechSurge * 0.45;
      whiteCoreMesh.scale.setScalar(pulse);
      whiteCoreSprite.scale.setScalar(0.64 + pulse * 0.10);
      innerAuraShell.scale.setScalar(0.98 + pulse * 0.04);
      outerAuraShell.scale.setScalar(0.98 + pulse * 0.05);
      purpleHaloMat.opacity = Math.min(0.38, currentHaloOpacity * 0.58 + speechSurge * 0.16);
      deepPurpleHaloMat.opacity = Math.min(0.28, currentHaloOpacity * 0.42 + speechSurge * 0.12);

      // Layer 3: Counter-rotating stepped olive-lime mechanical micro-lattice turbine
      latticePoints.rotation.y += dt * currentLatticeSpeed * 0.72;
      latticePoints.rotation.x += dt * currentLatticeSpeed * 0.16;
      bandGroupA.rotation.y -= dt * currentBandSpeed * 0.88;
      bandGroupA.rotation.z = Math.sin(elapsed * 0.42) * 0.14;
      bandGroupB.rotation.y += dt * currentBandSpeed * 0.62;
      bandGroupB.rotation.x += dt * currentBandSpeed * 0.24;

      // Layer 4: 3 tilted purple orbital ellipses + 2 smooth white/purple electron nodes each
      for (let i = 0; i < orbitEntries.length; i++) {
        const entry = orbitEntries[i];
        const phase = elapsed * entry.speed * currentOrbitSpeed + entry.phaseOffset;
        const n0 = entry.nodes[0];
        const n1 = entry.nodes[1];

        n0.position.set(Math.cos(phase) * entry.rx, 0, Math.sin(phase) * entry.rz);
        n1.position.set(Math.cos(phase + Math.PI) * entry.rx, 0, Math.sin(phase + Math.PI) * entry.rz);
        entry.group.rotation.y += dt * (i % 2 === 0 ? 0.06 : -0.05) * currentOrbitSpeed;
      }

      if (bloomPass) {
        currentBloom += (cfg.bloomStrength + speechSurge * 0.45 - currentBloom) * Math.min(1, dt * 6.0);
        bloomPass.strength = Math.min(0.84, Math.max(0.38, currentBloom));
      }

      rootGroup.position.y = ambientRef.current ? 0 : Math.sin(elapsed * 1.15) * 0.035 + EXP_CENTER_Y;

      // MediaPipe Hand Tracking + 2-Hand Explosion + 5.0-Second Open-Palm Reformation
      const hand = handPropRef.current?.current;
      const handDriving = Boolean(hand && hand.active && !isDragging && !ambientRef.current);

      if (hand && hand.fusionPulseCount > lastFusionCount) {
        lastFusionCount = hand.fusionPulseCount;
        fusionFlash = 1.0;
        reformIgnitionScale = 0.16;
        fusionRing.visible = true;
        fusionRing.position.set(0, ambientRef.current ? 0 : EXP_CENTER_Y, 0);
      }

      const isExploded =
        !ambientRef.current &&
        Boolean(explodedPropRef.current?.current ?? hand?.isExploded ?? false);
      const reformHoldMs = reformHoldPropRef.current?.current ?? hand?.openPalmHoldMs ?? 0;
      const reformProgress = isExploded ? Math.min(1, Math.max(0, reformHoldMs / 5000)) : 0;

      if (isExploded && !wasExploded) {
        wasExploded = true;
        explosionFlash = 1.0;
        for (let i = 0; i < EXPLOSION_PARTICLE_COUNT; i++) {
          const i3 = i * 3;
          let dx = expPos[i3];
          let dy = expPos[i3 + 1] - EXP_CENTER_Y;
          let dz = expPos[i3 + 2];
          const len = Math.max(0.08, Math.hypot(dx, dy, dz));
          dx /= len;
          dy /= len;
          dz /= len;

          const burstSpeed = 3.0 + Math.random() * 4.5;
          const swirlX = -dz * (0.9 + Math.random() * 1.5);
          const swirlZ = dx * (0.9 + Math.random() * 1.5);
          expVel[i3] = dx * burstSpeed + swirlX + (Math.random() - 0.5) * 1.2;
          expVel[i3 + 1] = dy * burstSpeed * 0.72 + (Math.random() - 0.5) * 1.4;
          expVel[i3 + 2] = dz * burstSpeed + swirlZ + (Math.random() - 0.5) * 1.1;
        }
      } else if (!isExploded && wasExploded) {
        wasExploded = false;
        fusionFlash = 1.0;
        reformIgnitionScale = 0.16;
        fusionRing.visible = true;
        fusionRing.position.set(0, ambientRef.current ? 0 : EXP_CENTER_Y, 0);
      }

      if (isExploded) {
        // Completely hide ALL 4 layers of the solid core, lime lattice, and purple ellipses while exploded!
        rootGroup.visible = false;
        expMat.opacity = Math.min(1.0, 0.90 + reformProgress * 0.10);
        expMat.size = 0.062 + reformProgress * 0.014;

        if (explosionFlash > 0.01) {
          explosionFlash = Math.max(0, explosionFlash - dt * 2.4);
          if (bloomPass) {
            bloomPass.strength = Math.min(0.98, bloomPass.strength + explosionFlash * 0.50);
          }
        }

        const hasTwoHands = Boolean(hand && hand.active && hand.handCount === 2 && hand.leftHand && hand.rightHand);
        const hasOneHand = Boolean(hand && hand.active && hand.handCount === 1 && (hand.leftHand || hand.rightHand));
        const singleHandPose = hand?.leftHand ?? hand?.rightHand ?? null;

        const leftHandX = hand?.leftHand ? hand.leftHand.x * 2.25 : 0;
        const leftHandY = hand?.leftHand ? -hand.leftHand.y * 1.15 + EXP_CENTER_Y : EXP_CENTER_Y;
        const leftHandZ = hand?.leftHand ? hand.leftHand.z * 1.2 : 0;

        const rightHandX = hand?.rightHand ? hand.rightHand.x * 2.25 : 0;
        const rightHandY = hand?.rightHand ? -hand.rightHand.y * 1.15 + EXP_CENTER_Y : EXP_CENTER_Y;
        const rightHandZ = hand?.rightHand ? hand.rightHand.z * 1.2 : 0;

        const oneHandX = singleHandPose ? singleHandPose.x * 2.25 : 0;
        const oneHandY = singleHandPose ? -singleHandPose.y * 1.15 + EXP_CENTER_Y : EXP_CENTER_Y;
        const oneHandZ = singleHandPose ? singleHandPose.z * 1.2 : 0;

        const reformEase = reformProgress * reformProgress;
        const damp = Math.exp(-dt * (1.8 + reformEase * 3.8));
        const homeScale = Math.max(0.28, 1.0 - reformEase * 0.58);
        const handPullStrength = (hasTwoHands || hasOneHand ? 3.2 : 0) * (1 - reformEase * 0.92);
        const centerPullStrength = (hasTwoHands || hasOneHand ? 0.0 : 0.26) + reformEase * 12.0;
        const driftAmp = (1 - reformEase * 0.78) * 1.25;

        for (let i = 0; i < EXPLOSION_PARTICLE_COUNT; i++) {
          const i3 = i * 3;
          const seed = expSeeds[i];
          const px = expPos[i3];
          const py = expPos[i3 + 1];
          const pz = expPos[i3 + 2];

          let vx = expVel[i3];
          let vy = expVel[i3 + 1];
          let vz = expVel[i3 + 2];

          vx += Math.sin(elapsed * 1.1 + seed + py * 0.9) * driftAmp * dt;
          vy += Math.cos(elapsed * 0.95 + seed * 1.3 + px * 0.8) * driftAmp * dt;
          vz += Math.sin(elapsed * 0.85 + seed * 0.7 + px * 0.6) * driftAmp * 0.85 * dt;

          if (handPullStrength > 0.02) {
            let tx = oneHandX;
            let ty = oneHandY;
            let tz = oneHandZ;
            if (hasTwoHands) {
              if ((i & 1) === 0) {
                tx = leftHandX;
                ty = leftHandY;
                tz = leftHandZ;
              } else {
                tx = rightHandX;
                ty = rightHandY;
                tz = rightHandZ;
              }
            }
            const dx = tx - px;
            const dy = ty - py;
            const dz = tz - pz;
            const dLen = Math.max(0.25, Math.hypot(dx, dy, dz));
            const swirlScale = 0.55 * (1 - reformEase);
            vx += (dx * handPullStrength + (-dz / dLen) * swirlScale) * dt;
            vy += (dy * handPullStrength + (dx / dLen) * swirlScale * 0.35) * dt;
            vz += (dz * handPullStrength + (dx / dLen) * swirlScale) * dt;
          }

          if (centerPullStrength > 0.01) {
            const hx = expHome[i3] * homeScale;
            const hy = expHome[i3 + 1] * homeScale + EXP_CENTER_Y;
            const hz = expHome[i3 + 2] * homeScale;
            vx += (hx - px) * centerPullStrength * dt;
            vy += (hy - py) * centerPullStrength * dt;
            vz += (hz - pz) * centerPullStrength * dt;
          }

          vx *= damp;
          vy *= damp;
          vz *= damp;

          let nx = px + vx * dt;
          let ny = py + vy * dt;
          let nz = pz + vz * dt;

          const distFromOrigin = Math.hypot(nx, ny - EXP_CENTER_Y, nz);
          if (distFromOrigin > 4.6) {
            const push = (4.6 - distFromOrigin) * 0.15;
            nx += (nx / distFromOrigin) * push;
            ny += ((ny - EXP_CENTER_Y) / distFromOrigin) * push;
            nz += (nz / distFromOrigin) * push;
            vx *= 0.82;
            vy *= 0.82;
            vz *= 0.82;
          }

          expPos[i3] = nx;
          expPos[i3 + 1] = ny;
          expPos[i3 + 2] = nz;
          expVel[i3] = vx;
          expVel[i3 + 1] = vy;
          expVel[i3 + 2] = vz;
        }
        expPosAttr.needsUpdate = true;

        // Apply double-pinch locked zoom (2x sensitivity) even while exploded if both hands are pinched
        if (handDriving && hand && hand.handCount === 2 && hand.isDoublePinchZoom) {
          if (lastDoublePinchDist !== null) {
            const distDelta = hand.doublePinchDistance - lastDoublePinchDist;
            targetZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, targetZoom - distDelta * 24.0));
          }
          lastDoublePinchDist = hand.doublePinchDistance;
        } else {
          lastDoublePinchDist = null;
        }
      } else {
        // Unified 4-layer core mode: hide/subtle-drift explosion cloud tightly around core
        expOrbitAngle += dt * 0.18;
        const cosA = Math.cos(expOrbitAngle);
        const sinA = Math.sin(expOrbitAngle);
        const follow = Math.min(1, dt * 6.5);
        const yCenter = ambientRef.current ? 0 : EXP_CENTER_Y;
        const shellScale = ambientRef.current ? 0.85 : 0.78;

        expMat.opacity = ambientRef.current ? 0.22 : 0.28;
        expMat.size = 0.036;

        for (let i = 0; i < EXPLOSION_PARTICLE_COUNT; i++) {
          const i3 = i * 3;
          const hx = expHome[i3] * shellScale;
          const hy = expHome[i3 + 1] * shellScale;
          const hz = expHome[i3 + 2] * shellScale;
          const rx = hx * cosA - hz * sinA;
          const rz = hx * sinA + hz * cosA;
          const ry = hy + yCenter;

          expPos[i3] += (rx - expPos[i3]) * follow;
          expPos[i3 + 1] += (ry - expPos[i3 + 1]) * follow;
          expPos[i3 + 2] += (rz - expPos[i3 + 2]) * follow;
          expVel[i3] = 0;
          expVel[i3 + 1] = 0;
          expVel[i3 + 2] = 0;
        }
        expPosAttr.needsUpdate = true;

        reformIgnitionScale += (1.0 - reformIgnitionScale) * Math.min(1, dt * 6.5);
        rootGroup.visible = true;
        rootGroup.scale.setScalar(
          Math.max(0.01, BASE_CORE_SCALE * currentCoreScale * reformIgnitionScale)
        );
      }

      // Bright shockwave pulse ring on reformation re-ignition
      if (fusionFlash > 0.01) {
        fusionFlash = Math.max(0, fusionFlash - dt * 1.75);
        const expand = 1 + (1 - fusionFlash) * 4.5;
        fusionRing.scale.setScalar(expand * BASE_CORE_SCALE * 1.5);
        fusionRingMat.opacity = fusionFlash * 0.92;
        fusionRingMat.color.copy(liveInnerAura).lerp(sigWhiteColor, 0.55);
        if (bloomPass) {
          bloomPass.strength = Math.min(0.96, bloomPass.strength + fusionFlash * 0.42);
        }
      } else {
        fusionRing.visible = false;
        fusionRingMat.opacity = 0;
      }

      if (handDriving && hand && !isExploded) {
        const handLerp = Math.min(1, dt * 7.5);
        smoothHandX += (hand.handX - smoothHandX) * handLerp;
        smoothHandY += (hand.handY - smoothHandY) * handLerp;
        smoothHandRoll += (hand.handRoll - smoothHandRoll) * handLerp;

        handEuler.set(smoothHandY * 1.35, smoothHandX * Math.PI, -smoothHandRoll * 0.85, 'YXZ');
        handTargetQuat.setFromEuler(handEuler);
        rootGroup.quaternion.slerp(handTargetQuat, Math.min(1, dt * 8.5));

        // Precision zoom rule (2x sensitivity, range 1.4..13.0):
        // - 1 hand visible -> strictly rotate X/Y/Z (NO zoom)
        // - 2 hands visible -> zoom ONLY when BOTH hands have thumb+index pinched (< 0.065)
        //   pulling pinched hands apart zooms IN; bringing closer together zooms OUT.
        if (hand.handCount === 2 && hand.isDoublePinchZoom) {
          if (lastDoublePinchDist !== null) {
            const distDelta = hand.doublePinchDistance - lastDoublePinchDist;
            targetZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, targetZoom - distDelta * 24.0));
          }
          lastDoublePinchDist = hand.doublePinchDistance;
        } else {
          lastDoublePinchDist = null;
        }

        angVelX = 0;
        angVelY = 0;
        angVelZ = 0;
      } else {
        if (!isExploded) {
          lastDoublePinchDist = null;
        }
        if (!isDragging) {
          const speedMag = Math.abs(angVelX) + Math.abs(angVelY) + Math.abs(angVelZ);
          if (speedMag > 0.0001) {
            applyOrbDeltaRotation(angVelX, angVelY, angVelZ);
            const damping = Math.exp(-dt * 4.4);
            angVelX *= damping;
            angVelY *= damping;
            angVelZ *= damping;
          } else {
            angVelX = 0;
            angVelY = 0;
            angVelZ = 0;
          }
        }
      }

      currentZoom += (targetZoom - currentZoom) * Math.min(1, dt * 8.5);
      camera.position.z = currentZoom;

      renderFrame();
    };

    const resizeObserver = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      composer?.setSize(w, h);
      bloomPass?.setSize(w, h);
    });
    resizeObserver.observe(container);

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('pointermove', onPointerMove);
      domEl.removeEventListener('pointerup', onPointerUpOrCancel);
      domEl.removeEventListener('pointercancel', onPointerUpOrCancel);
      domEl.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      bloomPass?.dispose();
      composer?.dispose();
      for (const item of disposables) {
        item.dispose();
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      className={`absolute inset-0 bg-black overflow-hidden z-0 transition-opacity duration-700 ease-in-out ${
        ambient ? 'pointer-events-none' : 'pointer-events-auto'
      } ${className}`}
      style={{ opacity: ambient ? 0.14 : 1 }}
      aria-label={
        ambient
          ? undefined
          : 'Interactive 4-layer 3D Jarvis plasma core — drag to rotate X, Y, Z axes and pinch or scroll to zoom'
      }
      aria-hidden={ambient}
    >
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
}
