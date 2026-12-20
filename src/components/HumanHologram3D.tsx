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

// Exact 6.0s two-stage assembly timings
const BUST_ASSEMBLE_SEC = 4.0;
const MOUNTAIN_START_SEC = 4.0;
const MOUNTAIN_DURATION_SEC = 2.0;

// Head pivot height in bustGroup local coordinates (base of skull / upper neck)
const HEAD_PIVOT_Y = -0.06;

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

  // Base egg/cranial horizontal width (rx) and front-to-back depth (rz)
  let rx = 0.0;
  let rz = 0.0;
  let zShift = 0.0;

  if (hy < 0.08) {
    // Chin base / submental transition
    const u = smoothstep(0.0, 0.08, hy);
    rx = 0.12 + 0.14 * u;
    rz = 0.15 + 0.18 * u;
    zShift = 0.08 * u;
  } else if (hy < 0.42) {
    // Mandible / jawline tapering up toward cheekbones
    const u = (hy - 0.08) / 0.34;
    const e = Math.pow(u, 0.72);
    rx = 0.26 + 0.21 * e;
    rz = 0.33 + 0.22 * e;
    zShift = 0.08 - 0.02 * u;
  } else if (hy < 0.88) {
    // Face mid-section (cheeks, nose, eye sockets, temples, brow)
    const u = (hy - 0.42) / 0.46;
    rx = 0.47 + 0.055 * Math.sin(u * Math.PI * 0.92);
    rz = 0.55 + 0.06 * Math.sin(u * Math.PI * 0.88);
    zShift = 0.06 - 0.03 * u;
  } else {
    // Smooth cranial dome rounding cleanly to the crown
    const u = clamp((hy - 0.88) / 0.50, 0, 1);
    const dome = Math.sqrt(Math.max(0.002, 1 - u * u));
    rx = 0.51 * dome;
    rz = 0.59 * dome;
    zShift = 0.03 * (1 - u) - 0.04 * u;
  }

  // Front face sculpting (+Z hemisphere)
  const frontMask = smoothstep(-0.35, 0.65, cosT);

  // Subtle tapered V-shape chin projection
  const chinMask =
    smoothstep(0.02, 0.16, hy) * (1 - smoothstep(0.16, 0.34, hy)) * Math.exp(-Math.pow(absT / 0.55, 2));
  rz += chinMask * 0.095;

  // Jaw angle definition (gonion)
  const jawAngleMask =
    smoothstep(0.18, 0.30, hy) *
    (1 - smoothstep(0.32, 0.48, hy)) *
    Math.exp(-Math.pow((absT - 1.15) / 0.40, 2));
  rx += jawAngleMask * 0.035;

  // Cheekbone (zygomatic) highlight
  const cheekMask =
    Math.exp(-Math.pow((hy - 0.54) / 0.11, 2)) * Math.exp(-Math.pow((absT - 0.58) / 0.28, 2));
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
  const noseTip = Math.exp(-Math.pow((hy - 0.47) / 0.068, 2)) * Math.exp(-Math.pow(absT / 0.15, 2));
  const noseBump = noseBridge * 0.088 + noseTip * 0.105;

  // Eye socket recesses carved inward so sculpted blinking eyes glow clearly inside
  const eyeSocketY = Math.exp(-Math.pow((hy - 0.67) / 0.075, 2));
  const eyeSocketX =
    Math.exp(-Math.pow((absT - 0.36) / 0.16, 2)) * frontMask;
  const socketIndent = eyeSocketY * eyeSocketX * 0.095;

  // Brow ridge overhang
  const browMask =
    Math.exp(-Math.pow((hy - 0.78) / 0.052, 2)) * Math.exp(-Math.pow(absT / 0.68, 2));

  // Subtle ear contours on the sides
  const earMask =
    Math.exp(-Math.pow((hy - 0.56) / 0.14, 2)) * Math.exp(-Math.pow((absT - 1.56) / 0.15, 2));
  rx += earMask * 0.055;

  // Back of skull (occipital fullness)
  const occiput =
    smoothstep(0.40, 0.72, hy) * (1 - smoothstep(0.88, 1.18, hy)) * smoothstep(-0.2, -0.85, cosT);

  // Combine front/back radial offsets
  const frontDelta = frontMask * (noseBump + browMask * 0.042 - socketIndent);
  const backDelta = occiput * 0.065;

  const finalRx = Math.max(0.01, rx);
  const finalRz = Math.max(0.01, rz);

  let x = sinT * finalRx;
  let z = cosT * finalRz + zShift + frontDelta * cosT - backDelta * Math.abs(cosT);

  // Gentle narrowing near the chin tip front profile
  if (hy < 0.24 && cosT > 0.2) {
    x *= 0.88 + 0.12 * smoothstep(0.0, 0.24, hy);
  }

  // Slightly flatten vertical curve right under chin so head connects neatly over neck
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
    // Neck column tapering smoothly up toward skull base
    const u = clamp((y + 0.42) / 0.40, 0, 1);
    rx = 0.285 - 0.032 * Math.sin(u * Math.PI * 0.65) + 0.012 * u;
    rz = 0.295 - 0.025 * Math.sin(u * Math.PI * 0.65);
    zShift = -0.03 + 0.03 * u;

    // Sternocleidomastoid tendons running diagonally down front-sides of neck
    const scmAngle = 0.42 + (1 - u) * 0.26;
    const scm = Math.exp(-Math.pow((absT - scmAngle) / 0.14, 2));
    rz += scm * 0.022 * Math.max(0, cosT);
  } else if (y > -0.78) {
    // Trapezius slope flaring dramatically into broad shoulders
    const u = clamp((-0.42 - y) / 0.36, 0, 1);
    const flare = smoothstep(0.0, 1.0, u);
    rx = 0.285 + 1.24 * Math.pow(flare, 0.78);
    rz = 0.295 + 0.29 * Math.pow(flare, 0.85);
    zShift = -0.03 - 0.04 * flare;

    // Slight clavicle prominence along upper chest front
    const clavMask =
      Math.exp(-Math.pow((y + 0.64) / 0.055, 2)) *
      smoothstep(0.18, 0.85, absT) *
      (1 - smoothstep(0.95, 1.38, absT)) *
      smoothstep(0.0, 0.65, cosT);
    rz += clavMask * 0.052;
  } else {
    // Broad deltoids tapering gently downward into upper torso/chest base
    const u = clamp((-0.78 - y) / 0.90, 0, 1);
    const shoulderCap = Math.sin(clamp(u * 1.45, 0, 1) * Math.PI * 0.5);
    rx = 1.525 - 0.28 * Math.pow(u, 0.92) + 0.06 * Math.sin(shoulderCap * Math.PI);
    rz = 0.585 - 0.07 * u;
    zShift = -0.07;

    // Subtle pectoral fullness (+Z) and spine groove (-Z)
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

  // Soft shoulder roundness droop along outer edges
  const shoulderSlopeY =
    y < -0.58 && y > -1.05 ? -Math.pow(Math.abs(sinT), 2.4) * 0.11 * smoothstep(-0.55, -0.82, y) : 0;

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
      // Leave tasteful topographic breaks on the crown/back for organic holographic feel
      if (isHead && v > 0.86 && (seg % 7 === 0)) continue;
      if (!isHead && v < 0.08 && (seg % 9 === 0)) continue;

      const t0 = (seg / segmentsPerRing) * Math.PI * 2;
      const t1 = ((seg + 1) / segmentsPerRing) * Math.PI * 2;
      sampler(y, t0, p0);
      sampler(y, t1, p1);

      const cosMid = Math.cos((t0 + t1) * 0.5);
      const frontGlow = smoothstep(-0.3, 0.88, cosMid);

      // Highlight central face & upper sternum contours gently with secondary/amber tone
      const isAmberEdge = isHead
        ? v > 0.22 && v < 0.66 && cosMid > 0.58 && ((seg + s) % 5 === 0)
        : v > 0.28 && v < 0.72 && cosMid > 0.72 && ((seg + s) % 4 === 0);

      const kind = isAmberEdge ? 1.0 : 0.0;
      const lum = isHead
        ? 0.24 + frontGlow * 0.62 + (v > 0.78 ? 0.1 : 0)
        : 0.20 + frontGlow * 0.50;

      const pushVert = (p: THREE.Vector3) => {
        positions.push(p.x, p.y, p.z);
        // Flatten start particles cleanly at base (y = -2.8, z = 1.4 in world-relative local offset)
        startPositions.push(
          p.x * 0.92 + (Math.sin(p.y * 12 + seg) * 0.22),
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
 * Generates surface micro-particles (`THREE.Points`) wrapping tightly around the human
 * head, neck, and broad shoulders, with rising particle mist above the crown of the head.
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

    // Subtle organic surface jitter
    const jitter = isHead ? 0.012 : 0.020;
    const jx = (Math.random() - 0.5) * jitter;
    const jy = (Math.random() - 0.5) * jitter;
    const jz = (Math.random() - 0.5) * jitter;

    positions[i3] = p.x + jx;
    positions[i3 + 1] = p.y + jy;
    positions[i3 + 2] = p.z + jz;

    // Flat bottom base stream origin (world y = -2.8, z = 1.4)
    startPositions[i3] = p.x * 1.12 + (Math.random() - 0.5) * 0.9;
    startPositions[i3 + 1] = startYBase - pWorldYOffset + (Math.random() - 0.5) * 0.08;
    startPositions[i3 + 2] = startZBase + (Math.random() - 0.5) * 0.65;

    delays[i] = (isHead ? 0.12 + v * 0.30 : v * 0.20) + Math.random() * 0.06;

    const frontGlow = smoothstep(-0.35, 0.92, Math.cos(theta));
    const isWarmHighlight = isHead
      ? v > 0.25 && v < 0.68 && Math.cos(theta) > 0.52 && Math.random() < 0.22
      : v > 0.16 && v < 0.72 && Math.cos(theta) > 0.65 && Math.random() < 0.16;

    kinds[i] = isWarmHighlight ? 1.0 : 0.0;
    intensities[i] = 0.30 + frontGlow * 0.62 + Math.random() * 0.28;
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
    const my = 1.16 + h * 0.78;
    const mz = Math.cos(theta) * r * 0.85;

    positions[i3] = mx;
    positions[i3 + 1] = my;
    positions[i3 + 2] = mz;

    startPositions[i3] = mx * 1.4 + (Math.random() - 0.5) * 0.6;
    startPositions[i3 + 1] = startYBase - pWorldYOffset;
    startPositions[i3 + 2] = startZBase + (Math.random() - 0.5) * 0.5;

    delays[idx] = 0.32 + h * 0.16;
    kinds[idx] = 2.0; // rising crown mist
    intensities[idx] = (1 - h * 0.68) * (0.38 + Math.random() * 0.52);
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

  // Branch paths defined as (y, theta) sequences along the anterior neck & sternum
  const branches: Array<Array<[number, number]>> = [
    // Central trunk down neck to sternum chest node
    [[-0.08, 0.0], [-0.22, 0.02], [-0.36, -0.02], [-0.52, 0.01], [-0.70, 0.0], [-0.94, 0.0]],
    // Left cervical -> clavicle -> deltoid branch
    [[-0.22, 0.02], [-0.34, -0.22], [-0.50, -0.38], [-0.66, -0.58], [-0.76, -0.82]],
    // Right cervical -> clavicle -> deltoid branch
    [[-0.22, 0.02], [-0.34, 0.22], [-0.50, 0.38], [-0.66, 0.58], [-0.76, 0.82]],
    // Left sternum sub-branch converging into chest node
    [[-0.52, -0.18], [-0.68, -0.26], [-0.82, -0.16], [-0.94, 0.0]],
    // Right sternum sub-branch converging into chest node
    [[-0.52, 0.18], [-0.68, 0.26], [-0.82, 0.16], [-0.94, 0.0]],
    // Lower chest fan veins radiating outward from chest node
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

      const d0 = 0.18 + (b * 0.02) + (i * 0.025);
      lineVerts.push(p0x, p0y, p0z, p1x, p1y, p1z);
      lineStarts.push(p0x, -2.8, 1.4, p1x, -2.8, 1.4);
      lineDelays.push(d0, d0 + 0.02);
      lineKinds.push(1.0, 1.0);
      lineInts.push(0.95, 0.90);

      nodeVerts.push(p1x, p1y, p1z + 0.006);
      nodeStarts.push(p1x, -2.8, 1.4);
      nodeDelays.push(d0 + 0.02);
      nodeKinds.push(1.0);
      nodeInts.push(1.0);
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
 * Evaluates dramatic layered topographic mountain height behind the human bust.
 */
function sampleMountainHeight(x: number, zNorm: number): number {
  const edgeTaper = 1 - Math.pow(clamp(Math.abs(x) / 8.2, 0, 1), 2.1);
  // Twin flanking mountain ranges framing the human bust cleanly
  const leftPeak = Math.exp(-Math.pow((x + 3.4) / 2.2, 2)) * 2.35;
  const rightPeak = Math.exp(-Math.pow((x - 3.6) / 2.4, 2)) * 2.55;
  const farLeft = Math.exp(-Math.pow((x + 6.1) / 1.8, 2)) * 1.45;
  const farRight = Math.exp(-Math.pow((x - 6.4) / 1.9, 2)) * 1.55;
  const centerValley = Math.exp(-Math.pow(x / 1.9, 2)) * 0.65;

  const ridgeWave =
    Math.sin(x * 1.3 + zNorm * 3.1) * 0.28 +
    Math.cos(x * 2.7 - zNorm * 2.2) * 0.14 +
    Math.sin(x * 5.2 + zNorm * 4.5) * 0.06;

  const depthRise = 0.25 + zNorm * 0.85;
  return -1.78 + ((leftPeak + rightPeak + farLeft + farRight + centerValley) * depthRise + ridgeWave) * edgeTaper;
}

/**
 * Builds the wide 3D particle mountain backdrop with glowing topographic contour waves
 * and golden-amber energy veins running along the slopes.
 */
function buildMountainBackdropGeometry(): {
  particles: THREE.BufferGeometry;
  contours: THREE.BufferGeometry;
  veins: THREE.BufferGeometry;
} {
  const pointCount = 6200;
  const pPos = new Float32Array(pointCount * 3);
  const pStart = new Float32Array(pointCount * 3);
  const pDelay = new Float32Array(pointCount);
  const pKind = new Float32Array(pointCount);
  const pInt = new Float32Array(pointCount);
  const pSeed = new Float32Array(pointCount);

  for (let i = 0; i < pointCount; i++) {
    const i3 = i * 3;
    const x = (Math.random() - 0.5) * 16.0;
    const zNorm = Math.pow(Math.random(), 0.85);
    const z = -1.85 - zNorm * 3.0;
    const y = sampleMountainHeight(x, zNorm) + (Math.random() - 0.5) * 0.04;

    pPos[i3] = x;
    pPos[i3 + 1] = y;
    pPos[i3 + 2] = z;

    // Stream upward from behind the shoulders over 4.0s -> 6.0s
    pStart[i3] = x * 0.55 + (Math.random() - 0.5) * 0.8;
    pStart[i3 + 1] = -2.65 + (Math.random() - 0.5) * 0.25;
    pStart[i3 + 2] = -2.65 + (Math.random() - 0.5) * 0.5;

    pDelay[i] = zNorm * 0.28 + Math.random() * 0.14;
    const isRidgeVein = Math.abs(Math.sin(x * 1.1 + zNorm * 2.2)) > 0.91;
    pKind[i] = isRidgeVein ? 1.0 : 0.0;
    pInt[i] = 0.24 + (1 - zNorm * 0.35) * 0.48 + (isRidgeVein ? 0.25 : 0);
    pSeed[i] = Math.random() * Math.PI * 2;
  }

  const particles = new THREE.BufferGeometry();
  particles.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  particles.setAttribute('aStartPos', new THREE.BufferAttribute(pStart, 3));
  particles.setAttribute('aDelay', new THREE.BufferAttribute(pDelay, 1));
  particles.setAttribute('aKind', new THREE.BufferAttribute(pKind, 1));
  particles.setAttribute('aIntensity', new THREE.BufferAttribute(pInt, 1));
  particles.setAttribute('aSeed', new THREE.BufferAttribute(pSeed, 1));

  // Topographic horizontal wave contours
  const cVerts: number[] = [];
  const cStarts: number[] = [];
  const cDelays: number[] = [];
  const cKinds: number[] = [];
  const cInts: number[] = [];
  const rows = 20;
  const cols = 88;
  for (let r = 0; r < rows; r++) {
    const zNorm = r / (rows - 1);
    const z = -1.85 - zNorm * 3.0;
    for (let c = 0; c < cols - 1; c++) {
      const x0 = -7.8 + (c / (cols - 1)) * 15.6;
      const x1 = -7.8 + ((c + 1) / (cols - 1)) * 15.6;
      const y0 = sampleMountainHeight(x0, zNorm);
      const y1 = sampleMountainHeight(x1, zNorm);
      const d = zNorm * 0.30;
      const lum = 0.22 + (1 - zNorm * 0.42) * 0.44;
      cVerts.push(x0, y0, z, x1, y1, z);
      cStarts.push(x0 * 0.5, -2.65, -2.7, x1 * 0.5, -2.65, -2.7);
      cDelays.push(d, d);
      cKinds.push(0.0, 0.0);
      cInts.push(lum, lum);
    }
  }

  const contours = new THREE.BufferGeometry();
  contours.setAttribute('position', new THREE.Float32BufferAttribute(cVerts, 3));
  contours.setAttribute('aStartPos', new THREE.Float32BufferAttribute(cStarts, 3));
  contours.setAttribute('aDelay', new THREE.Float32BufferAttribute(cDelays, 1));
  contours.setAttribute('aKind', new THREE.Float32BufferAttribute(cKinds, 1));
  contours.setAttribute('aIntensity', new THREE.Float32BufferAttribute(cInts, 1));

  // Golden-amber slope energy veins descending down the peaks
  const vVerts: number[] = [];
  const vStarts: number[] = [];
  const vDelays: number[] = [];
  const vKinds: number[] = [];
  const vInts: number[] = [];
  const ridgeAnchors = [-6.0, -4.2, -3.4, -2.4, 2.5, 3.6, 4.7, 6.2];
  for (const ax of ridgeAnchors) {
    const steps = 16;
    for (let s = 0; s < steps; s++) {
      const z0 = s / steps;
      const z1 = (s + 1) / steps;
      const x0 = ax + Math.sin(z0 * 5.5 + ax) * 0.42;
      const x1 = ax + Math.sin(z1 * 5.5 + ax) * 0.42;
      const y0 = sampleMountainHeight(x0, z0) + 0.025;
      const y1 = sampleMountainHeight(x1, z1) + 0.025;
      const pZ0 = -1.85 - z0 * 3.0;
      const pZ1 = -1.85 - z1 * 3.0;
      vVerts.push(x0, y0, pZ0, x1, y1, pZ1);
      vStarts.push(x0 * 0.5, -2.65, -2.7, x1 * 0.5, -2.65, -2.7);
      vDelays.push(z0 * 0.25 + 0.08, z1 * 0.25 + 0.08);
      vKinds.push(1.0, 1.0);
      vInts.push(0.82 - z0 * 0.3, 0.82 - z1 * 0.3);
    }
  }

  const veins = new THREE.BufferGeometry();
  veins.setAttribute('position', new THREE.Float32BufferAttribute(vVerts, 3));
  veins.setAttribute('aStartPos', new THREE.Float32BufferAttribute(vStarts, 3));
  veins.setAttribute('aDelay', new THREE.Float32BufferAttribute(vDelays, 1));
  veins.setAttribute('aKind', new THREE.Float32BufferAttribute(vKinds, 1));
  veins.setAttribute('aIntensity', new THREE.Float32BufferAttribute(vInts, 1));

  return { particles, contours, veins };
}

/**
 * Custom GPU vertex+fragment shader for assembling topographic contour lines cleanly.
 */
function createAssemblyLineMaterial(
  primaryHex: number,
  secondaryHex: number,
  opacity: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPrimaryColor: { value: new THREE.Color(primaryHex) },
      uSecondaryColor: { value: new THREE.Color(secondaryHex) },
      uAssemble: { value: 0.0 },
      uOpacity: { value: opacity },
      uTime: { value: 0.0 },
    },
    vertexShader: `
      attribute vec3 aStartPos;
      attribute float aDelay;
      attribute float aKind;
      attribute float aIntensity;
      uniform float uAssemble;
      uniform float uTime;
      varying float vKind;
      varying float vAlpha;
      void main() {
        float localT = clamp((uAssemble - aDelay) / max(0.25, 1.0 - aDelay), 0.0, 1.0);
        // Smooth cubic ease-out inside shader paired with outer cubic-bezier(0.22,1,0.36,1)
        float eased = 1.0 - pow(1.0 - localT, 3.0);
        vec3 pos = mix(aStartPos, position, eased);
        // Subtle forward arc as particles sweep up from base
        pos.z += sin(eased * 3.14159265) * 0.28 * (1.0 - eased);
        // Delicate holographic shimmer pulse along the contour rings
        float wave = 0.88 + 0.12 * sin(uTime * 2.2 + position.y * 5.0);
        vKind = aKind;
        vAlpha = aIntensity * smoothstep(0.0, 0.25, localT) * wave;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uPrimaryColor;
      uniform vec3 uSecondaryColor;
      uniform float uOpacity;
      varying float vKind;
      varying float vAlpha;
      void main() {
        vec3 col = mix(uPrimaryColor, uSecondaryColor, vKind);
        float a = vAlpha * uOpacity;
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
 * Custom GPU vertex+fragment shader for the 11,500+ glowing micro-particles + crown mist.
 */
function createAssemblyParticleMaterial(
  primaryHex: number,
  secondaryHex: number,
  pointSize: number,
  opacity: number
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
      varying float vKind;
      varying float vAlpha;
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
          pos.y += drift * 0.52;
          pos.x += sin(uTime * 1.2 + aSeed) * 0.08 * drift;
          mistFade = sin(drift * 3.14159265);
        } else {
          // Subtle living breath micro-float
          pos.y += sin(uTime * 1.6 + aSeed) * 0.004 * eased;
        }

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        float dist = max(1.2, -mvPosition.z);
        gl_PointSize = uPointSize * uPixelRatio * (340.0 / dist) * (aKind > 0.5 && aKind < 1.5 ? 1.28 : 1.0);
        gl_PointSize = clamp(gl_PointSize, 1.2, 16.0);

        vKind = aKind;
        vAlpha = aIntensity * smoothstep(0.0, 0.2, localT) * mistFade;
      }
    `,
    fragmentShader: `
      uniform vec3 uPrimaryColor;
      uniform vec3 uSecondaryColor;
      uniform float uOpacity;
      varying float vKind;
      varying float vAlpha;
      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if (d > 0.5) discard;
        float core = smoothstep(0.5, 0.04, d);
        float hot = pow(core, 2.2);
        vec3 baseCol = vKind > 1.5 ? uPrimaryColor : mix(uPrimaryColor, uSecondaryColor, vKind);
        vec3 finalCol = mix(baseCol, vec3(1.0), hot * 0.45);
        float a = core * vAlpha * uOpacity;
        if (a < 0.008) discard;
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
 * Custom shader material for sleek, sculpted anatomical holographic eyes sitting inside
 * the 3D human's eye sockets — white-hot pupil core with smooth glowing iris halo.
 */
function createSculptedEyeMaterial(hexColor: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(hexColor) },
      uOpacity: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        // Normalized almond eye silhouette coordinates [-1, 1]
        vec2 p = (vUv - 0.5) * 2.0;
        // Pinch top & bottom edges smoothly at left/right corners for natural human eye contour
        float arch = max(0.08, 1.0 - p.x * p.x * 1.05);
        float ey = p.y / arch;
        float r = length(vec2(p.x * 0.92, ey));
        if (r > 1.0) discard;

        // Bright white-hot iris core + soft neon outer rim glow
        float core = exp(-dot(p * vec2(1.9, 2.3), p * vec2(1.9, 2.3)));
        float irisRing = smoothstep(0.62, 0.34, length(vec2(p.x * 2.1, p.y * 1.8))) * 0.95;
        float almondFill = smoothstep(1.0, 0.22, r);
        vec3 col = mix(uColor, vec3(1.0), clamp(core * 1.05 + irisRing * 0.45, 0.0, 1.0));
        float alpha = (almondFill * 0.85 + core * 0.45) * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * Interactive 3D Topographic Wireframe Human Bust & Mountain Backdrop:
 *  - ~58 stacked horizontal topographic contour rings + 11,500+ surface micro-particles
 *    dissolving into rising crown mist above the head
 *  - Sculpted blinking holographic eyes synced live to FaceLandmarker eye-blink refs
 *  - Warm glowing inner face core + branching neck/sternum neural veins + chest node
 *  - Undulating 3D particle mountain backdrop with golden-amber energy slope veins
 *  - Exact 6.0s two-stage assembly: 0–4.0s Human Bust streams forward/upward; 4.0–6.0s Mountains emerge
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
  const [assemblyPhase, setAssemblyPhase] = useState<'bust' | 'mountains' | 'online'>('bust');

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
    setAssemblyPhase('bust');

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

    const camera = new THREE.PerspectiveCamera(40, initialW / initialH, 0.1, 60);
    camera.position.set(0, 0.08, 4.95);

    // Interactive zoom & drag orbit state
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

    // Controlled UnrealBloomPass for radiant holographic glow without washing out contours
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      try {
        composer = new EffectComposer(renderer);
        composer.addPass(new RenderPass(scene, camera));
        bloomPass = new UnrealBloomPass(
          new THREE.Vector2(initialW, initialH),
          0.48,
          0.34,
          0.28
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
    // 1. HUMAN BUST ASSEMBLY (`humanBustGroup`)
    // =========================================================================
    const humanBustGroup = new THREE.Group();
    humanBustGroup.position.set(0, -0.08, 0);
    scene.add(humanBustGroup);

    const torsoGroup = new THREE.Group();
    humanBustGroup.add(torsoGroup);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, HEAD_PIVOT_Y, 0);
    humanBustGroup.add(headGroup);

    // Shared assembly materials
    const bustLineMat = track(createAssemblyLineMaterial(DEFAULT_CYAN, DEFAULT_AMBER, 0.72));
    const bustPointMat = track(createAssemblyParticleMaterial(DEFAULT_CYAN, DEFAULT_AMBER, 0.016, 0.92));
    const veinLineMat = track(createAssemblyLineMaterial(DEFAULT_AMBER, DEFAULT_AMBER, 0.90));
    const veinNodeMat = track(createAssemblyParticleMaterial(DEFAULT_AMBER, 0xffffff, 0.036, 0.95));

    // Neck & Broad Shoulders (26 horizontal contour rings + 5,400 surface particles)
    const torsoContoursGeo = track(
      buildContourRingsGeometry(26, 84, -1.62, -0.06, sampleTorsoSurface, -2.8, 1.4, false)
    );
    torsoGroup.add(new THREE.LineSegments(torsoContoursGeo, bustLineMat));

    const torsoPointsGeo = track(
      buildSurfaceParticlesGeometry(5400, -1.64, -0.06, sampleTorsoSurface, -2.8, 1.4, false, 0)
    );
    torsoGroup.add(new THREE.Points(torsoPointsGeo, bustPointMat));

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

    // Human Head & Face (32 horizontal contour rings + 5,200 surface particles + 1,200 rising crown mist)
    const headContoursGeo = track(
      buildContourRingsGeometry(32, 76, 0.04, 1.34, sampleHeadSurface, -2.8, 1.4, true)
    );
    headGroup.add(new THREE.LineSegments(headContoursGeo, bustLineMat));

    const headPointsGeo = track(
      buildSurfaceParticlesGeometry(5200, 0.04, 1.34, sampleHeadSurface, -2.8, 1.4, true, 1200)
    );
    headGroup.add(new THREE.Points(headPointsGeo, bustPointMat));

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
    innerFaceGlow.position.set(0, 0.54, 0.16);
    innerFaceGlow.scale.set(0.86, 0.86, 1);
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
    innerFaceHot.position.set(0, 0.54, 0.22);
    innerFaceHot.scale.set(0.32, 0.32, 1);
    headGroup.add(innerFaceHot);

    // =========================================================================
    // 2. SCULPTED BLINKING HOLOGRAPHIC EYES (`humanEyesGroup`)
    // Placed accurately inside the carved eye sockets and synced to FaceLandmarker!
    // =========================================================================
    const humanEyesGroup = new THREE.Group();
    headGroup.add(humanEyesGroup);

    const leftSocketPos = new THREE.Vector3();
    const rightSocketPos = new THREE.Vector3();
    sampleHeadSurface(0.67, -0.36, leftSocketPos);
    sampleHeadSurface(0.67, 0.36, rightSocketPos);

    const eyePlaneGeo = track(new THREE.PlaneGeometry(0.155, 0.072));
    const leftEyeMat = track(createSculptedEyeMaterial(DEFAULT_CYAN));
    const rightEyeMat = track(createSculptedEyeMaterial(DEFAULT_CYAN));

    const leftEyeHaloMat = track(
      new THREE.SpriteMaterial({
        map: softGlowTex,
        color: DEFAULT_CYAN,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const rightEyeHaloMat = track(
      new THREE.SpriteMaterial({
        map: softGlowTex,
        color: DEFAULT_CYAN,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

    const leftEyeGroup = new THREE.Group();
    leftEyeGroup.position.set(leftSocketPos.x, leftSocketPos.y, leftSocketPos.z + 0.036);
    leftEyeGroup.rotation.y = -0.26;
    leftEyeGroup.add(new THREE.Mesh(eyePlaneGeo, leftEyeMat));
    const leftHalo = new THREE.Sprite(leftEyeHaloMat);
    leftHalo.scale.set(0.28, 0.16, 1);
    leftEyeGroup.add(leftHalo);
    humanEyesGroup.add(leftEyeGroup);

    const rightEyeGroup = new THREE.Group();
    rightEyeGroup.position.set(rightSocketPos.x, rightSocketPos.y, rightSocketPos.z + 0.036);
    rightEyeGroup.rotation.y = 0.26;
    rightEyeGroup.add(new THREE.Mesh(eyePlaneGeo, rightEyeMat));
    const rightHalo = new THREE.Sprite(rightEyeHaloMat);
    rightHalo.scale.set(0.28, 0.16, 1);
    rightEyeGroup.add(rightHalo);
    humanEyesGroup.add(rightEyeGroup);

    // =========================================================================
    // 3. 3D PARTICLE MOUNTAIN RIDGE BACKDROP (`mountainBgGroup`)
    // Hidden during 0.0s -> 4.0s, streams upward behind shoulders 4.0s -> 6.0s!
    // =========================================================================
    const mountainBgGroup = new THREE.Group();
    scene.add(mountainBgGroup);

    const mountainGeos = buildMountainBackdropGeometry();
    track(mountainGeos.particles);
    track(mountainGeos.contours);
    track(mountainGeos.veins);

    const mountainPointMat = track(createAssemblyParticleMaterial(DEFAULT_CYAN, DEFAULT_AMBER, 0.022, 0.0));
    const mountainLineMat = track(createAssemblyLineMaterial(DEFAULT_CYAN, DEFAULT_AMBER, 0.0));
    const mountainVeinMat = track(createAssemblyLineMaterial(DEFAULT_AMBER, DEFAULT_AMBER, 0.0));

    mountainBgGroup.add(new THREE.Points(mountainGeos.particles, mountainPointMat));
    mountainBgGroup.add(new THREE.LineSegments(mountainGeos.contours, mountainLineMat));
    mountainBgGroup.add(new THREE.LineSegments(mountainGeos.veins, mountainVeinMat));

    // Pre-allocated color objects (zero GC in loop)
    const defaultPrimary = new THREE.Color(DEFAULT_CYAN);
    const defaultSecondary = new THREE.Color(DEFAULT_AMBER);
    const targetPrimary = new THREE.Color(DEFAULT_CYAN);
    const targetSecondary = new THREE.Color(DEFAULT_AMBER);
    const livePrimary = new THREE.Color(DEFAULT_CYAN);
    const liveSecondary = new THREE.Color(DEFAULT_AMBER);

    let smoothHeadYaw = 0;
    let smoothHeadPitch = 0;
    let smoothLeftEyeOpen = 1;
    let smoothRightEyeOpen = 1;
    let nextIdleBlinkAt = 4.6 + Math.random() * 2.2;
    let idleBlinkEndAt = -1;
    let statusShown = false;
    let lastPhase: 'bust' | 'mountains' | 'online' = 'bust';
    let lastCssReported = '#00e5ff';

    let rafId = 0;
    let disposed = false;
    let startTime = performance.now();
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
      const usingLiveAudio = activeState === 'speaking' && (isUltronAudioPlaying() || liveAudio > 0.02);

      // -----------------------------------------------------------------------
      // A. EXACT 6.0-SECOND TWO-STAGE PARTICLE ASSEMBLY
      //    - 0.0s -> 4.0s: Human Bust streams forward & upward (`cubic-bezier(0.22,1,0.36,1)`)
      //                    Mountains stay completely hidden (opacity = 0)
      //    - 4.0s -> 6.0s: Rear particles emerge upward to form Mountain Backdrop
      // -----------------------------------------------------------------------
      const bustRaw = clamp(totalSec / BUST_ASSEMBLE_SEC, 0, 1);
      const bustAssemble = cubicBezierEaseOut(bustRaw);

      const mountainRaw = clamp((totalSec - MOUNTAIN_START_SEC) / MOUNTAIN_DURATION_SEC, 0, 1);
      const mountainAssemble = cubicBezierEaseOut(mountainRaw);
      const mountainFade = smoothstep(0.0, 0.25, mountainRaw);

      bustLineMat.uniforms.uAssemble.value = bustAssemble;
      bustLineMat.uniforms.uTime.value = elapsed;
      bustPointMat.uniforms.uAssemble.value = bustAssemble;
      bustPointMat.uniforms.uTime.value = elapsed;
      veinLineMat.uniforms.uAssemble.value = bustAssemble;
      veinLineMat.uniforms.uTime.value = elapsed;
      veinNodeMat.uniforms.uAssemble.value = bustAssemble;
      veinNodeMat.uniforms.uTime.value = elapsed;

      mountainPointMat.uniforms.uAssemble.value = mountainAssemble;
      mountainPointMat.uniforms.uTime.value = elapsed;
      mountainPointMat.uniforms.uOpacity.value = 0.86 * mountainFade;

      mountainLineMat.uniforms.uAssemble.value = mountainAssemble;
      mountainLineMat.uniforms.uTime.value = elapsed;
      mountainLineMat.uniforms.uOpacity.value = 0.50 * mountainFade;

      mountainVeinMat.uniforms.uAssemble.value = mountainAssemble;
      mountainVeinMat.uniforms.uTime.value = elapsed;
      mountainVeinMat.uniforms.uOpacity.value = 0.72 * mountainFade;

      // Update tiny phase badge only on transitions
      const currentPhase: 'bust' | 'mountains' | 'online' =
        totalSec < BUST_ASSEMBLE_SEC ? 'bust' : totalSec < 6.0 ? 'mountains' : 'online';
      if (currentPhase !== lastPhase) {
        lastPhase = currentPhase;
        setAssemblyPhase(currentPhase);
      }
      if (!statusShown && totalSec >= 3.2) {
        statusShown = true;
        setStatusLabelVisible(true);
      }

      // -----------------------------------------------------------------------
      // B. DYNAMIC THEME PALETTE LERP (default electric cyan #00e5ff + amber #ff9500)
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

      bustLineMat.uniforms.uPrimaryColor.value.copy(livePrimary);
      bustLineMat.uniforms.uSecondaryColor.value.copy(liveSecondary);
      bustPointMat.uniforms.uPrimaryColor.value.copy(livePrimary);
      bustPointMat.uniforms.uSecondaryColor.value.copy(liveSecondary);
      veinLineMat.uniforms.uPrimaryColor.value.copy(liveSecondary);
      veinLineMat.uniforms.uSecondaryColor.value.copy(liveSecondary);
      veinNodeMat.uniforms.uPrimaryColor.value.copy(liveSecondary);

      mountainPointMat.uniforms.uPrimaryColor.value.copy(livePrimary);
      mountainPointMat.uniforms.uSecondaryColor.value.copy(liveSecondary);
      mountainLineMat.uniforms.uPrimaryColor.value.copy(livePrimary);
      mountainLineMat.uniforms.uSecondaryColor.value.copy(liveSecondary);
      mountainVeinMat.uniforms.uPrimaryColor.value.copy(liveSecondary);
      mountainVeinMat.uniforms.uSecondaryColor.value.copy(liveSecondary);

      innerFaceGlowMat.color.copy(liveSecondary);
      chestNodeSpriteMat.color.copy(liveSecondary);
      leftEyeMat.uniforms.uColor.value.copy(livePrimary);
      rightEyeMat.uniforms.uColor.value.copy(livePrimary);
      leftEyeHaloMat.color.copy(livePrimary);
      rightEyeHaloMat.color.copy(livePrimary);

      const cssNow = isOverride || isReactiveState ? liveTheme?.cssHex ?? '#00e5ff' : '#00e5ff';
      if (cssNow !== lastCssReported) {
        lastCssReported = cssNow;
        setStatusCssHex(cssNow);
      }

      // Face glow & chest node pulse (reacts gently to speech/thinking)
      const speechSurge =
        activeState === 'speaking'
          ? usingLiveAudio
            ? liveAudio * 0.42
            : 0.14 * Math.sin(elapsed * 11.0) + 0.08 * Math.sin(elapsed * 18.0)
          : activeState === 'thinking'
            ? 0.10 * Math.sin(elapsed * 6.5)
            : 0.04 * Math.sin(elapsed * 2.0);

      const glowReveal = smoothstep(0.45, 1.0, bustRaw);
      innerFaceGlowMat.opacity = glowReveal * clamp(0.46 + speechSurge, 0.25, 0.85);
      innerFaceHotMat.opacity = glowReveal * clamp(0.30 + speechSurge * 0.7, 0.15, 0.65);
      innerFaceGlow.scale.setScalar(0.84 + speechSurge * 0.26);

      const chestPulse = 0.30 + 0.05 * Math.sin(elapsed * 2.6) + speechSurge * 0.2;
      chestNodeSpriteMat.opacity = glowReveal * clamp(0.62 + speechSurge * 0.5, 0.35, 0.98);
      chestNodeSprite.scale.setScalar(chestPulse);
      chestCoreMat.opacity = glowReveal * clamp(0.75 + speechSurge * 0.4, 0.4, 1.0);

      // -----------------------------------------------------------------------
      // C. REAL-TIME SCULPTED EYE-BLINK SYNC (FaceLandmarker + gentle idle blinks)
      // -----------------------------------------------------------------------
      const eyeReveal = smoothstep(0.55, 1.0, bustRaw);
      let targetLeftOpen = 1.0;
      let targetRightOpen = 1.0;

      if (faceActivePropRef.current?.current) {
        targetLeftOpen = clamp(leftEyePropRef.current?.current ?? 1.0, 0.04, 1.0);
        targetRightOpen = clamp(rightEyePropRef.current?.current ?? 1.0, 0.04, 1.0);
      } else if (totalSec > 4.2) {
        // Gentle idle auto-blink when no face is actively synced
        if (elapsed >= nextIdleBlinkAt && idleBlinkEndAt < 0) {
          idleBlinkEndAt = elapsed + 0.16;
        }
        if (idleBlinkEndAt > 0) {
          const bLeft = idleBlinkEndAt - elapsed;
          if (bLeft <= 0) {
            idleBlinkEndAt = -1;
            nextIdleBlinkAt = elapsed + 3.4 + Math.random() * 2.8;
          } else {
            const k = Math.sin((bLeft / 0.16) * Math.PI);
            const openVal = Math.max(0.05, 1 - k * 0.95);
            targetLeftOpen = openVal;
            targetRightOpen = openVal;
          }
        }
      }

      const eyeLerp = Math.min(1, dt * 20.0);
      smoothLeftEyeOpen += (targetLeftOpen - smoothLeftEyeOpen) * eyeLerp;
      smoothRightEyeOpen += (targetRightOpen - smoothRightEyeOpen) * eyeLerp;

      leftEyeGroup.scale.y = Math.max(0.04, smoothLeftEyeOpen * eyeReveal);
      rightEyeGroup.scale.y = Math.max(0.04, smoothRightEyeOpen * eyeReveal);
      leftEyeMat.uniforms.uOpacity.value = eyeReveal * 0.95;
      rightEyeMat.uniforms.uOpacity.value = eyeReveal * 0.95;
      leftEyeHaloMat.opacity = eyeReveal * (0.48 + speechSurge * 0.3) * smoothLeftEyeOpen;
      rightEyeHaloMat.opacity = eyeReveal * (0.48 + speechSurge * 0.3) * smoothRightEyeOpen;

      // -----------------------------------------------------------------------
      // D. REAL-TIME FACE-TURNING WITH USER'S 1 HAND + 2-HAND DOUBLE-PINCH ZOOM
      // -----------------------------------------------------------------------
      const hand = handPropRef.current?.current;
      const handDriving = Boolean(hand && hand.active && !isDragging && !ambientRef.current);

      let desiredYaw = Math.sin(elapsed * 0.42) * 0.06;
      let desiredPitch = Math.sin(elapsed * 0.58) * 0.025;

      if (handDriving && hand) {
        if (hand.handCount === 1) {
          // 1 hand: Turn the 3D human head & eyes smoothly to follow the user's hand!
          desiredYaw = clamp(hand.handX * 0.68, -0.72, 0.72);
          desiredPitch = clamp(hand.handY * 0.42, -0.42, 0.42);
          lastDoublePinchDist = null;
        } else if (hand.handCount === 2 && hand.isDoublePinchZoom) {
          // 2 hands pinched (< 0.065 on both): smooth 2x sensitivity zoom ONLY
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

      // Gentle torso/drag breathing & subtle head-follow twist
      dragYaw += (targetDragYaw - dragYaw) * Math.min(1, dt * 7.0);
      dragPitch += (targetDragPitch - dragPitch) * Math.min(1, dt * 7.0);
      humanBustGroup.rotation.y = dragYaw + smoothHeadYaw * 0.16;
      humanBustGroup.rotation.x = dragPitch;
      humanBustGroup.position.y = -0.08 + Math.sin(elapsed * 1.1) * 0.02;

      if (bloomPass) {
        const targetBloom = activeState === 'speaking' ? 0.56 : activeState === 'thinking' ? 0.52 : 0.46;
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
      bustPointMat.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
      mountainPointMat.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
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
          : 'Interactive 3D topographic wireframe human hologram with synced blinking eyes and particle mountain backdrop'
      }
      aria-hidden={ambient}
    >
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Subtle Assembly Stage Caption (0.0s -> 6.0s) */}
      {!ambient && assemblyPhase !== 'online' && (
        <div className="pointer-events-none select-none absolute bottom-12 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
          <span
            className="text-[10px] font-mono font-semibold tracking-[0.26em] uppercase animate-pulse"
            style={{ color: statusCssHex, textShadow: `0 0 12px ${statusCssHex}` }}
          >
            {assemblyPhase === 'bust'
              ? 'ASSEMBLING HUMAN TOPOGRAPHY...'
              : 'SYNTHESIZING HORIZON TERRAIN...'}
          </span>
        </div>
      )}

      {/* Subtle `STATUS // ONLINE` Telemetry Label beside the 3D Human Head */}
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
