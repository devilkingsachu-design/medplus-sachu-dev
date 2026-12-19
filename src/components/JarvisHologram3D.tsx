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

interface PlasmaStateConfig {
  outerHex: number;
  innerHex: number;
  centerHex: number;
  innerSpeed: number;
  midSpeed: number;
  outerSpeed: number;
  targetScale: number;
  sparkScatter: number;
  pulseFreq: number;
  pulseAmp: number;
  bloomStrength: number;
  haloOpacity: number;
}

// Compact scale (-40% outer radius) so the orb sits cleanly in pitch-black space without crowding cards
const BASE_CORE_SCALE = 0.40;

// Dynamic default palette per AI state (overridden live by activeThemeColorRef when provided):
// Idle / Ready         -> Electric Cyan (#00f0ff) + Cosmic Violet (#8b5cf6)
// Listening / Hand     -> Neon Emerald-Cyan (#10b981) + Electric Cyan (#00f0ff)
// Thinking / Analyzing -> Glowing Golden-Amber (#f59e0b) + Warm Amber (#fb923c)
// Speaking (Ultron)    -> Fiery Crimson-Red (#ff1e1e) + Deep Crimson (#dc2626)
const PLASMA_STATE_CONFIG: Record<JarvisCoreState, PlasmaStateConfig> = {
  idle: {
    outerHex: 0x8b5cf6,
    innerHex: 0x00f0ff,
    centerHex: 0xffffff,
    innerSpeed: 1.0,
    midSpeed: 0.72,
    outerSpeed: 0.25,
    targetScale: 1.0,
    sparkScatter: 1.0,
    pulseFreq: 1.6,
    pulseAmp: 0.03,
    bloomStrength: 0.44,
    haloOpacity: 0.17,
  },
  listening: {
    outerHex: 0x00f0ff,
    innerHex: 0x10b981,
    centerHex: 0xffffff,
    innerSpeed: 1.55,
    midSpeed: 1.15,
    outerSpeed: 0.42,
    targetScale: 1.05,
    sparkScatter: 1.06,
    pulseFreq: 4.8,
    pulseAmp: 0.05,
    bloomStrength: 0.50,
    haloOpacity: 0.21,
  },
  thinking: {
    outerHex: 0xfb923c,
    innerHex: 0xf59e0b,
    centerHex: 0xffffff,
    innerSpeed: 2.35,
    midSpeed: 1.65,
    outerSpeed: 0.55,
    targetScale: 1.07,
    sparkScatter: 1.08,
    pulseFreq: 5.8,
    pulseAmp: 0.06,
    bloomStrength: 0.56,
    haloOpacity: 0.23,
  },
  speaking: {
    outerHex: 0xdc2626,
    innerHex: 0xff1e1e,
    centerHex: 0xfff5f5,
    innerSpeed: 2.65,
    midSpeed: 1.9,
    outerSpeed: 0.65,
    targetScale: 1.10,
    sparkScatter: 1.12,
    pulseFreq: 7.4,
    pulseAmp: 0.065,
    bloomStrength: 0.60,
    haloOpacity: 0.25,
  },
};

/**
 * Razor-sharp pinpoint particle texture with steep radial falloff (zero mushy blur).
 */
function createCrispParticleTexture(): THREE.CanvasTexture {
  const size = 48;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.16, 'rgba(255,255,255,0.92)');
    g.addColorStop(0.34, 'rgba(255,255,255,0.28)');
    g.addColorStop(0.65, 'rgba(255,255,255,0.03)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Tight radial core glow sprite with steep exponential falloff so it never washes out the threads.
 */
function createTightGlowTexture(): THREE.CanvasTexture {
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.09, 'rgba(255,255,255,0.78)');
    g.addColorStop(0.22, 'rgba(255,255,255,0.24)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.04)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMicroSparkTexture(): THREE.CanvasTexture {
  const size = 24;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.28, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(255,255,255,1)';
    ctx.fillRect(size / 2 - 1.5, size / 2 - 1.5, 3, 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates razor-thin curved plasma filaments & magnetic arcs as vertex-colored
 * THREE.LineSegments with varying opacity/brightness (0.25–0.85) so intersections glow naturally.
 */
function buildPlasmaFilaments(
  arcCount: number,
  segmentsPerArc: number,
  rMin: number,
  rMax: number,
  arcSpanMin: number,
  arcSpanMax: number,
  waveScale: number
): THREE.BufferGeometry {
  const totalVerts = arcCount * segmentsPerArc * 2;
  const positions = new Float32Array(totalVerts * 3);
  const intensities = new Float32Array(totalVerts * 3);

  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  let ptr = 0;

  for (let a = 0; a < arcCount; a++) {
    const radius = rMin + Math.random() * (rMax - rMin);
    const arcSpan = arcSpanMin + Math.random() * (arcSpanMax - arcSpanMin);
    const startAngle = Math.random() * Math.PI * 2;
    const waveFreq = 2 + Math.floor(Math.random() * 4);
    const waveAmp = (0.018 + Math.random() * 0.048) * waveScale;
    const wavePhase = Math.random() * Math.PI * 2;
    const arcPeak = 0.28 + Math.random() * 0.57; // 0.28 to 0.85 varying arc contrast

    euler.set(
      (Math.random() - 0.5) * Math.PI * 2,
      (Math.random() - 0.5) * Math.PI * 2,
      (Math.random() - 0.5) * Math.PI * 2
    );
    quat.setFromEuler(euler);

    for (let s = 0; s < segmentsPerArc; s++) {
      const t0 = s / segmentsPerArc;
      const t1 = (s + 1) / segmentsPerArc;
      const ang0 = startAngle + t0 * arcSpan;
      const ang1 = startAngle + t1 * arcSpan;

      const r0 = radius + Math.sin(t0 * Math.PI * waveFreq + wavePhase) * waveAmp;
      const r1 = radius + Math.sin(t1 * Math.PI * waveFreq + wavePhase) * waveAmp;
      const y0 = Math.cos(t0 * Math.PI * (waveFreq - 0.5) + wavePhase) * waveAmp * 1.15;
      const y1 = Math.cos(t1 * Math.PI * (waveFreq - 0.5) + wavePhase) * waveAmp * 1.15;

      p0.set(Math.cos(ang0) * r0, y0, Math.sin(ang0) * r0).applyQuaternion(quat);
      p1.set(Math.cos(ang1) * r1, y1, Math.sin(ang1) * r1).applyQuaternion(quat);

      positions[ptr * 3] = p0.x;
      positions[ptr * 3 + 1] = p0.y;
      positions[ptr * 3 + 2] = p0.z;
      const fade0 = Math.sin(t0 * Math.PI) * (0.22 + 0.78 * t0) * arcPeak;
      intensities[ptr * 3] = fade0;
      intensities[ptr * 3 + 1] = fade0;
      intensities[ptr * 3 + 2] = fade0;
      ptr++;

      positions[ptr * 3] = p1.x;
      positions[ptr * 3 + 1] = p1.y;
      positions[ptr * 3 + 2] = p1.z;
      const fade1 = Math.sin(t1 * Math.PI) * (0.22 + 0.78 * t1) * arcPeak;
      intensities[ptr * 3] = fade1;
      intensities[ptr * 3 + 1] = fade1;
      intensities[ptr * 3 + 2] = fade1;
      ptr++;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(intensities, 3));
  return geo;
}

/**
 * Generates an orbital particle cloud across tilted intersecting planes with per-vertex
 * brightness weights between 0.25 and 0.85 so additive overlaps form crisp bright intersections
 * without washing out into a solid glowing ball.
 */
function buildOrbitalParticleCloud(
  count: number,
  planeCount: number,
  rMin: number,
  rMax: number,
  verticalSpread: number
): THREE.BufferGeometry {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const quats: THREE.Quaternion[] = [];
  for (let p = 0; p < planeCount; p++) {
    const e = new THREE.Euler(
      (Math.random() - 0.5) * Math.PI * 1.9,
      (Math.random() - 0.5) * Math.PI * 1.9,
      (Math.random() - 0.5) * Math.PI * 1.9
    );
    quats.push(new THREE.Quaternion().setFromEuler(e));
  }

  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const q = quats[i % planeCount];
    const r = rMin + Math.pow(Math.random(), 0.92) * (rMax - rMin);
    const theta = Math.random() * Math.PI * 2;
    const jitterY = (Math.random() - 0.5) * verticalSpread;
    v.set(Math.cos(theta) * r, jitterY, Math.sin(theta) * r).applyQuaternion(q);
    positions[i * 3] = v.x;
    positions[i * 3 + 1] = v.y;
    positions[i * 3 + 2] = v.z;

    // Varying opacity/intensity 0.25 to 0.85
    const alpha = 0.25 + Math.pow(Math.random(), 1.35) * 0.60;
    colors[i * 3] = alpha;
    colors[i * 3 + 1] = alpha;
    colors[i * 3 + 2] = alpha;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Generates sparse, slow-drifting outer micro-sparks with per-vertex intensity (0.25–0.80).
 */
function buildOuterSparkField(count: number, rMin: number, rMax: number): {
  geometry: THREE.BufferGeometry;
  baseDirections: Float32Array;
  baseRadii: Float32Array;
  driftSeeds: Float32Array;
} {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const baseDirections = new Float32Array(count * 3);
  const baseRadii = new Float32Array(count);
  const driftSeeds = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const dx = Math.sin(phi) * Math.cos(theta);
    const dy = Math.cos(phi);
    const dz = Math.sin(phi) * Math.sin(theta);
    const t = Math.pow(Math.random(), 1.15);
    const r = rMin + t * (rMax - rMin);

    baseDirections[i * 3] = dx;
    baseDirections[i * 3 + 1] = dy;
    baseDirections[i * 3 + 2] = dz;
    baseRadii[i] = r;
    driftSeeds[i] = Math.random() * Math.PI * 2;

    positions[i * 3] = dx * r;
    positions[i * 3 + 1] = dy * r;
    positions[i * 3 + 2] = dz * r;

    // Farther sparks fade subtly while staying between 0.25 and 0.80
    const alpha = Math.max(0.25, Math.min(0.80, (1 - t * 0.55) * (0.35 + Math.random() * 0.48)));
    colors[i * 3] = alpha;
    colors[i * 3 + 1] = alpha;
    colors[i * 3 + 2] = alpha;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return { geometry, baseDirections, baseRadii, driftSeeds };
}

/**
 * Compact, razor-sharp 3-layer parallax plasma core powered by Three.js.
 * Pure #000000 background, strict Deep Electric Blue (#0066FF / #00C8FF) and Deep Ultron Crimson Red
 * (#D90429 / #FF2A2A) states with a crisp pinpoint #FFFFFF core (~15% radius), tight low-bleed bloom,
 * 3,650 varied-opacity particles (0.25–0.85), real-time AnalyserNode pulsing, and full X/Y/Z touch/mouse controls.
 */
export function JarvisHologram3D({
  state,
  ambient,
  className = '',
  handTargetRef,
  activeThemeColorRef,
  isCoreSplitRef,
  isExplodedRef,
  openPalmHoldMsRef,
}: JarvisHologram3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<JarvisCoreState>(state);
  const ambientRef = useRef<boolean>(ambient);
  const handPropRef = useRef(handTargetRef);
  const themePropRef = useRef(activeThemeColorRef);
  const splitPropRef = useRef(isCoreSplitRef);
  const explodedPropRef = useRef(isExplodedRef);
  const reformHoldPropRef = useRef(openPalmHoldMsRef);
  stateRef.current = state;
  ambientRef.current = ambient;
  handPropRef.current = handTargetRef;
  themePropRef.current = activeThemeColorRef;
  splitPropRef.current = isCoreSplitRef;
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
    renderer.toneMappingExposure = 0.98;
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

    // Unlimited 360° Quaternion free-rotation state (zero polar-angle / pole blocking)
    const MIN_ZOOM = 1.8;
    const MAX_ZOOM = 10.5;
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

    const applyOrbDeltaRotation = (rx: number, ry: number, rz: number) => {
      deltaQuatY.setFromAxisAngle(axisY, ry);
      deltaQuatX.setFromAxisAngle(axisX, rx);
      deltaQuatZ.setFromAxisAngle(axisZ, rz);
      deltaRotationQuaternion.multiplyQuaternions(deltaQuatY, deltaQuatX).multiply(deltaQuatZ);
      rootGroupRefHolder.group?.quaternion.premultiply(deltaRotationQuaternion);
    };

    const rootGroupRefHolder: { group: THREE.Group | null } = { group: null };

    const getTwoPointerMetrics = () => {
      const pts = Array.from(activePointers.values());
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      return {
        dist: Math.hypot(dx, dy),
        angle: Math.atan2(dy, dx),
      };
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

    // Controlled, tight UnrealBloomPass (high threshold + small radius prevents washed-out blobs)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      try {
        composer = new EffectComposer(renderer);
        composer.addPass(new RenderPass(scene, camera));
        bloomPass = new UnrealBloomPass(
          new THREE.Vector2(initialW, initialH),
          PLASMA_STATE_CONFIG[stateRef.current].bloomStrength,
          0.26, // razor-tight halo radius
          0.42  // high threshold so only bright intersections & pinpoint core glow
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
    const tightGlowTex = track(createTightGlowTexture());
    const sparkTex = track(createMicroSparkTexture());

    const initCfg = PLASMA_STATE_CONFIG[stateRef.current];
    const initTheme = themePropRef.current?.current;
    const outerColor = initTheme
      ? initTheme.secondary.clone()
      : new THREE.Color(initCfg.outerHex);
    const innerColor = initTheme
      ? initTheme.primary.clone()
      : new THREE.Color(initCfg.innerHex);
    const centerColor = new THREE.Color(initCfg.centerHex);
    const coreWhiteColor = new THREE.Color(0xffffff);
    const coreBlendedColor = new THREE.Color(0xffffff);

    const rootGroup = new THREE.Group();
    rootGroup.scale.setScalar(BASE_CORE_SCALE);
    rootGroupRefHolder.group = rootGroup;
    scene.add(rootGroup);

    // 3 Distinct Concentric Depth-Parallax Layers:
    const innerGroup = new THREE.Group();     // Layer 1: Inner fast plasma core & pinpoint center
    const midGroup = new THREE.Group();       // Layer 2: Mid-layer swirling magnetic arcs
    const outerSparkGroup = new THREE.Group();// Layer 3: Sparse, slow-drifting outer micro-sparks
    rootGroup.add(innerGroup);
    rootGroup.add(midGroup);
    rootGroup.add(outerSparkGroup);

    // === LAYER 1: Pinpoint White-Hot Core (~15% of orb radius) & Inner Fast Plasma ===
    const centerCoreGeo = track(new THREE.SphereGeometry(0.24, 28, 28));
    const centerCoreMat = track(
      new THREE.MeshBasicMaterial({
        color: centerColor.clone(),
        transparent: true,
        opacity: 0.96,
      })
    );
    const centerCoreMesh = new THREE.Mesh(centerCoreGeo, centerCoreMat);
    innerGroup.add(centerCoreMesh);

    const whitePinpointMat = track(
      new THREE.SpriteMaterial({
        map: tightGlowTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const whitePinpointSprite = new THREE.Sprite(whitePinpointMat);
    whitePinpointSprite.scale.set(0.76, 0.76, 1);
    innerGroup.add(whitePinpointSprite);

    const innerBloomMat = track(
      new THREE.SpriteMaterial({
        map: tightGlowTex,
        color: innerColor.clone(),
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const innerBloomSprite = new THREE.Sprite(innerBloomMat);
    innerBloomSprite.scale.set(1.38, 1.38, 1);
    innerGroup.add(innerBloomSprite);

    const corePointLight = new THREE.PointLight(innerColor.clone(), 2.0, 12);
    innerGroup.add(corePointLight);

    // Very subtle tight ambient aura so black space stays deep pitch black
    const outerHaloMat = track(
      new THREE.SpriteMaterial({
        map: tightGlowTex,
        color: outerColor.clone(),
        transparent: true,
        opacity: initCfg.haloOpacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const outerHaloSprite = new THREE.Sprite(outerHaloMat);
    outerHaloSprite.scale.set(3.2, 3.2, 1);
    midGroup.add(outerHaloSprite);

    // Dense inner plasma particle cloud (1,450 crisp varied-opacity particles)
    const innerPlasmaGeo = track(buildOrbitalParticleCloud(1450, 10, 0.30, 0.86, 0.24));
    const innerPlasmaMat = track(
      new THREE.PointsMaterial({
        map: crispParticleTex,
        color: innerColor.clone(),
        vertexColors: true,
        size: 0.044,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    const innerPlasmaPoints = new THREE.Points(innerPlasmaGeo, innerPlasmaMat);
    innerGroup.add(innerPlasmaPoints);

    // Tightly woven inner plasma filaments
    const innerFilamentGeoA = track(buildPlasmaFilaments(90, 18, 0.34, 0.88, Math.PI * 0.72, Math.PI * 1.5, 0.85));
    const innerFilamentMatA = track(
      new THREE.LineBasicMaterial({
        color: innerColor.clone(),
        vertexColors: true,
        transparent: true,
        opacity: 0.76,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const innerFilamentsA = new THREE.LineSegments(innerFilamentGeoA, innerFilamentMatA);
    innerGroup.add(innerFilamentsA);

    const innerFilamentGeoB = track(buildPlasmaFilaments(55, 16, 0.42, 0.94, Math.PI * 0.55, Math.PI * 1.2, 0.7));
    const innerFilamentMatB = track(
      new THREE.LineBasicMaterial({
        color: 0xffffff,
        vertexColors: true,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const innerFilamentsB = new THREE.LineSegments(innerFilamentGeoB, innerFilamentMatB);
    innerGroup.add(innerFilamentsB);

    // === LAYER 2: Mid-Layer Swirling Magnetic Arcs & Intersecting Streams ===
    const midSwirlGeoA = track(buildOrbitalParticleCloud(1000, 8, 0.92, 1.66, 0.09));
    const midSwirlMatA = track(
      new THREE.PointsMaterial({
        map: crispParticleTex,
        color: outerColor.clone(),
        vertexColors: true,
        size: 0.042,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    const midSwirlA = new THREE.Points(midSwirlGeoA, midSwirlMatA);
    midGroup.add(midSwirlA);

    const midSwirlGeoB = track(buildOrbitalParticleCloud(650, 7, 1.12, 1.82, 0.11));
    const midSwirlMatB = track(
      new THREE.PointsMaterial({
        map: crispParticleTex,
        color: innerColor.clone(),
        vertexColors: true,
        size: 0.036,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    const midSwirlB = new THREE.Points(midSwirlGeoB, midSwirlMatB);
    midGroup.add(midSwirlB);

    const midArcsGeoA = track(buildPlasmaFilaments(110, 20, 0.94, 1.72, Math.PI * 0.58, Math.PI * 1.42, 0.95));
    const midArcsMatA = track(
      new THREE.LineBasicMaterial({
        color: outerColor.clone(),
        vertexColors: true,
        transparent: true,
        opacity: 0.86,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const midArcsA = new THREE.LineSegments(midArcsGeoA, midArcsMatA);
    midGroup.add(midArcsA);

    const midArcsGeoB = track(buildPlasmaFilaments(70, 16, 1.18, 1.88, Math.PI * 0.36, Math.PI * 1.02, 0.85));
    const midArcsMatB = track(
      new THREE.LineBasicMaterial({
        color: innerColor.clone(),
        vertexColors: true,
        transparent: true,
        opacity: 0.58,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const midArcsB = new THREE.LineSegments(midArcsGeoB, midArcsMatB);
    midGroup.add(midArcsB);

    // === LAYER 3: Sparse, Slow-Drifting Outer Micro-Sparks (total 3,650 crisp particles) ===
    const sparkData = buildOuterSparkField(550, 1.88, 2.86);
    track(sparkData.geometry);
    const sparksMat = track(
      new THREE.PointsMaterial({
        map: sparkTex,
        color: outerColor.clone(),
        vertexColors: true,
        size: 0.056,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    const sparkPoints = new THREE.Points(sparkData.geometry, sparksMat);
    outerSparkGroup.add(sparkPoints);

    const sparkPosAttr = sparkData.geometry.getAttribute('position') as THREE.BufferAttribute;

    // === SYMMETRICAL DUAL-CORE SPLIT ASSEMBLIES (leftPlasmaGroup & rightPlasmaGroup) ===
    const createSubCoreAssembly = () => {
      const group = new THREE.Group();
      group.visible = false;
      group.scale.setScalar(0.01);

      const coreGeo = track(new THREE.SphereGeometry(0.22, 22, 22));
      const coreMat = track(
        new THREE.MeshBasicMaterial({
          color: coreWhiteColor.clone(),
          transparent: true,
          opacity: 0.96,
        })
      );
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      group.add(coreMesh);

      const pinMat = track(
        new THREE.SpriteMaterial({
          map: tightGlowTex,
          color: 0xffffff,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const pinSprite = new THREE.Sprite(pinMat);
      pinSprite.scale.set(0.68, 0.68, 1);
      group.add(pinSprite);

      const bloomMat = track(
        new THREE.SpriteMaterial({
          map: tightGlowTex,
          color: innerColor.clone(),
          transparent: true,
          opacity: 0.46,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const bloomSprite = new THREE.Sprite(bloomMat);
      bloomSprite.scale.set(1.42, 1.42, 1);
      group.add(bloomSprite);

      const cloudGeo = track(buildOrbitalParticleCloud(460, 6, 0.28, 0.86, 0.18));
      const cloudMat = track(
        new THREE.PointsMaterial({
          map: crispParticleTex,
          color: innerColor.clone(),
          vertexColors: true,
          size: 0.044,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          sizeAttenuation: true,
        })
      );
      const cloudPoints = new THREE.Points(cloudGeo, cloudMat);
      group.add(cloudPoints);

      const filGeo = track(
        buildPlasmaFilaments(42, 14, 0.34, 0.92, Math.PI * 0.65, Math.PI * 1.38, 0.8)
      );
      const filMat = track(
        new THREE.LineBasicMaterial({
          color: outerColor.clone(),
          vertexColors: true,
          transparent: true,
          opacity: 0.82,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const filLines = new THREE.LineSegments(filGeo, filMat);
      group.add(filLines);

      // Dual ultra-thin tilted holographic gimbal rings
      const gimbalGeoA = track(new THREE.TorusGeometry(0.96, 0.012, 8, 72));
      const gimbalMatA = track(
        new THREE.MeshBasicMaterial({
          color: innerColor.clone(),
          transparent: true,
          opacity: 0.82,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const gimbalA = new THREE.Mesh(gimbalGeoA, gimbalMatA);
      gimbalA.rotation.set(Math.PI * 0.35, 0, 0);
      group.add(gimbalA);

      const gimbalGeoB = track(new THREE.TorusGeometry(1.18, 0.009, 8, 84));
      const gimbalMatB = track(
        new THREE.MeshBasicMaterial({
          color: outerColor.clone(),
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const gimbalB = new THREE.Mesh(gimbalGeoB, gimbalMatB);
      gimbalB.rotation.set(-Math.PI * 0.25, Math.PI * 0.4, 0);
      group.add(gimbalB);

      const subLight = new THREE.PointLight(innerColor.clone(), 1.5, 9);
      group.add(subLight);

      scene.add(group);
      return {
        group,
        coreMesh,
        coreMat,
        pinMat,
        bloomMat,
        cloudPoints,
        cloudMat,
        filLines,
        filMat,
        gimbalA,
        gimbalMatA,
        gimbalB,
        gimbalMatB,
        subLight,
      };
    };

    const leftPlasma = createSubCoreAssembly();
    const rightPlasma = createSubCoreAssembly();
    const leftPlasmaGroup = leftPlasma.group;
    const rightPlasmaGroup = rightPlasma.group;

    // Subtle glowing energy bridge linking both separated plasma cores
    const bridgeGeo = track(new THREE.BufferGeometry());
    const bridgePositions = new Float32Array(6);
    bridgeGeo.setAttribute('position', new THREE.BufferAttribute(bridgePositions, 3));
    const bridgeMat = track(
      new THREE.LineBasicMaterial({
        color: innerColor.clone(),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const bridgeLine = new THREE.Line(bridgeGeo, bridgeMat);
    bridgeLine.visible = false;
    scene.add(bridgeLine);

    // Bright expanding fusion pulse ring triggered when 2 hands fuse both cores back together
    const fusionRingGeo = track(new THREE.TorusGeometry(0.42, 0.022, 10, 72));
    const fusionRingMat = track(
      new THREE.MeshBasicMaterial({
        color: coreWhiteColor.clone(),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const fusionRing = new THREE.Mesh(fusionRingGeo, fusionRingMat);
    fusionRing.visible = false;
    scene.add(fusionRing);

    const leftTargetPos = new THREE.Vector3(-1.26, -0.14, 0);
    const rightTargetPos = new THREE.Vector3(1.26, -0.14, 0);
    const subQuat = new THREE.Quaternion();
    const subEuler = new THREE.Euler();
    let splitMix = 0;
    let lastFusionCount = 0;
    let fusionFlash = 0;

    // === 1,800-PARTICLE FREE-FLOATING EXPLOSION & 5.0s REFORMATION CLOUD ===
    const EXPLOSION_PARTICLE_COUNT = 1800;
    const EXP_CENTER_Y = -0.16;
    const expPos = new Float32Array(EXPLOSION_PARTICLE_COUNT * 3);
    const expVel = new Float32Array(EXPLOSION_PARTICLE_COUNT * 3);
    const expHome = new Float32Array(EXPLOSION_PARTICLE_COUNT * 3);
    const expColors = new Float32Array(EXPLOSION_PARTICLE_COUNT * 3);
    const expSeeds = new Float32Array(EXPLOSION_PARTICLE_COUNT);

    for (let i = 0; i < EXPLOSION_PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      // Surround the compact core & rings in a layered volumetric halo shell
      const r = i % 3 === 0
        ? 0.42 + Math.random() * 0.48
        : 0.72 + Math.random() * 0.76;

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

      const brightness = 0.38 + Math.pow(Math.random(), 1.15) * 0.62;
      expColors[i3] = brightness;
      expColors[i3 + 1] = brightness;
      expColors[i3 + 2] = brightness;
    }

    const expGeo = track(new THREE.BufferGeometry());
    expGeo.setAttribute('position', new THREE.BufferAttribute(expPos, 3));
    expGeo.setAttribute('color', new THREE.BufferAttribute(expColors, 3));
    const expMat = track(
      new THREE.PointsMaterial({
        map: crispParticleTex,
        color: innerColor.clone(),
        vertexColors: true,
        size: 0.056,
        transparent: true,
        opacity: 0.90,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    const expPoints = new THREE.Points(expGeo, expMat);
    expPoints.frustumCulled = false;
    scene.add(expPoints);
    const expPosAttr = expGeo.getAttribute('position') as THREE.BufferAttribute;

    let wasExploded = false;
    let explosionFlash = 0;
    let reformIgnitionScale = 1.0;
    const expColorBlend = new THREE.Color();
    let expOrbitAngle = 0;

    const targetOuterColor = new THREE.Color();
    const targetInnerColor = new THREE.Color();
    let currentMidScale = initCfg.targetScale;
    let currentSparkScatter = initCfg.sparkScatter;
    let currentInnerSpeed = initCfg.innerSpeed;
    let currentMidSpeed = initCfg.midSpeed;
    let currentOuterSpeed = initCfg.outerSpeed;
    let currentBloom = initCfg.bloomStrength;
    let currentHaloOpacity = initCfg.haloOpacity;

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
      const cfg = PLASMA_STATE_CONFIG[activeState];
      const lerpAlpha = Math.min(1, dt * 7.0);

      // Read live mutable activeThemeColorRef directly every frame (zero stale closure!)
      const liveTheme = themePropRef.current?.current;
      if (liveTheme) {
        targetInnerColor.copy(liveTheme.primary);
        targetOuterColor.copy(liveTheme.secondary);
      } else {
        targetInnerColor.setHex(cfg.innerHex);
        targetOuterColor.setHex(cfg.outerHex);
      }

      outerColor.lerp(targetOuterColor, lerpAlpha);
      innerColor.lerp(targetInnerColor, lerpAlpha);

      // Apply smoothly lerped colors to ALL plasma layers, filaments, particles, halos, and PointLight
      midSwirlMatA.color.copy(outerColor);
      midArcsMatA.color.copy(outerColor);
      outerHaloMat.color.copy(outerColor);
      sparksMat.color.copy(outerColor);
      innerFilamentMatB.color.copy(outerColor);

      innerPlasmaMat.color.copy(innerColor);
      innerFilamentMatA.color.copy(innerColor);
      midSwirlMatB.color.copy(innerColor);
      midArcsMatB.color.copy(innerColor);
      innerBloomMat.color.copy(innerColor);
      corePointLight.color.copy(innerColor);

      coreBlendedColor.copy(coreWhiteColor).lerp(innerColor, 0.22);
      centerCoreMat.color.copy(coreBlendedColor);
      whitePinpointMat.color.copy(coreBlendedColor);

      // Controlled audio-reactive pulsing from Web Audio AnalyserNode (never over-expands or blurs out)
      const liveAudioLevel = getUltronAudioLevel();
      const usingLiveAnalyser = activeState === 'speaking' && (isUltronAudioPlaying() || liveAudioLevel > 0.02);

      const speechSurge =
        activeState === 'speaking'
          ? usingLiveAnalyser
            ? liveAudioLevel * 0.14
            : 0.045 * Math.sin(elapsed * 10.5) + 0.025 * Math.sin(elapsed * 17.8)
          : activeState === 'listening'
            ? 0.028 * Math.sin(elapsed * 5.8)
            : activeState === 'thinking'
              ? 0.032 * Math.sin(elapsed * 7.2)
              : 0.01 * Math.sin(elapsed * 1.3);

      const desiredScale = Math.max(0.97, cfg.targetScale + speechSurge);
      currentMidScale += (desiredScale - currentMidScale) * Math.min(1, dt * (usingLiveAnalyser ? 12.0 : 5.5));
      currentSparkScatter += (cfg.sparkScatter + speechSurge * 0.55 - currentSparkScatter) * Math.min(1, dt * (usingLiveAnalyser ? 9.0 : 4.2));
      currentInnerSpeed += (cfg.innerSpeed + (usingLiveAnalyser ? liveAudioLevel * 1.15 : 0) - currentInnerSpeed) * Math.min(1, dt * 4.5);
      currentMidSpeed += (cfg.midSpeed + (usingLiveAnalyser ? liveAudioLevel * 0.72 : 0) - currentMidSpeed) * Math.min(1, dt * 4.0);
      currentOuterSpeed += (cfg.outerSpeed - currentOuterSpeed) * Math.min(1, dt * 3.5);
      currentHaloOpacity += (cfg.haloOpacity - currentHaloOpacity) * lerpAlpha;

      midGroup.scale.setScalar(currentMidScale);
      outerHaloMat.opacity = Math.min(0.32, currentHaloOpacity + speechSurge * 0.25);
      const haloSize = 3.05 + currentMidScale * 0.35 + (usingLiveAnalyser ? liveAudioLevel * 0.35 : 0);
      outerHaloSprite.scale.set(haloSize, haloSize, 1);

      const corePulse =
        1 +
        Math.sin(elapsed * cfg.pulseFreq) * (usingLiveAnalyser ? cfg.pulseAmp * 0.4 : cfg.pulseAmp) +
        speechSurge * (usingLiveAnalyser ? 0.65 : 0.4);
      centerCoreMesh.scale.setScalar(corePulse);
      whitePinpointSprite.scale.setScalar(0.68 + corePulse * 0.14);
      innerBloomSprite.scale.setScalar(1.22 + corePulse * 0.22);

      if (bloomPass) {
        currentBloom += (cfg.bloomStrength + speechSurge * 0.48 - currentBloom) * Math.min(1, dt * (usingLiveAnalyser ? 10.0 : 5.0));
        bloomPass.strength = Math.min(0.72, Math.max(0.32, currentBloom));
      }

      // Layer 1: Inner fast plasma core rotation (distinct depth parallax)
      innerPlasmaPoints.rotation.y += dt * 0.54 * currentInnerSpeed;
      innerPlasmaPoints.rotation.x += dt * 0.22 * currentInnerSpeed;
      innerFilamentsA.rotation.y -= dt * 0.68 * currentInnerSpeed;
      innerFilamentsA.rotation.z += dt * 0.34 * currentInnerSpeed;
      innerFilamentsB.rotation.x += dt * 0.78 * currentInnerSpeed;
      innerFilamentsB.rotation.y += dt * 0.38 * currentInnerSpeed;

      // Layer 2: Mid-layer swirling magnetic arcs (opposing counter-rotation)
      midSwirlA.rotation.y += dt * 0.24 * currentMidSpeed;
      midSwirlA.rotation.z -= dt * 0.10 * currentMidSpeed;
      midSwirlB.rotation.y -= dt * 0.19 * currentMidSpeed;
      midSwirlB.rotation.x += dt * 0.13 * currentMidSpeed;
      midArcsA.rotation.y += dt * 0.28 * currentMidSpeed;
      midArcsA.rotation.x -= dt * 0.11 * currentMidSpeed;
      midArcsB.rotation.z += dt * 0.22 * currentMidSpeed;
      midArcsB.rotation.y -= dt * 0.15 * currentMidSpeed;

      // Layer 3: Sparse, slow-drifting outer micro-sparks
      outerSparkGroup.rotation.y += dt * 0.08 * currentOuterSpeed;
      outerSparkGroup.rotation.x = Math.sin(elapsed * 0.18) * 0.09;

      const posArr = sparkPosAttr.array as Float32Array;
      const dirs = sparkData.baseDirections;
      const radii = sparkData.baseRadii;
      const seeds = sparkData.driftSeeds;
      for (let i = 0; i < radii.length; i++) {
        const wave = (elapsed * (0.09 + 0.04 * currentOuterSpeed) + seeds[i]) % 1;
        const r = radii[i] * currentSparkScatter + wave * (activeState === 'speaking' ? 0.34 : 0.22);
        posArr[i * 3] = dirs[i * 3] * r;
        posArr[i * 3 + 1] = dirs[i * 3 + 1] * r;
        posArr[i * 3 + 2] = dirs[i * 3 + 2] * r;
      }
      sparkPosAttr.needsUpdate = true;

      rootGroup.position.y = ambientRef.current ? 0 : Math.sin(elapsed * 1.1) * 0.03 - 0.16;

      const hand = handPropRef.current?.current;
      const handDriving = Boolean(hand && hand.active && !isDragging && !ambientRef.current);

      // Detect newly triggered reformation / fusion shockwave pulse
      if (hand && hand.fusionPulseCount > lastFusionCount) {
        lastFusionCount = hand.fusionPulseCount;
        fusionFlash = 1.0;
        reformIgnitionScale = 0.14;
        fusionRing.visible = true;
        fusionRing.position.set(0, ambientRef.current ? 0 : EXP_CENTER_Y, 0);
      }

      const isExploded =
        !ambientRef.current &&
        Boolean(explodedPropRef.current?.current ?? hand?.isExploded ?? false);
      const reformHoldMs = reformHoldPropRef.current?.current ?? hand?.openPalmHoldMs ?? 0;
      const reformProgress = isExploded ? Math.min(1, Math.max(0, reformHoldMs / 5000)) : 0;

      // Sync live lerped theme colors to explosion particle cloud & fusion ring
      expColorBlend.copy(innerColor).lerp(outerColor, 0.35);
      expMat.color.copy(expColorBlend);
      fusionRingMat.color.copy(coreBlendedColor);

      // Transition: Trigger outward radial velocity explosion when 2 hands pull apart (> 0.32)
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

          const burstSpeed = 2.8 + Math.random() * 4.4;
          const swirlX = -dz * (0.8 + Math.random() * 1.4);
          const swirlZ = dx * (0.8 + Math.random() * 1.4);
          expVel[i3] = dx * burstSpeed + swirlX + (Math.random() - 0.5) * 1.2;
          expVel[i3 + 1] = dy * burstSpeed * 0.72 + (Math.random() - 0.5) * 1.4;
          expVel[i3 + 2] = dz * burstSpeed + swirlZ + (Math.random() - 0.5) * 1.1;
        }
      } else if (!isExploded && wasExploded) {
        // Transition: 5.0s Open-Palm reformation completed -> re-ignite unified plasma core!
        wasExploded = false;
        fusionFlash = 1.0;
        reformIgnitionScale = 0.14;
        fusionRing.visible = true;
        fusionRing.position.set(0, ambientRef.current ? 0 : EXP_CENTER_Y, 0);
      }

      if (isExploded) {
        // STRICTLY hide solid plasma core AND all circular gimbal rings while exploded!
        rootGroup.visible = false;
        leftPlasmaGroup.visible = false;
        rightPlasmaGroup.visible = false;
        bridgeLine.visible = false;
        splitMix = 0;

        if (explosionFlash > 0.01) {
          explosionFlash = Math.max(0, explosionFlash - dt * 2.4);
          if (bloomPass) {
            bloomPass.strength = Math.min(0.98, bloomPass.strength + explosionFlash * 0.52);
          }
        }

        // Compute visible hand target world coordinates (mirrored X, inverted Y)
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
        const centerPullStrength = (hasTwoHands || hasOneHand ? 0.0 : 0.28) + reformEase * 11.8;
        const driftAmp = (1 - reformEase * 0.78) * 1.25;

        // Glow brightens steadily as particles gather back toward reformation
        expMat.opacity = Math.min(1.0, 0.88 + reformProgress * 0.12);
        expMat.size = 0.058 + reformProgress * 0.014;

        for (let i = 0; i < EXPLOSION_PARTICLE_COUNT; i++) {
          const i3 = i * 3;
          const seed = expSeeds[i];
          const px = expPos[i3];
          const py = expPos[i3 + 1];
          const pz = expPos[i3 + 2];

          let vx = expVel[i3];
          let vy = expVel[i3 + 1];
          let vz = expVel[i3 + 2];

          // Organic 3D curl-like drift so particles float naturally through space
          vx += Math.sin(elapsed * 1.1 + seed + py * 0.9) * driftAmp * dt;
          vy += Math.cos(elapsed * 0.95 + seed * 1.3 + px * 0.8) * driftAmp * dt;
          vz += Math.sin(elapsed * 0.85 + seed * 0.7 + px * 0.6) * driftAmp * 0.85 * dt;

          // Pull toward visible hand position(s) while free-floating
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
            // Gentle vortex swirl around the palm so particles dance instead of collapsing to a single dot
            const swirlScale = 0.55 * (1 - reformEase);
            vx += (dx * handPullStrength + (-dz / dLen) * swirlScale) * dt;
            vy += (dy * handPullStrength + (dx / dLen) * swirlScale * 0.35) * dt;
            vz += (dz * handPullStrength + (dx / dLen) * swirlScale) * dt;
          }

          // Gradual inward pull toward (0, -0.16, 0) formation during 5.0s Open-Palm Reformation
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

          // Soft outer viewport boundary so particles never drift out of sight forever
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

        // Subtle zoom easing during exploded exploration
        if (handDriving && hand && !ambientRef.current) {
          targetZoom += (6.6 - targetZoom) * Math.min(1, dt * 3.0);
        }
      } else {
        // Unified mode: gently orbit the 1,800 glowing energy particles around the solid plasma core
        expOrbitAngle += dt * (0.16 + 0.12 * currentMidSpeed);
        const cosA = Math.cos(expOrbitAngle);
        const sinA = Math.sin(expOrbitAngle);
        const orbitFollow = Math.min(1, dt * 6.5);
        const yCenter = ambientRef.current ? 0 : EXP_CENTER_Y;
        const shellScale = ambientRef.current ? 0.92 : 0.86 + speechSurge * 0.45;

        expMat.opacity = ambientRef.current ? 0.45 : 0.62;
        expMat.size = 0.046;

        for (let i = 0; i < EXPLOSION_PARTICLE_COUNT; i++) {
          const i3 = i * 3;
          const hx = expHome[i3] * shellScale;
          const hy = expHome[i3 + 1] * shellScale;
          const hz = expHome[i3 + 2] * shellScale;

          const rx = hx * cosA - hz * sinA;
          const rz = hx * sinA + hz * cosA;
          const ry = hy + yCenter + Math.sin(elapsed * 0.8 + expSeeds[i]) * 0.04;

          expPos[i3] += (rx - expPos[i3]) * orbitFollow;
          expPos[i3 + 1] += (ry - expPos[i3 + 1]) * orbitFollow;
          expPos[i3 + 2] += (rz - expPos[i3 + 2]) * orbitFollow;
          expVel[i3] = 0;
          expVel[i3 + 1] = 0;
          expVel[i3 + 2] = 0;
        }
        expPosAttr.needsUpdate = true;

        // Smooth re-ignition pop after 5.0s reformation
        reformIgnitionScale += (1.0 - reformIgnitionScale) * Math.min(1, dt * 6.5);
        rootGroup.visible = true;
        leftPlasmaGroup.visible = false;
        rightPlasmaGroup.visible = false;
        bridgeLine.visible = false;
        splitMix = 0;
        rootGroup.scale.setScalar(Math.max(0.01, BASE_CORE_SCALE * reformIgnitionScale));
      }

      // Animate bright fusion / re-ignition energy pulse ring
      if (fusionFlash > 0.01) {
        fusionFlash = Math.max(0, fusionFlash - dt * 1.75);
        const expand = 1 + (1 - fusionFlash) * 4.5;
        fusionRing.scale.setScalar(expand * BASE_CORE_SCALE * 1.6);
        fusionRingMat.opacity = fusionFlash * 0.94;
        if (bloomPass) {
          bloomPass.strength = Math.min(0.96, bloomPass.strength + fusionFlash * 0.45);
        }
      } else {
        fusionRing.visible = false;
        fusionRingMat.opacity = 0;
      }

      if (handDriving && hand && !isExploded && splitMix < 0.25) {
        // Unified single-core hand tracking: silky lerp mapping palm X/Y/roll to X/Y/Z quaternion
        const handLerp = Math.min(1, dt * 7.5);
        smoothHandX += (hand.handX - smoothHandX) * handLerp;
        smoothHandY += (hand.handY - smoothHandY) * handLerp;
        smoothHandRoll += (hand.handRoll - smoothHandRoll) * handLerp;

        handEuler.set(smoothHandY * 1.45, smoothHandX * Math.PI, -smoothHandRoll * 0.9, 'YXZ');
        handTargetQuat.setFromEuler(handEuler);
        rootGroup.quaternion.slerp(handTargetQuat, Math.min(1, dt * 8.5));

        // Spread fingers wide (1) -> zoom IN (2.3); pinch tight (0) -> zoom OUT (9.2)
        const desiredHandZoom = 9.2 - hand.pinchOpenness * (9.2 - 2.3);
        targetZoom += (desiredHandZoom - targetZoom) * Math.min(1, dt * 6.5);

        angVelX = 0;
        angVelY = 0;
        angVelZ = 0;
      } else if (!isDragging) {
        // Apply smooth momentum/inertia damping with zero pole lock across X, Y, and Z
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

      // Smooth damped pinch / mouse-wheel / hand-pinch zoom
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
          : 'Interactive 3D plasma core — drag to rotate X, Y, Z axes and pinch or scroll to zoom'
      }
      aria-hidden={ambient}
    >
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
}
