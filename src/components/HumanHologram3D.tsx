import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { getUltronAudioLevel, isUltronAudioPlaying } from '../utils/ultronAudioEngine';
import type { ActiveThemeColorRefValue } from '../utils/jarvisThemePalette';
import type { HandGestureTarget } from '../utils/useHandGestureControl';
import type { JarvisCoreState } from './JarvisCoreOrb';

interface HumanHologram3DProps {
  state: JarvisCoreState;
  ambient: boolean;
  assemblyKey: number;
  className?: string;
  colorOverride?: 'auto' | 'cyan' | 'red' | 'gold' | 'emerald';
  handTargetRef?: React.MutableRefObject<HandGestureTarget>;
  activeThemeColorRef?: React.MutableRefObject<ActiveThemeColorRefValue>;
  leftEyeOpenRef?: React.MutableRefObject<number>;
  rightEyeOpenRef?: React.MutableRefObject<number>;
  faceActiveRef?: React.MutableRefObject<boolean>;
}

// Default signature topographic palette (electric cyan + golden-amber face/vein highlights)
const DEFAULT_CYAN = 0x00e5ff;
const DEFAULT_AMBER = 0xff9500;

// Smooth 4.0s bust assembly on pure pitch-black (#000000) canvas
const BUST_ASSEMBLE_SEC = 4.0;

// Head pivot height in bustGroup local coordinates (base of skull / upper neck)
const HEAD_PIVOT_Y = -0.06;

// Face center origin for blink-triggered radial wave (head-local and torso-local aligned)
const FACE_WAVE_ORIGIN_HEAD = new THREE.Vector3(0.0, 0.56, 0.46);
const FACE_WAVE_ORIGIN_TORSO = new THREE.Vector3(0.0, HEAD_PIVOT_Y + 0.56, 0.46);

// 42,600 total GPU-accelerated micro-particles (eye-free, mountain-free)
const TORSO_PARTICLE_COUNT = 20000;
const HEAD_PARTICLE_COUNT = 19000;
const CROWN_MIST_COUNT = 3600;

/**
 * Exact CSS cubic-bezier(0.22, 1, 0.36, 1) evaluator using Newton-Raphson solver.
 */
function cubicBezierEaseOut(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  if (x <= 0) return 0;
  if (x >= 1) return 1;

  // Control points: P1 = (0.22, 1.0), P2 = (0.36, 1.0)
  const cx = 3 * 0.22;
  const bx = 3 * (0.36 - 0.22) - cx;
  const ax = 1 - cx - bx;

  const cy = 3 * 1.0;
  const by = 3 * (1.0 - 1.0) - cy;
  const ay = 1 - cy - by;

  let u = x;
  for (let i = 0; i < 6; i++) {
    const sampleX = ((ax * u + bx) * u + cx) * u - x;
    const dX = (3 * ax * u + 2 * bx) * u + cx;
    if (Math.abs(dX) < 1e-5) break;
    u -= sampleX / dX;
    u = Math.min(1, Math.max(0, u));
  }
  return ((ay * u + by) * u + cy) * u;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates a point on the anatomical 3D Human HEAD surface in head-local coordinates
 * (`hy` from 0.00 = jaw base/chin bottom to 1.38 = crown of skull; `theta = 0` is front face `+Z`).
 */
function sampleHeadSurface(hy: number, theta: number, out: THREE.Vector3): void {
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const absT = Math.abs(theta);

  let rx = 0.0;
  let rz = 0.0;
  let zShift = 0.0;

  if (hy < 0.08) {
    const u = smoothstep(0.0, 0.08, hy);
    rx = 0.12 + 0.14 * u;
    rz = 0.15 + 0.18 * u;
    zShift = 0.08 * u;
  } else if (hy < 0.42) {
    const u = (hy - 0.08) / 0.34;
    const e = Math.pow(u, 0.72);
    rx = 0.26 + 0.21 * e;
    rz = 0.33 + 0.22 * e;
    zShift = 0.08 - 0.02 * u;
  } else if (hy < 0.88) {
    const u = (hy - 0.42) / 0.46;
    rx = 0.47 + 0.055 * Math.sin(u * Math.PI * 0.92);
    rz = 0.55 + 0.06 * Math.sin(u * Math.PI * 0.88);
    zShift = 0.06 - 0.03 * u;
  } else {
    const u = clamp((hy - 0.88) / 0.50, 0, 1);
    const dome = Math.sqrt(Math.max(0.002, 1 - u * u));
    rx = 0.51 * dome;
    rz = 0.59 * dome;
    zShift = 0.03 * (1 - u) - 0.04 * u;
  }

  const frontMask = smoothstep(-0.35, 0.65, cosT);

  // Subtle tapered V-shape chin projection
  const chinMask =
    smoothstep(0.02, 0.16, hy) *
    (1 - smoothstep(0.16, 0.34, hy)) *
    Math.exp(-Math.pow(absT / 0.55, 2));
  rz += chinMask * 0.095;

  // Jaw angle definition (gonion)
  const jawAngleMask =
    smoothstep(0.18, 0.30, hy) *
    (1 - smoothstep(0.32, 0.48, hy)) *
    Math.exp(-Math.pow((absT - 1.15) / 0.40, 2));
  rx += jawAngleMask * 0.035;

  // Cheekbone (zygomatic) highlight
  const cheekMask =
    Math.exp(-Math.pow((hy - 0.54) / 0.11, 2)) *
    Math.exp(-Math.pow((absT - 0.58) / 0.28, 2));
  rx += cheekMask * 0.032;
  rz += cheekMask * 0.036;

  // Lips / mouth silhouette
  const mouthHeight = Math.exp(-Math.pow((hy - 0.28) / 0.045, 2));
  const mouthWidth = Math.exp(-Math.pow(absT / 0.28, 2));
  const mouthCrease = Math.exp(-Math.pow((hy - 0.28) / 0.014, 2)) * mouthWidth;
  rz += mouthHeight * mouthWidth * 0.055 - mouthCrease * 0.025;

  // Sculpted nose bridge & tip
  const noseWidth = Math.exp(-Math.pow(absT / 0.18, 2));
  const noseBridge =
    smoothstep(0.42, 0.54, hy) * (1 - smoothstep(0.68, 0.80, hy)) * noseWidth;
  const noseTip =
    Math.exp(-Math.pow((hy - 0.47) / 0.068, 2)) *
    Math.exp(-Math.pow(absT / 0.15, 2));
  const noseBump = noseBridge * 0.088 + noseTip * 0.105;

  // Subtle orbital hollow contours (strictly eye-free, sculpted in topography only)
  const orbitalY = Math.exp(-Math.pow((hy - 0.67) / 0.072, 2));
  const orbitalX = Math.exp(-Math.pow((absT - 0.36) / 0.16, 2)) * frontMask;
  const socketIndent = orbitalY * orbitalX * 0.078;

  // Brow ridge overhang
  const browMask =
    Math.exp(-Math.pow((hy - 0.78) / 0.052, 2)) *
    Math.exp(-Math.pow(absT / 0.68, 2));

  // Subtle ear contours on the sides
  const earMask =
    Math.exp(-Math.pow((hy - 0.56) / 0.14, 2)) *
    Math.exp(-Math.pow((absT - 1.56) / 0.15, 2));
  rx += earMask * 0.055;

  // Back of skull (occipital fullness)
  const occiput =
    smoothstep(0.40, 0.72, hy) *
    (1 - smoothstep(0.88, 1.18, hy)) *
    smoothstep(-0.2, -0.85, cosT);

  const frontDelta = frontMask * (noseBump + browMask * 0.042 - socketIndent);
  const backDelta = occiput * 0.065;

  let x = sinT * Math.max(0.01, rx);
  let z =
    cosT * Math.max(0.01, rz) + zShift + frontDelta * cosT - backDelta * Math.abs(cosT);

  if (hy < 0.24 && cosT > 0.2) {
    x *= 0.88 + 0.12 * smoothstep(0.0, 0.24, hy);
  }
  if (hy < 0.09 && cosT < -0.1) {
    z *= 0.78;
  }

  out.set(x, hy, z);
}

/**
 * Evaluates a point on the anatomical 3D NECK & BROAD SHOULDERS surface
 * in bustGroup coordinates (`y` from -1.68 = lower chest to -0.02 = upper neck/jaw merge).
 */
function sampleTorsoSurface(y: number, theta: number, out: THREE.Vector3): void {
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const absT = Math.abs(theta);

  let rx = 0.26;
  let rz = 0.27;
  let zShift = -0.02;

  if (y > -0.42) {
    const u = clamp((y + 0.42) / 0.40, 0, 1);
    rx = 0.285 - 0.032 * Math.sin(u * Math.PI * 0.65) + 0.012 * u;
    rz = 0.295 - 0.025 * Math.sin(u * Math.PI * 0.65);
    zShift = -0.03 + 0.03 * u;

    const scmAngle = 0.42 + (1 - u) * 0.26;
    const scm = Math.exp(-Math.pow((absT - scmAngle) / 0.14, 2));
    rz += scm * 0.022 * Math.max(0, cosT);
  } else if (y > -0.78) {
    const u = clamp((-0.42 - y) / 0.36, 0, 1);
    const flare = smoothstep(0.0, 1.0, u);
    rx = 0.285 + 1.24 * Math.pow(flare, 0.78);
    rz = 0.295 + 0.29 * Math.pow(flare, 0.85);
    zShift = -0.03 - 0.04 * flare;

    const clavMask =
      Math.exp(-Math.pow((y + 0.64) / 0.055, 2)) *
      smoothstep(0.18, 0.85, absT) *
      (1 - smoothstep(0.95, 1.38, absT)) *
      smoothstep(0.0, 0.65, cosT);
    rz += clavMask * 0.052;
  } else {
    const u = clamp((-0.78 - y) / 0.90, 0, 1);
    const shoulderCap = Math.sin(clamp(u * 1.45, 0, 1) * Math.PI * 0.5);
    rx = 1.525 - 0.28 * Math.pow(u, 0.92) + 0.06 * Math.sin(shoulderCap * Math.PI);
    rz = 0.585 - 0.07 * u;
    zShift = -0.07;

    const pec =
      Math.exp(-Math.pow((y + 1.06) / 0.24, 2)) *
      Math.exp(-Math.pow((absT - 0.45) / 0.32, 2)) *
      smoothstep(0.0, 0.55, cosT);
    const sternum =
      Math.exp(-Math.pow(absT / 0.14, 2)) * smoothstep(0.1, 0.7, cosT) * 0.035;
    const spine =
      Math.exp(-Math.pow((Math.PI - absT) / 0.22, 2)) * smoothstep(0.0, 0.5, -cosT) * 0.045;
    rz += pec * 0.075 - sternum - spine;
  }

  const shoulderSlopeY =
    y < -0.58 && y > -1.05
      ? -Math.pow(Math.abs(sinT), 2.4) * 0.11 * smoothstep(-0.55, -0.82, y)
      : 0;

  out.set(sinT * rx, y + shoulderSlopeY, cosT * rz + zShift);
}

/**
 * Generates horizontal topographic contour rings (`LineSegments` BufferGeometry)
 * with assembly start positions, stagger delay, and highlight weighting.
 */
function buildContourRingsGeometry(
  slices: number,
  segmentsPerRing: number,
  yMin: number,
  yMax: number,
  sampler: (y: number, theta: number, out: THREE.Vector3) => void,
  startYBase: number,
  startZBase: number,
  isHead: boolean
): THREE.BufferGeometry {
  const positions: number[] = [];
  const startPositions: number[] = [];
  const delays: number[] = [];
  const kinds: number[] = [];
  const intensities: number[] = [];

  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const pWorldYOffset = isHead ? HEAD_PIVOT_Y : 0;

  for (let s = 0; s < slices; s++) {
    const v = slices <= 1 ? 0.5 : s / (slices - 1);
    const y = yMin + v * (yMax - yMin);
    const baseDelay = isHead ? 0.14 + v * 0.28 : v * 0.18;

    for (let seg = 0; seg < segmentsPerRing; seg++) {
      if (isHead && v > 0.86 && seg % 7 === 0) continue;
      if (!isHead && v < 0.08 && seg % 9 === 0) continue;

      const t0 = (seg / segmentsPerRing) * Math.PI * 2;
      const t1 = ((seg + 1) / segmentsPerRing) * Math.PI * 2;
      sampler(y, t0, p0);
      sampler(y, t1, p1);

      const cosMid = Math.cos((t0 + t1) * 0.5);
      const frontGlow = smoothstep(-0.3, 0.88, cosMid);

      const isAmberEdge = isHead
        ? v > 0.22 && v < 0.66 && cosMid > 0.58 && (seg + s) % 5 === 0
        : v > 0.28 && v < 0.72 && cosMid > 0.72 && (seg + s) % 4 === 0;

      const kind = isAmberEdge ? 1.0 : 0.0;
      const lum = isHead
        ? 0.22 + frontGlow * 0.56 + (v > 0.78 ? 0.08 : 0)
        : 0.18 + frontGlow * 0.44;

      const pushVert = (p: THREE.Vector3) => {
        positions.push(p.x, p.y, p.z);
        startPositions.push(
          p.x * 0.92 + Math.sin(p.y * 12 + seg) * 0.22,
          startYBase - pWorldYOffset,
          startZBase + p.z * 0.32
        );
        delays.push(baseDelay);
        kinds.push(kind);
        intensities.push(lum);
      };

      pushVert(p0);
      pushVert(p1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aStartPos', new THREE.Float32BufferAttribute(startPositions, 3));
  geo.setAttribute('aDelay', new THREE.Float32BufferAttribute(delays, 1));
  geo.setAttribute('aKind', new THREE.Float32BufferAttribute(kinds, 1));
  geo.setAttribute('aIntensity', new THREE.Float32BufferAttribute(intensities, 1));
  return geo;
}

/**
 * Generates ultra-dense surface micro-particles (`THREE.Points`) wrapping tightly around
 * the human head, neck, and broad shoulders, with rising particle mist above the crown.
 */
function buildSurfaceParticlesGeometry(
  count: number,
  yMin: number,
  yMax: number,
  sampler: (y: number, theta: number, out: THREE.Vector3) => void,
  startYBase: number,
  startZBase: number,
  isHead: boolean,
  crownMistCount = 0
): THREE.BufferGeometry {
  const total = count + crownMistCount;
  const positions = new Float32Array(total * 3);
  const startPositions = new Float32Array(total * 3);
  const delays = new Float32Array(total);
  const kinds = new Float32Array(total);
  const intensities = new Float32Array(total);
  const seeds = new Float32Array(total);

  const p = new THREE.Vector3();
  const pWorldYOffset = isHead ? HEAD_PIVOT_Y : 0;

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const v = Math.random();
    const y = yMin + v * (yMax - yMin);
    const theta = Math.random() * Math.PI * 2;
    sampler(y, theta, p);

    const jitter = isHead ? 0.011 : 0.018;
    positions[i3] = p.x + (Math.random() - 0.5) * jitter;
    positions[i3 + 1] = p.y + (Math.random() - 0.5) * jitter;
    positions[i3 + 2] = p.z + (Math.random() - 0.5) * jitter;

    startPositions[i3] = p.x * 1.12 + (Math.random() - 0.5) * 0.9;
    startPositions[i3 + 1] = startYBase - pWorldYOffset + (Math.random() - 0.5) * 0.08;
    startPositions[i3 + 2] = startZBase + (Math.random() - 0.5) * 0.65;

    delays[i] = (isHead ? 0.12 + v * 0.30 : v * 0.20) + Math.random() * 0.06;

    const frontGlow = smoothstep(-0.35, 0.92, Math.cos(theta));
    const isWarmHighlight = isHead
      ? v > 0.24 && v < 0.68 && Math.cos(theta) > 0.50 && Math.random() < 0.22
      : v > 0.16 && v < 0.72 && Math.cos(theta) > 0.65 && Math.random() < 0.16;

    kinds[i] = isWarmHighlight ? 1.0 : 0.0;
    intensities[i] = 0.24 + frontGlow * 0.52 + Math.random() * 0.22;
    seeds[i] = Math.random() * Math.PI * 2;
  }

  // Rising dissolving particle mist above the crown of the head
  for (let m = 0; m < crownMistCount; m++) {
    const idx = count + m;
    const i3 = idx * 3;
    const h = Math.pow(Math.random(), 1.25);
    const theta = Math.random() * Math.PI * 2;
    const r = (0.12 + Math.random() * 0.38) * (1 + h * 0.85);
    const mx = Math.sin(theta) * r;
    const my = 1.16 + h * 0.82;
    const mz = Math.cos(theta) * r * 0.85;

    positions[i3] = mx;
    positions[i3 + 1] = my;
    positions[i3 + 2] = mz;

    startPositions[i3] = mx * 1.4 + (Math.random() - 0.5) * 0.6;
    startPositions[i3 + 1] = startYBase - pWorldYOffset;
    startPositions[i3 + 2] = startZBase + (Math.random() - 0.5) * 0.5;

    delays[idx] = 0.32 + h * 0.16;
    kinds[idx] = 2.0; // rising crown mist
    intensities[idx] = (1 - h * 0.68) * (0.28 + Math.random() * 0.42);
    seeds[idx] = Math.random() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aStartPos', new THREE.Float32BufferAttribute(startPositions, 3));
  geo.setAttribute('aDelay', new THREE.Float32BufferAttribute(delays, 1));
  geo.setAttribute('aKind', new THREE.Float32BufferAttribute(kinds, 1));
  geo.setAttribute('aIntensity', new THREE.Float32BufferAttribute(intensities, 1));
  geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
  return geo;
}

/**
 * Generates branching neural energy veins running down the front of the neck & sternum
 * into a glowing chest node.
 */
function buildNeuralVeinsGeometry(): { lines: THREE.BufferGeometry; nodes: THREE.BufferGeometry } {
  const lineVerts: number[] = [];
  const lineStarts: number[] = [];
  const lineDelays: number[] = [];
  const lineKinds: number[] = [];
  const lineInts: number[] = [];

  const nodeVerts: number[] = [];
  const nodeStarts: number[] = [];
  const nodeDelays: number[] = [];
  const nodeKinds: number[] = [];
  const nodeInts: number[] = [];
  const nodeSeeds: number[] = [];

  const samplePt = new THREE.Vector3();

  const branches: Array<Array<[number, number]>> = [
    [[-0.08, 0.0], [-0.22, 0.02], [-0.36, -0.02], [-0.52, 0.01], [-0.70, 0.0], [-0.94, 0.0]],
    [[-0.22, 0.02], [-0.34, -0.22], [-0.50, -0.38], [-0.66, -0.58], [-0.76, -0.82]],
    [[-0.22, 0.02], [-0.34, 0.22], [-0.50, 0.38], [-0.66, 0.58], [-0.76, 0.82]],
    [[-0.52, -0.18], [-0.68, -0.26], [-0.82, -0.16], [-0.94, 0.0]],
    [[-0.52, 0.18], [-0.68, 0.26], [-0.82, 0.16], [-0.94, 0.0]],
    [[-0.94, 0.0], [-1.10, -0.22], [-1.28, -0.44]],
    [[-0.94, 0.0], [-1.10, 0.22], [-1.28, 0.44]],
    [[-0.94, 0.0], [-1.16, 0.0]],
  ];

  for (let b = 0; b < branches.length; b++) {
    const pts = branches[b];
    for (let i = 0; i < pts.length - 1; i++) {
      const [y0, t0] = pts[i];
      const [y1, t1] = pts[i + 1];
      sampleTorsoSurface(y0, t0, samplePt);
      const p0x = samplePt.x;
      const p0y = samplePt.y;
      const p0z = samplePt.z + 0.018;

      sampleTorsoSurface(y1, t1, samplePt);
      const p1x = samplePt.x;
      const p1y = samplePt.y;
      const p1z = samplePt.z + 0.018;

      const d0 = 0.18 + b * 0.02 + i * 0.025;
      lineVerts.push(p0x, p0y, p0z, p1x, p1y, p1z);
      lineStarts.push(p0x, -2.8, 1.4, p1x, -2.8, 1.4);
      lineDelays.push(d0, d0 + 0.02);
      lineKinds.push(1.0, 1.0);
      lineInts.push(0.92, 0.88);

      nodeVerts.push(p1x, p1y, p1z + 0.006);
      nodeStarts.push(p1x, -2.8, 1.4);
      nodeDelays.push(d0 + 0.02);
      nodeKinds.push(1.0);
      nodeInts.push(0.95);
      nodeSeeds.push(Math.random() * Math.PI * 2);
    }
  }

  const lines = new THREE.BufferGeometry();
  lines.setAttribute('position', new THREE.Float32BufferAttribute(lineVerts, 3));
  lines.setAttribute('aStartPos', new THREE.Float32BufferAttribute(lineStarts, 3));
  lines.setAttribute('aDelay', new THREE.Float32BufferAttribute(lineDelays, 1));
  lines.setAttribute('aKind', new THREE.Float32BufferAttribute(lineKinds, 1));
  lines.setAttribute('aIntensity', new THREE.Float32BufferAttribute(lineInts, 1));

  const nodes = new THREE.BufferGeometry();
  nodes.setAttribute('position', new THREE.Float32BufferAttribute(nodeVerts, 3));
  nodes.setAttribute('aStartPos', new THREE.Float32BufferAttribute(nodeStarts, 3));
  nodes.setAttribute('aDelay', new THREE.Float32BufferAttribute(nodeDelays, 1));
  nodes.setAttribute('aKind', new THREE.Float32BufferAttribute(nodeKinds, 1));
  nodes.setAttribute('aIntensity', new THREE.Float32BufferAttribute(nodeInts, 1));
  nodes.setAttribute('aSeed', new THREE.Float32BufferAttribute(nodeSeeds, 1));

  return { lines, nodes };
}

/**
 * Custom GPU vertex+fragment shader for assembling topographic contour lines
 * with an expanding radial wave radiating outward from the center of the face on blink.
 */
function createAssemblyLineMaterial(
  primaryHex: number,
  secondaryHex: number,
  opacity: number,
  waveOrigin: THREE.Vector3
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPrimaryColor: { value: new THREE.Color(primaryHex) },
      uSecondaryColor: { value: new THREE.Color(secondaryHex) },
      uAssemble: { value: 0.0 },
      uOpacity: { value: opacity },
      uTime: { value: 0.0 },
      uWaveAge: { value: 99.0 },
      uWaveOrigin: { value: waveOrigin.clone() },
    },
    vertexShader: `
      attribute vec3 aStartPos;
      attribute float aDelay;
      attribute float aKind;
      attribute float aIntensity;
      uniform float uAssemble;
      uniform float uTime;
      uniform float uWaveAge;
      uniform vec3 uWaveOrigin;
      varying float vKind;
      varying float vAlpha;
      varying float vWave;
      void main() {
        float localT = clamp((uAssemble - aDelay) / max(0.25, 1.0 - aDelay), 0.0, 1.0);
        float eased = 1.0 - pow(1.0 - localT, 3.0);
        vec3 pos = mix(aStartPos, position, eased);
        pos.z += sin(eased * 3.14159265) * 0.28 * (1.0 - eased);

        // Expanding radial blink wave radiating outward from center of the face
        vec3 toVert = position - uWaveOrigin;
        float distFromFace = length(toVert);
        float waveRadius = uWaveAge * 2.05;
        float waveBand = exp(-pow((distFromFace - waveRadius) / 0.20, 2.0))
                       * smoothstep(1.85, 0.0, uWaveAge)
                       * smoothstep(0.0, 0.04, uWaveAge)
                       * eased;
        vec3 radialDir = distFromFace > 0.001 ? toVert / distFromFace : vec3(0.0, 0.0, 1.0);
        pos += radialDir * waveBand * 0.045;

        float shimmer = 0.88 + 0.12 * sin(uTime * 2.2 + position.y * 5.0);
        vKind = aKind;
        vWave = waveBand;
        vAlpha = aIntensity * smoothstep(0.0, 0.25, localT) * shimmer;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uPrimaryColor;
      uniform vec3 uSecondaryColor;
      uniform float uOpacity;
      varying float vKind;
      varying float vAlpha;
      varying float vWave;
      void main() {
        vec3 col = mix(uPrimaryColor, uSecondaryColor, vKind);
        col = mix(col, vec3(1.0), vWave * 0.65);
        float a = (vAlpha + vWave * 0.55) * uOpacity;
        if (a < 0.005) discard;
        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Custom GPU vertex+fragment shader for 42,600+ glowing micro-particles + crown mist,
 * featuring an expanding 3D radial blink wave radiating outward from the center of the face.
 */
function createAssemblyParticleMaterial(
  primaryHex: number,
  secondaryHex: number,
  pointSize: number,
  opacity: number,
  waveOrigin: THREE.Vector3
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPrimaryColor: { value: new THREE.Color(primaryHex) },
      uSecondaryColor: { value: new THREE.Color(secondaryHex) },
      uAssemble: { value: 0.0 },
      uOpacity: { value: opacity },
      uPointSize: { value: pointSize },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uTime: { value: 0.0 },
      uWaveAge: { value: 99.0 },
      uWaveOrigin: { value: waveOrigin.clone() },
    },
    vertexShader: `
      attribute vec3 aStartPos;
      attribute float aDelay;
      attribute float aKind;
      attribute float aIntensity;
      attribute float aSeed;
      uniform float uAssemble;
      uniform float uPointSize;
      uniform float uPixelRatio;
      uniform float uTime;
      uniform float uWaveAge;
      uniform vec3 uWaveOrigin;
      varying float vKind;
      varying float vAlpha;
      varying float vWave;
      void main() {
        float localT = clamp((uAssemble - aDelay) / max(0.25, 1.0 - aDelay), 0.0, 1.0);
        float eased = 1.0 - pow(1.0 - localT, 3.0);
        vec3 pos = mix(aStartPos, position, eased);

        // Graceful stream swirl upward while assembling
        float swirlAmp = sin(eased * 3.14159265) * 0.34;
        pos.x += sin(aSeed + eased * 4.5) * swirlAmp;
        pos.z += cos(aSeed * 1.3 + eased * 4.0) * swirlAmp * 0.85;

        // Rising particle mist above the crown of the head (aKind > 1.5)
        float mistFade = 1.0;
        if (aKind > 1.5) {
          float drift = fract(uTime * 0.18 + aSeed * 0.159);
          pos.y += drift * 0.56;
          pos.x += sin(uTime * 1.2 + aSeed) * 0.08 * drift;
          mistFade = sin(drift * 3.14159265);
        } else {
          pos.y += sin(uTime * 1.6 + aSeed) * 0.004 * eased;
        }

        // Expanding radial blink wave radiating outward in 3D from center of the face
        vec3 toVert = position - uWaveOrigin;
        float distFromFace = length(toVert);
        float waveRadius = uWaveAge * 2.05;
        float waveBand = exp(-pow((distFromFace - waveRadius) / 0.22, 2.0))
                       * smoothstep(1.85, 0.0, uWaveAge)
                       * smoothstep(0.0, 0.04, uWaveAge)
                       * eased;
        vec3 radialDir = distFromFace > 0.001 ? toVert / distFromFace : vec3(0.0, 0.0, 1.0);
        pos += radialDir * waveBand * (aKind > 1.5 ? 0.11 : 0.072);

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        float dist = max(1.2, -mvPosition.z);
        float kindScale = aKind > 0.5 && aKind < 1.5 ? 1.25 : 1.0;
        gl_PointSize = uPointSize * uPixelRatio * (320.0 / dist) * kindScale * (1.0 + waveBand * 0.92);
        gl_PointSize = clamp(gl_PointSize, 1.0, 14.0);

        vKind = aKind;
        vWave = waveBand;
        vAlpha = aIntensity * smoothstep(0.0, 0.2, localT) * mistFade;
      }
    `,
    fragmentShader: `
      uniform vec3 uPrimaryColor;
      uniform vec3 uSecondaryColor;
      uniform float uOpacity;
      varying float vKind;
      varying float vAlpha;
      varying float vWave;
      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if (d > 0.5) discard;
        float core = smoothstep(0.5, 0.05, d);
        float hot = pow(core, 2.2);
        vec3 baseCol = vKind > 1.5 ? uPrimaryColor : mix(uPrimaryColor, uSecondaryColor, vKind);
        vec3 finalCol = mix(baseCol, vec3(1.0), clamp(hot * 0.36 + vWave * 0.72, 0.0, 1.0));
        float a = core * (vAlpha + vWave * 0.65) * uOpacity;
        if (a < 0.006) discard;
        gl_FragColor = vec4(finalCol, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.18, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.42, 'rgba(255,255,255,0.28)');
    g.addColorStop(0.75, 'rgba(255,255,255,0.04)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Interactive Eye-Free 3D Topographic Human Hologram on pure pitch-black (#000000):
 *  - 42,600 GPU-driven surface micro-particles (20k torso + 19k head + 3.6k rising crown mist)
 *  - ~58 stacked horizontal topographic contour rings + warm glowing inner face core
 *  - Branching neck/sternum neural energy veins + glowing sternum node
 *  - Zero eyes and zero background mountains
 *  - Blink-triggered 3D radial wave expanding outward from the center of the face
 *  - Real-time 1-hand face-turning (yaw + pitch) + 2-hand double-pinch zoom (never explodes)
 */
export function HumanHologram3D({
  state,
  ambient,
  assemblyKey,
  className = '',
  colorOverride = 'auto',
  handTargetRef,
  activeThemeColorRef,
  leftEyeOpenRef,
  rightEyeOpenRef,
  faceActiveRef,
}: HumanHologram3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<JarvisCoreState>(state);
  const ambientRef = useRef<boolean>(ambient);
  const overrideRef = useRef(colorOverride);
  const handPropRef = useRef(handTargetRef);
  const themePropRef = useRef(activeThemeColorRef);
  const leftEyePropRef = useRef(leftEyeOpenRef);
  const rightEyePropRef = useRef(rightEyeOpenRef);
  const faceActivePropRef = useRef(faceActiveRef);

  const [statusLabelVisible, setStatusLabelVisible] = useState(false);
  const [statusCssHex, setStatusCssHex] = useState('#00e5ff');
  const [assembling, setAssembling] = useState(true);

  stateRef.current = state;
  ambientRef.current = ambient;
  overrideRef.current = colorOverride;
  handPropRef.current = handTargetRef;
  themePropRef.current = activeThemeColorRef;
  leftEyePropRef.current = leftEyeOpenRef;
  rightEyePropRef.current = rightEyeOpenRef;
  faceActivePropRef.current = faceActiveRef;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    setStatusLabelVisible(false);
    setAssembling(true);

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
    renderer.toneMappingExposure = 1.02;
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

    const camera = new THREE.PerspectiveCamera(40, initialW / initialH, 0.1, 60);
    camera.position.set(0, 0.08, 4.95);

    const MIN_ZOOM = 2.0;
    const MAX_ZOOM = 9.5;
    let targetZoom = 4.95;
    let currentZoom = 4.95;
    let isDragging = false;
    let dragYaw = 0;
    let dragPitch = 0;
    let targetDragYaw = 0;
    let targetDragPitch = 0;
    const activePointers = new Map<number, { x: number; y: number }>();
    let lastPinchDist = 0;
    let lastDoublePinchDist: number | null = null;

    const getTwoPointerDist = () => {
      const pts = Array.from(activePointers.values());
      return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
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
        lastPinchDist = getTwoPointerDist();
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
        targetDragYaw = clamp(targetDragYaw + dx * 0.0065, -0.85, 0.85);
        targetDragPitch = clamp(targetDragPitch + dy * 0.0045, -0.35, 0.35);
      } else if (activePointers.size >= 2) {
        const dist = getTwoPointerDist();
        if (lastPinchDist > 0) {
          targetZoom = clamp(targetZoom + (lastPinchDist - dist) * 0.015, MIN_ZOOM, MAX_ZOOM);
        }
        lastPinchDist = dist;
      }
    };

    const onPointerUpOrCancel = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      try {
        domEl.releasePointerCapture?.(e.pointerId);
      } catch {
        // Ignore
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
      targetZoom = clamp(targetZoom + e.deltaY * 0.0045, MIN_ZOOM, MAX_ZOOM);
    };

    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('pointermove', onPointerMove);
    domEl.addEventListener('pointerup', onPointerUpOrCancel);
    domEl.addEventListener('pointercancel', onPointerUpOrCancel);
    domEl.addEventListener('wheel', onWheel, { passive: false });

    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      try {
        composer = new EffectComposer(renderer);
        composer.addPass(new RenderPass(scene, camera));
        bloomPass = new UnrealBloomPass(
          new THREE.Vector2(initialW, initialH),
          0.46,
          0.34,
          0.30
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

    const softGlowTex = track(createSoftGlowTexture());

    // =========================================================================
    // EYE-FREE HUMAN BUST ASSEMBLY (`humanBustGroup`) ON PURE #000000
    // =========================================================================
    const humanBustGroup = new THREE.Group();
    humanBustGroup.position.set(0, -0.08, 0);
    scene.add(humanBustGroup);

    const torsoGroup = new THREE.Group();
    humanBustGroup.add(torsoGroup);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, HEAD_PIVOT_Y, 0);
    humanBustGroup.add(headGroup);

    // Paired torso/head materials so blink wave radiates seamlessly from center of face
    const torsoLineMat = track(
      createAssemblyLineMaterial(DEFAULT_CYAN, DEFAULT_AMBER, 0.56, FACE_WAVE_ORIGIN_TORSO)
    );
    const headLineMat = track(
      createAssemblyLineMaterial(DEFAULT_CYAN, DEFAULT_AMBER, 0.60, FACE_WAVE_ORIGIN_HEAD)
    );
    const torsoPointMat = track(
      createAssemblyParticleMaterial(DEFAULT_CYAN, DEFAULT_AMBER, 0.0115, 0.62, FACE_WAVE_ORIGIN_TORSO)
    );
    const headPointMat = track(
      createAssemblyParticleMaterial(DEFAULT_CYAN, DEFAULT_AMBER, 0.011, 0.66, FACE_WAVE_ORIGIN_HEAD)
    );
    const veinLineMat = track(
      createAssemblyLineMaterial(DEFAULT_AMBER, DEFAULT_AMBER, 0.88, FACE_WAVE_ORIGIN_TORSO)
    );
    const veinNodeMat = track(
      createAssemblyParticleMaterial(DEFAULT_AMBER, 0xffffff, 0.032, 0.92, FACE_WAVE_ORIGIN_TORSO)
    );

    const allLineMats = [torsoLineMat, headLineMat, veinLineMat];
    const allPointMats = [torsoPointMat, headPointMat, veinNodeMat];
    const allShaderMats = [...allLineMats, ...allPointMats];

    // Neck & Broad Shoulders (26 contour rings + 20,000 micro-particles)
    const torsoContoursGeo = track(
      buildContourRingsGeometry(26, 84, -1.62, -0.06, sampleTorsoSurface, -2.8, 1.4, false)
    );
    torsoGroup.add(new THREE.LineSegments(torsoContoursGeo, torsoLineMat));

    const torsoPointsGeo = track(
      buildSurfaceParticlesGeometry(
        TORSO_PARTICLE_COUNT,
        -1.64,
        -0.06,
        sampleTorsoSurface,
        -2.8,
        1.4,
        false,
        0
      )
    );
    torsoGroup.add(new THREE.Points(torsoPointsGeo, torsoPointMat));

    // Branching Neural Energy Veins down neck & sternum
    const veinGeos = buildNeuralVeinsGeometry();
    track(veinGeos.lines);
    track(veinGeos.nodes);
    torsoGroup.add(new THREE.LineSegments(veinGeos.lines, veinLineMat));
    torsoGroup.add(new THREE.Points(veinGeos.nodes, veinNodeMat));

    // Glowing Chest Node positioned on the sternum
    const chestPos = new THREE.Vector3();
    sampleTorsoSurface(-0.94, 0.0, chestPos);
    const chestNodeSpriteMat = track(
      new THREE.SpriteMaterial({
        map: softGlowTex,
        color: DEFAULT_AMBER,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const chestNodeSprite = new THREE.Sprite(chestNodeSpriteMat);
    chestNodeSprite.position.set(chestPos.x, chestPos.y, chestPos.z + 0.04);
    chestNodeSprite.scale.set(0.32, 0.32, 1);
    torsoGroup.add(chestNodeSprite);

    const chestCoreMat = track(
      new THREE.SpriteMaterial({
        map: softGlowTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const chestCoreSprite = new THREE.Sprite(chestCoreMat);
    chestCoreSprite.position.set(chestPos.x, chestPos.y, chestPos.z + 0.045);
    chestCoreSprite.scale.set(0.11, 0.11, 1);
    torsoGroup.add(chestCoreSprite);

    // Human Head & Face (32 contour rings + 19,000 surface particles + 3,600 rising crown mist)
    const headContoursGeo = track(
      buildContourRingsGeometry(32, 76, 0.04, 1.34, sampleHeadSurface, -2.8, 1.4, true)
    );
    headGroup.add(new THREE.LineSegments(headContoursGeo, headLineMat));

    const headPointsGeo = track(
      buildSurfaceParticlesGeometry(
        HEAD_PARTICLE_COUNT,
        0.04,
        1.34,
        sampleHeadSurface,
        -2.8,
        1.4,
        true,
        CROWN_MIST_COUNT
      )
    );
    headGroup.add(new THREE.Points(headPointsGeo, headPointMat));

    // Warm Glowing Inner Core inside center of the face (`innerFaceGlow`)
    const innerFaceGlowMat = track(
      new THREE.SpriteMaterial({
        map: softGlowTex,
        color: DEFAULT_AMBER,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const innerFaceGlow = new THREE.Sprite(innerFaceGlowMat);
    innerFaceGlow.position.set(0, 0.56, 0.18);
    innerFaceGlow.scale.set(0.84, 0.84, 1);
    headGroup.add(innerFaceGlow);

    const innerFaceHotMat = track(
      new THREE.SpriteMaterial({
        map: softGlowTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const innerFaceHot = new THREE.Sprite(innerFaceHotMat);
    innerFaceHot.position.set(0, 0.56, 0.24);
    innerFaceHot.scale.set(0.30, 0.30, 1);
    headGroup.add(innerFaceHot);

    // Pre-allocated color objects (zero GC in loop)
    const defaultPrimary = new THREE.Color(DEFAULT_CYAN);
    const defaultSecondary = new THREE.Color(DEFAULT_AMBER);
    const targetPrimary = new THREE.Color(DEFAULT_CYAN);
    const targetSecondary = new THREE.Color(DEFAULT_AMBER);
    const livePrimary = new THREE.Color(DEFAULT_CYAN);
    const liveSecondary = new THREE.Color(DEFAULT_AMBER);

    let smoothHeadYaw = 0;
    let smoothHeadPitch = 0;
    let statusShown = false;
    let assemblyDone = false;
    let lastCssReported = '#00e5ff';

    // Blink-triggered radial wave state
    let prevBlinkClosed = false;
    let waveAge = 99.0;
    let lastWaveAt = -10.0;

    let rafId = 0;
    let disposed = false;
    const startTime = performance.now();
    let lastTime = startTime;
    let elapsed = 0;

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
    domEl.addEventListener('webglcontextlost', handleContextLost);
    domEl.addEventListener('webglcontextrestored', handleContextRestored);

    const animate = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const totalSec = Math.max(0, (now - startTime) / 1000);
      const activeState = stateRef.current;
      const liveAudio = getUltronAudioLevel();
      const usingLiveAudio =
        activeState === 'speaking' && (isUltronAudioPlaying() || liveAudio > 0.02);

      // -----------------------------------------------------------------------
      // A. 4.0-SECOND PARTICLE ASSEMBLY (`cubic-bezier(0.22, 1, 0.36, 1)`)
      // -----------------------------------------------------------------------
      const bustRaw = clamp(totalSec / BUST_ASSEMBLE_SEC, 0, 1);
      const bustAssemble = cubicBezierEaseOut(bustRaw);

      if (!assemblyDone && totalSec >= BUST_ASSEMBLE_SEC) {
        assemblyDone = true;
        setAssembling(false);
      }
      if (!statusShown && totalSec >= 3.2) {
        statusShown = true;
        setStatusLabelVisible(true);
      }

      // -----------------------------------------------------------------------
      // B. BLINK-TRIGGERED RADIAL WAVE FROM CENTER OF THE FACE
      // -----------------------------------------------------------------------
      if (faceActivePropRef.current?.current && totalSec > 1.8) {
        const leftOpen = clamp(leftEyePropRef.current?.current ?? 1.0, 0.0, 1.0);
        const rightOpen = clamp(rightEyePropRef.current?.current ?? 1.0, 0.0, 1.0);
        const minOpen = Math.min(leftOpen, rightOpen);

        if (minOpen < 0.44 && !prevBlinkClosed && elapsed - lastWaveAt > 0.42) {
          prevBlinkClosed = true;
          waveAge = 0.0;
          lastWaveAt = elapsed;
        } else if (minOpen > 0.62) {
          prevBlinkClosed = false;
        }
      } else {
        prevBlinkClosed = false;
      }

      waveAge = Math.min(99.0, waveAge + dt);
      const wavePulseBoost =
        Math.exp(-Math.pow(waveAge / 0.38, 2)) * (waveAge < 1.5 ? 1.0 : 0.0);

      for (let i = 0; i < allShaderMats.length; i++) {
        const mat = allShaderMats[i];
        mat.uniforms.uAssemble.value = bustAssemble;
        mat.uniforms.uTime.value = elapsed;
        mat.uniforms.uWaveAge.value = waveAge;
      }

      // -----------------------------------------------------------------------
      // C. DYNAMIC THEME PALETTE LERP (default cyan #00e5ff + amber #ff9500)
      // -----------------------------------------------------------------------
      const liveTheme = themePropRef.current?.current;
      const isOverride = overrideRef.current !== 'auto';
      const isReactiveState =
        activeState === 'speaking' || activeState === 'thinking' || activeState === 'listening';

      if (liveTheme && (isOverride || isReactiveState)) {
        targetPrimary.copy(liveTheme.primary);
        targetSecondary.copy(liveTheme.secondary);
      } else {
        targetPrimary.copy(defaultPrimary);
        targetSecondary.copy(defaultSecondary);
      }

      const colorLerp = Math.min(1, dt * 4.5);
      livePrimary.lerp(targetPrimary, colorLerp);
      liveSecondary.lerp(targetSecondary, colorLerp);

      torsoLineMat.uniforms.uPrimaryColor.value.copy(livePrimary);
      torsoLineMat.uniforms.uSecondaryColor.value.copy(liveSecondary);
      headLineMat.uniforms.uPrimaryColor.value.copy(livePrimary);
      headLineMat.uniforms.uSecondaryColor.value.copy(liveSecondary);
      torsoPointMat.uniforms.uPrimaryColor.value.copy(livePrimary);
      torsoPointMat.uniforms.uSecondaryColor.value.copy(liveSecondary);
      headPointMat.uniforms.uPrimaryColor.value.copy(livePrimary);
      headPointMat.uniforms.uSecondaryColor.value.copy(liveSecondary);
      veinLineMat.uniforms.uPrimaryColor.value.copy(liveSecondary);
      veinLineMat.uniforms.uSecondaryColor.value.copy(liveSecondary);
      veinNodeMat.uniforms.uPrimaryColor.value.copy(liveSecondary);

      innerFaceGlowMat.color.copy(liveSecondary);
      chestNodeSpriteMat.color.copy(liveSecondary);

      const cssNow = isOverride || isReactiveState ? liveTheme?.cssHex ?? '#00e5ff' : '#00e5ff';
      if (cssNow !== lastCssReported) {
        lastCssReported = cssNow;
        setStatusCssHex(cssNow);
      }

      // Face glow & chest node pulse (reacts to speech, thinking, and blink waves)
      const speechSurge =
        activeState === 'speaking'
          ? usingLiveAudio
            ? liveAudio * 0.42
            : 0.14 * Math.sin(elapsed * 11.0) + 0.08 * Math.sin(elapsed * 18.0)
          : activeState === 'thinking'
            ? 0.10 * Math.sin(elapsed * 6.5)
            : 0.04 * Math.sin(elapsed * 2.0);

      const glowReveal = smoothstep(0.45, 1.0, bustRaw);
      innerFaceGlowMat.opacity =
        glowReveal * clamp(0.44 + speechSurge + wavePulseBoost * 0.34, 0.25, 0.92);
      innerFaceHotMat.opacity =
        glowReveal * clamp(0.28 + speechSurge * 0.7 + wavePulseBoost * 0.42, 0.15, 0.85);
      innerFaceGlow.scale.setScalar(0.84 + speechSurge * 0.26 + wavePulseBoost * 0.35);

      const chestPulse = 0.30 + 0.05 * Math.sin(elapsed * 2.6) + speechSurge * 0.2;
      chestNodeSpriteMat.opacity = glowReveal * clamp(0.62 + speechSurge * 0.5, 0.35, 0.98);
      chestNodeSprite.scale.setScalar(chestPulse);
      chestCoreMat.opacity = glowReveal * clamp(0.75 + speechSurge * 0.4, 0.4, 1.0);

      // -----------------------------------------------------------------------
      // D. REAL-TIME 1-HAND FACE-TURNING + 2-HAND DOUBLE-PINCH ZOOM
      // -----------------------------------------------------------------------
      const hand = handPropRef.current?.current;
      const handDriving = Boolean(hand && hand.active && !isDragging && !ambientRef.current);

      let desiredYaw = Math.sin(elapsed * 0.42) * 0.06;
      let desiredPitch = Math.sin(elapsed * 0.58) * 0.025;

      if (handDriving && hand) {
        if (hand.handCount === 1) {
          desiredYaw = clamp(hand.handX * 0.68, -0.72, 0.72);
          desiredPitch = clamp(hand.handY * 0.42, -0.42, 0.42);
          lastDoublePinchDist = null;
        } else if (hand.handCount === 2 && hand.isDoublePinchZoom) {
          if (lastDoublePinchDist !== null) {
            const distDelta = hand.doublePinchDistance - lastDoublePinchDist;
            targetZoom = clamp(targetZoom - distDelta * 20.0, MIN_ZOOM, MAX_ZOOM);
          }
          lastDoublePinchDist = hand.doublePinchDistance;
          desiredYaw = 0;
          desiredPitch = 0;
        } else {
          lastDoublePinchDist = null;
        }
      } else {
        lastDoublePinchDist = null;
      }

      const headLerp = Math.min(1, dt * 6.5);
      smoothHeadYaw += (desiredYaw - smoothHeadYaw) * headLerp;
      smoothHeadPitch += (desiredPitch - smoothHeadPitch) * headLerp;

      headGroup.rotation.y = smoothHeadYaw;
      headGroup.rotation.x = smoothHeadPitch;

      dragYaw += (targetDragYaw - dragYaw) * Math.min(1, dt * 7.0);
      dragPitch += (targetDragPitch - dragPitch) * Math.min(1, dt * 7.0);
      humanBustGroup.rotation.y = dragYaw + smoothHeadYaw * 0.16;
      humanBustGroup.rotation.x = dragPitch;
      humanBustGroup.position.y = -0.08 + Math.sin(elapsed * 1.1) * 0.02;

      if (bloomPass) {
        const targetBloom =
          (activeState === 'speaking' ? 0.54 : activeState === 'thinking' ? 0.50 : 0.44) +
          wavePulseBoost * 0.16;
        bloomPass.strength += (targetBloom - bloomPass.strength) * Math.min(1, dt * 4.5);
      }

      currentZoom += (targetZoom - currentZoom) * Math.min(1, dt * 8.5);
      camera.position.z = currentZoom;

      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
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
      const pr = Math.min(window.devicePixelRatio || 1, 2);
      torsoPointMat.uniforms.uPixelRatio.value = pr;
      headPointMat.uniforms.uPixelRatio.value = pr;
      veinNodeMat.uniforms.uPixelRatio.value = pr;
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
      domEl.removeEventListener('webglcontextlost', handleContextLost);
      domEl.removeEventListener('webglcontextrestored', handleContextRestored);
      bloomPass?.dispose();
      composer?.dispose();
      for (const item of disposables) {
        item.dispose();
      }
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, [assemblyKey]);

  return (
    <div
      className={`absolute inset-0 bg-black overflow-hidden z-0 transition-opacity duration-700 ease-in-out ${
        ambient ? 'pointer-events-none' : 'pointer-events-auto'
      } ${className}`}
      style={{ opacity: ambient ? 0.14 : 1 }}
      aria-label={
        ambient
          ? undefined
          : 'Interactive 3D eye-free topographic wireframe human hologram with 42,600 micro-particles and blink-triggered radial wave'
      }
      aria-hidden={ambient}
    >
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Subtle Assembly Caption (0.0s -> 4.0s) */}
      {!ambient && assembling && (
        <div className="pointer-events-none select-none absolute bottom-12 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
          <span
            className="text-[10px] font-mono font-semibold tracking-[0.26em] uppercase animate-pulse"
            style={{ color: statusCssHex, textShadow: `0 0 12px ${statusCssHex}` }}
          >
            ASSEMBLING HUMAN TOPOGRAPHY...
          </span>
        </div>
      )}

      {/* Subtle `STATUS // ONLINE` Label beside the 3D Human Head */}
      {!ambient && statusLabelVisible && (
        <div
          className="pointer-events-none select-none hidden sm:flex items-center gap-2 absolute top-[34%] left-[calc(50%+128px)] md:left-[calc(50%+168px)] transition-opacity duration-700"
          aria-hidden="true"
        >
          <span
            className="w-8 h-px"
            style={{
              background: `linear-gradient(90deg, ${statusCssHex}, transparent)`,
              boxShadow: `0 0 8px ${statusCssHex}`,
            }}
          />
          <div className="flex flex-col leading-tight font-mono">
            <span
              className="text-[10px] font-semibold tracking-[0.22em] uppercase"
              style={{ color: statusCssHex, textShadow: `0 0 10px ${statusCssHex}` }}
            >
              STATUS // ONLINE
            </span>
            <span className="text-[8px] tracking-[0.18em] uppercase text-white/45 mt-0.5">
              NEURAL TOPOGRAPHY
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
