import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { getUltronAudioLevel, isUltronAudioPlaying } from '../utils/ultronAudioEngine';
import type { JarvisCoreState } from './JarvisCoreOrb';

interface JarvisHologram3DProps {
  state: JarvisCoreState;
  ambient: boolean;
  className?: string;
}

interface PlasmaStateConfig {
  outerHex: number;
  innerHex: number;
  centerHex: number;
  speedMult: number;
  targetScale: number;
  sparkScatter: number;
  pulseFreq: number;
  pulseAmp: number;
  bloomStrength: number;
  haloOpacity: number;
}

// Strict two-color palette: Electric Blue (#0088FF / #00D4FF) & Ultron Crimson Red (#FF1A1A / #FF4D4D) + #FFFFFF core
const BASE_CORE_SCALE = 0.65;

const PLASMA_STATE_CONFIG: Record<JarvisCoreState, PlasmaStateConfig> = {
  idle: {
    outerHex: 0x0088ff,
    innerHex: 0x00d4ff,
    centerHex: 0xffffff,
    speedMult: 1.0,
    targetScale: 1.0,
    sparkScatter: 0.96,
    pulseFreq: 1.6,
    pulseAmp: 0.04,
    bloomStrength: 0.92,
    haloOpacity: 0.56,
  },
  listening: {
    outerHex: 0x0088ff,
    innerHex: 0x00d4ff,
    centerHex: 0xffffff,
    speedMult: 1.85,
    targetScale: 1.08,
    sparkScatter: 1.1,
    pulseFreq: 5.2,
    pulseAmp: 0.08,
    bloomStrength: 1.1,
    haloOpacity: 0.72,
  },
  thinking: {
    outerHex: 0xff1a1a,
    innerHex: 0xff4d4d,
    centerHex: 0xffffff,
    speedMult: 3.1,
    targetScale: 1.14,
    sparkScatter: 1.16,
    pulseFreq: 6.2,
    pulseAmp: 0.1,
    bloomStrength: 1.24,
    haloOpacity: 0.76,
  },
  speaking: {
    outerHex: 0xff1a1a,
    innerHex: 0xff4d4d,
    centerHex: 0xffffff,
    speedMult: 3.6,
    targetScale: 1.26,
    sparkScatter: 1.3,
    pulseFreq: 8.4,
    pulseAmp: 0.12,
    bloomStrength: 1.38,
    haloOpacity: 0.86,
  },
};

function createSoftParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.22, 'rgba(255,255,255,0.88)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHaloGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.14, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.32, 'rgba(255,255,255,0.34)');
    g.addColorStop(0.62, 'rgba(255,255,255,0.08)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMicroSparkTexture(): THREE.CanvasTexture {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fillRect(size / 2 - 2.5, size / 2 - 2.5, 5, 5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates thin glowing curved plasma filaments & orbital light trails as vertex-colored
 * THREE.LineSegments with bright leading heads and soft fading tails.
 */
function buildPlasmaFilaments(
  arcCount: number,
  segmentsPerArc: number,
  rMin: number,
  rMax: number,
  arcSpanMin: number,
  arcSpanMax: number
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
    const waveAmp = 0.03 + Math.random() * 0.08;
    const wavePhase = Math.random() * Math.PI * 2;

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
      const y0 = Math.cos(t0 * Math.PI * (waveFreq - 0.5) + wavePhase) * waveAmp * 1.1;
      const y1 = Math.cos(t1 * Math.PI * (waveFreq - 0.5) + wavePhase) * waveAmp * 1.1;

      p0.set(Math.cos(ang0) * r0, y0, Math.sin(ang0) * r0).applyQuaternion(quat);
      p1.set(Math.cos(ang1) * r1, y1, Math.sin(ang1) * r1).applyQuaternion(quat);

      positions[ptr * 3] = p0.x;
      positions[ptr * 3 + 1] = p0.y;
      positions[ptr * 3 + 2] = p0.z;
      const fade0 = Math.sin(t0 * Math.PI) * (0.28 + 0.72 * t0);
      intensities[ptr * 3] = fade0;
      intensities[ptr * 3 + 1] = fade0;
      intensities[ptr * 3 + 2] = fade0;
      ptr++;

      positions[ptr * 3] = p1.x;
      positions[ptr * 3 + 1] = p1.y;
      positions[ptr * 3 + 2] = p1.z;
      const fade1 = Math.sin(t1 * Math.PI) * (0.28 + 0.72 * t1);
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
 * Generates an orbital cloud of fine glowing plasma particles distributed across tilted
 * intersecting orbital planes so it swirls organically like a high-energy Vision/Ultron core.
 */
function buildOrbitalParticleCloud(
  count: number,
  planeCount: number,
  rMin: number,
  rMax: number,
  verticalSpread: number
): THREE.BufferGeometry {
  const positions = new Float32Array(count * 3);
  const quats: THREE.Quaternion[] = [];
  for (let p = 0; p < planeCount; p++) {
    const e = new THREE.Euler(
      (Math.random() - 0.5) * Math.PI * 1.85,
      (Math.random() - 0.5) * Math.PI * 1.85,
      (Math.random() - 0.5) * Math.PI * 1.85
    );
    quats.push(new THREE.Quaternion().setFromEuler(e));
  }

  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const q = quats[i % planeCount];
    const r = rMin + Math.pow(Math.random(), 0.9) * (rMax - rMin);
    const theta = Math.random() * Math.PI * 2;
    const jitterY = (Math.random() - 0.5) * verticalSpread;
    v.set(Math.cos(theta) * r, jitterY, Math.sin(theta) * r).applyQuaternion(q);
    positions[i * 3] = v.x;
    positions[i * 3 + 1] = v.y;
    positions[i * 3 + 2] = v.z;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return geo;
}

/**
 * Generates scattered outer data sparks drifting radially away from the plasma core.
 */
function buildOuterSparkField(count: number, rMin: number, rMax: number): {
  geometry: THREE.BufferGeometry;
  baseDirections: Float32Array;
  baseRadii: Float32Array;
  driftSeeds: Float32Array;
} {
  const positions = new Float32Array(count * 3);
  const baseDirections = new Float32Array(count * 3);
  const baseRadii = new Float32Array(count);
  const driftSeeds = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const dx = Math.sin(phi) * Math.cos(theta);
    const dy = Math.cos(phi);
    const dz = Math.sin(phi) * Math.sin(theta);
    const r = rMin + Math.pow(Math.random(), 1.15) * (rMax - rMin);

    baseDirections[i * 3] = dx;
    baseDirections[i * 3 + 1] = dy;
    baseDirections[i * 3 + 2] = dz;
    baseRadii[i] = r;
    driftSeeds[i] = Math.random() * Math.PI * 2;

    positions[i * 3] = dx * r;
    positions[i * 3 + 1] = dy * r;
    positions[i * 3 + 2] = dz * r;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return { geometry, baseDirections, baseRadii, driftSeeds };
}

/**
 * High-energy cinematic Vision / Ultron plasma particle core powered by Three.js.
 * Pure #000000 background, strict Electric Blue (#0088FF / #00D4FF) and Ultron Crimson Red
 * (#FF1A1A / #FF4D4D) two-color palette with a white-hot #FFFFFF core, 3,650+ swirling particles,
 * thin plasma filaments, additive bloom halos, and full touch/mouse X/Y/Z rotation + zoom.
 */
export function JarvisHologram3D({ state, ambient, className = '' }: JarvisHologram3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<JarvisCoreState>(state);
  const ambientRef = useRef<boolean>(ambient);
  stateRef.current = state;
  ambientRef.current = ambient;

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
    renderer.toneMappingExposure = 1.15;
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

    const camera = new THREE.PerspectiveCamera(44, initialW / initialH, 0.1, 80);
    camera.position.set(0, 0.25, 6.4);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.055;
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.enablePan = false;
    controls.minDistance = 2.0;
    controls.maxDistance = 10.5;
    controls.rotateSpeed = 0.85;
    controls.zoomSpeed = 0.9;

    const onControlStart = () => {
      renderer.domElement.style.cursor = 'grabbing';
    };
    const onControlEnd = () => {
      renderer.domElement.style.cursor = 'grab';
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('end', onControlEnd);

    // Optional real UnrealBloomPass post-processing on hardware GPU (multi-layer glow sprites always active)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      try {
        composer = new EffectComposer(renderer);
        composer.addPass(new RenderPass(scene, camera));
        bloomPass = new UnrealBloomPass(
          new THREE.Vector2(initialW, initialH),
          PLASMA_STATE_CONFIG[stateRef.current].bloomStrength,
          0.62,
          0.16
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

    const softParticleTex = track(createSoftParticleTexture());
    const haloGlowTex = track(createHaloGlowTexture());
    const sparkTex = track(createMicroSparkTexture());

    const initCfg = PLASMA_STATE_CONFIG[stateRef.current];
    const outerColor = new THREE.Color(initCfg.outerHex);
    const innerColor = new THREE.Color(initCfg.innerHex);
    const centerColor = new THREE.Color(initCfg.centerHex);

    const rootGroup = new THREE.Group();
    rootGroup.scale.setScalar(BASE_CORE_SCALE);
    scene.add(rootGroup);

    // Inner swirling energy core assembly
    const innerGroup = new THREE.Group();
    rootGroup.add(innerGroup);

    // Outer expanding orbital streaks & particle assembly (scales 1.0 -> 1.35 when speaking)
    const outerGroup = new THREE.Group();
    rootGroup.add(outerGroup);

    // 1. Dense pulsing white-hot center sphere + multi-layer radial additive bloom sprites
    const centerCoreGeo = track(new THREE.SphereGeometry(0.28, 28, 28));
    const centerCoreMat = track(
      new THREE.MeshBasicMaterial({
        color: centerColor.clone(),
        transparent: true,
        opacity: 1.0,
        blending: THREE.AdditiveBlending,
      })
    );
    const centerCoreMesh = new THREE.Mesh(centerCoreGeo, centerCoreMat);
    innerGroup.add(centerCoreMesh);

    const innerBloomMat = track(
      new THREE.SpriteMaterial({
        map: haloGlowTex,
        color: innerColor.clone(),
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const innerBloomSprite = new THREE.Sprite(innerBloomMat);
    innerBloomSprite.scale.set(2.25, 2.25, 1);
    innerGroup.add(innerBloomSprite);

    const outerHaloMat = track(
      new THREE.SpriteMaterial({
        map: haloGlowTex,
        color: outerColor.clone(),
        transparent: true,
        opacity: initCfg.haloOpacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const outerHaloSprite = new THREE.Sprite(outerHaloMat);
    outerHaloSprite.scale.set(4.9, 4.9, 1);
    outerGroup.add(outerHaloSprite);

    const whiteHotSpriteMat = track(
      new THREE.SpriteMaterial({
        map: haloGlowTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const whiteHotSprite = new THREE.Sprite(whiteHotSpriteMat);
    whiteHotSprite.scale.set(1.15, 1.15, 1);
    innerGroup.add(whiteHotSprite);

    // 2. Dense inner plasma particle cloud (1,400 fine particles)
    const innerPlasmaGeo = track(buildOrbitalParticleCloud(1400, 9, 0.36, 1.05, 0.42));
    const innerPlasmaMat = track(
      new THREE.PointsMaterial({
        map: softParticleTex,
        color: innerColor.clone(),
        size: 0.068,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    const innerPlasmaPoints = new THREE.Points(innerPlasmaGeo, innerPlasmaMat);
    innerGroup.add(innerPlasmaPoints);

    // 3. Tangled, fast-moving inner plasma filaments
    const innerFilamentGeo = track(buildPlasmaFilaments(85, 16, 0.44, 1.12, Math.PI * 0.65, Math.PI * 1.45));
    const innerFilamentMat = track(
      new THREE.LineBasicMaterial({
        color: innerColor.clone(),
        vertexColors: true,
        transparent: true,
        opacity: 0.64,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const innerFilamentsA = new THREE.LineSegments(innerFilamentGeo, innerFilamentMat);
    innerGroup.add(innerFilamentsA);

    const innerFilamentsBGeo = track(buildPlasmaFilaments(60, 14, 0.56, 1.24, Math.PI * 0.45, Math.PI * 1.1));
    const innerFilamentsBMat = track(
      new THREE.LineBasicMaterial({
        color: 0xffffff,
        vertexColors: true,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const innerFilamentsB = new THREE.LineSegments(innerFilamentsBGeo, innerFilamentsBMat);
    innerGroup.add(innerFilamentsB);

    // 4. Outer tilted intersecting orbital particle streaks (1,600 fine particles)
    const outerSwirlGeoA = track(buildOrbitalParticleCloud(950, 7, 1.12, 2.08, 0.14));
    const outerSwirlMatA = track(
      new THREE.PointsMaterial({
        map: softParticleTex,
        color: outerColor.clone(),
        size: 0.056,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    const outerSwirlA = new THREE.Points(outerSwirlGeoA, outerSwirlMatA);
    outerGroup.add(outerSwirlA);

    const outerSwirlGeoB = track(buildOrbitalParticleCloud(650, 6, 1.38, 2.38, 0.18));
    const outerSwirlMatB = track(
      new THREE.PointsMaterial({
        map: softParticleTex,
        color: innerColor.clone(),
        size: 0.046,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    const outerSwirlB = new THREE.Points(outerSwirlGeoB, outerSwirlMatB);
    outerGroup.add(outerSwirlB);

    // 5. Thin glowing outer orbital plasma light trails (two counter-rotating layers)
    const outerTrailsGeoA = track(buildPlasmaFilaments(95, 18, 1.16, 2.25, Math.PI * 0.55, Math.PI * 1.35));
    const outerTrailsMatA = track(
      new THREE.LineBasicMaterial({
        color: outerColor.clone(),
        vertexColors: true,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const outerTrailsA = new THREE.LineSegments(outerTrailsGeoA, outerTrailsMatA);
    outerGroup.add(outerTrailsA);

    const outerTrailsGeoB = track(buildPlasmaFilaments(65, 14, 1.48, 2.52, Math.PI * 0.32, Math.PI * 0.95));
    const outerTrailsMatB = track(
      new THREE.LineBasicMaterial({
        color: innerColor.clone(),
        vertexColors: true,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const outerTrailsB = new THREE.LineSegments(outerTrailsGeoB, outerTrailsMatB);
    outerGroup.add(outerTrailsB);

    // 6. Scattered outer data sparks drifting radially (650 micro-square/dot particles -> total 3,650 particles)
    const sparkData = buildOuterSparkField(650, 1.65, 3.65);
    track(sparkData.geometry);
    const sparksMat = track(
      new THREE.PointsMaterial({
        map: sparkTex,
        color: outerColor.clone(),
        size: 0.088,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    const sparkPoints = new THREE.Points(sparkData.geometry, sparksMat);
    rootGroup.add(sparkPoints);

    const sparkPosAttr = sparkData.geometry.getAttribute('position') as THREE.BufferAttribute;

    const targetOuterColor = new THREE.Color();
    const targetInnerColor = new THREE.Color();
    let currentOuterScale = initCfg.targetScale;
    let currentSparkScatter = initCfg.sparkScatter;
    let currentSpeed = initCfg.speedMult;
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
      const lerpAlpha = Math.min(1, dt * 3.8);

      // Smooth Blue <-> Red color interpolation (never purple/yellow/orange/teal)
      targetOuterColor.setHex(cfg.outerHex);
      targetInnerColor.setHex(cfg.innerHex);
      outerColor.lerp(targetOuterColor, lerpAlpha);
      innerColor.lerp(targetInnerColor, lerpAlpha);

      outerSwirlMatA.color.copy(outerColor);
      outerTrailsMatA.color.copy(outerColor);
      outerHaloMat.color.copy(outerColor);
      sparksMat.color.copy(outerColor);

      innerPlasmaMat.color.copy(innerColor);
      innerFilamentMat.color.copy(innerColor);
      outerSwirlMatB.color.copy(innerColor);
      outerTrailsMatB.color.copy(innerColor);
      innerBloomMat.color.copy(innerColor);

      // Real-time AnalyserNode speech amplitude drives the crimson red plasma orb with every word spoken;
      // falls back seamlessly to a smooth synthetic wave if browser speechSynthesis is used instead.
      const liveAudioLevel = getUltronAudioLevel();
      const usingLiveAnalyser = activeState === 'speaking' && (isUltronAudioPlaying() || liveAudioLevel > 0.02);

      const speechSurge =
        activeState === 'speaking'
          ? usingLiveAnalyser
            ? liveAudioLevel * 0.34
            : 0.085 * Math.sin(elapsed * 11.5) + 0.05 * Math.sin(elapsed * 19.3)
          : activeState === 'listening'
            ? 0.045 * Math.sin(elapsed * 6.5)
            : activeState === 'thinking'
              ? 0.055 * Math.sin(elapsed * 8.2)
              : 0.015 * Math.sin(elapsed * 1.4);

      const desiredScale = Math.max(0.96, cfg.targetScale + speechSurge);
      currentOuterScale += (desiredScale - currentOuterScale) * Math.min(1, dt * (usingLiveAnalyser ? 12.0 : 5.2));
      currentSparkScatter += (cfg.sparkScatter + speechSurge * 0.9 - currentSparkScatter) * Math.min(1, dt * (usingLiveAnalyser ? 10.0 : 4.2));
      currentSpeed += (cfg.speedMult + (usingLiveAnalyser ? liveAudioLevel * 1.8 : 0) - currentSpeed) * Math.min(1, dt * 4.2);
      currentHaloOpacity += (cfg.haloOpacity - currentHaloOpacity) * lerpAlpha;

      outerGroup.scale.setScalar(currentOuterScale);
      outerHaloMat.opacity = Math.min(1, currentHaloOpacity + speechSurge * 0.85);
      const haloSize = 4.5 + currentOuterScale * 0.85 + (usingLiveAnalyser ? liveAudioLevel * 1.15 : Math.sin(elapsed * cfg.pulseFreq) * 0.25);
      outerHaloSprite.scale.set(haloSize, haloSize, 1);

      const corePulse =
        1 +
        Math.sin(elapsed * cfg.pulseFreq) * (usingLiveAnalyser ? cfg.pulseAmp * 0.45 : cfg.pulseAmp) +
        speechSurge * (usingLiveAnalyser ? 1.05 : 0.65);
      centerCoreMesh.scale.setScalar(corePulse);
      whiteHotSprite.scale.setScalar(1.08 + corePulse * 0.38);
      innerBloomSprite.scale.setScalar(1.95 + corePulse * 0.62);

      if (bloomPass) {
        currentBloom += (cfg.bloomStrength + speechSurge * 1.45 - currentBloom) * Math.min(1, dt * (usingLiveAnalyser ? 10.0 : 4.8));
        bloomPass.strength = Math.max(0.6, currentBloom);
      }

      // Fast, tangled multi-axis orbital plasma rotation
      innerPlasmaPoints.rotation.y += dt * 0.42 * currentSpeed;
      innerPlasmaPoints.rotation.x += dt * 0.16 * currentSpeed;
      innerFilamentsA.rotation.y -= dt * 0.56 * currentSpeed;
      innerFilamentsA.rotation.z += dt * 0.28 * currentSpeed;
      innerFilamentsB.rotation.x += dt * 0.64 * currentSpeed;
      innerFilamentsB.rotation.y += dt * 0.32 * currentSpeed;

      outerSwirlA.rotation.y += dt * 0.22 * currentSpeed;
      outerSwirlA.rotation.z -= dt * 0.08 * currentSpeed;
      outerSwirlB.rotation.y -= dt * 0.18 * currentSpeed;
      outerSwirlB.rotation.x += dt * 0.11 * currentSpeed;

      outerTrailsA.rotation.y += dt * 0.26 * currentSpeed;
      outerTrailsA.rotation.x -= dt * 0.09 * currentSpeed;
      outerTrailsB.rotation.z += dt * 0.21 * currentSpeed;
      outerTrailsB.rotation.y -= dt * 0.14 * currentSpeed;

      sparkPoints.rotation.y += dt * 0.08 * currentSpeed;
      sparkPoints.rotation.x = Math.sin(elapsed * 0.22) * 0.12;

      // Animate outer data sparks drifting outward dynamically
      const posArr = sparkPosAttr.array as Float32Array;
      const dirs = sparkData.baseDirections;
      const radii = sparkData.baseRadii;
      const seeds = sparkData.driftSeeds;
      for (let i = 0; i < radii.length; i++) {
        const wave = ((elapsed * (0.16 + 0.09 * currentSpeed) + seeds[i]) % 1);
        const r = radii[i] * currentSparkScatter + wave * (activeState === 'speaking' ? 0.85 : 0.38);
        posArr[i * 3] = dirs[i * 3] * r;
        posArr[i * 3 + 1] = dirs[i * 3 + 1] * r;
        posArr[i * 3 + 2] = dirs[i * 3 + 2] * r;
      }
      sparkPosAttr.needsUpdate = true;

      rootGroup.position.y = ambientRef.current ? 0 : Math.sin(elapsed * 1.1) * 0.04 + 0.04;

      controls.update();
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
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('end', onControlEnd);
      controls.dispose();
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
