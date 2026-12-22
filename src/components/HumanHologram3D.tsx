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

// Luminous ethereal female AI palette
const BG_COSMIC_NAVY = 0x030712;
const COL_SAPPHIRE = 0x38bdf8;
const COL_COBALT = 0x2563eb;
const COL_INDIGO = 0x4f46e5;
const COL_VIOLET = 0x8b5cf6;
const COL_ORCHID = 0xc084fc;
const COL_CHAMPAGNE = 0xfde68a;
const COL_ROSE = 0xf9a8d4;
const COL_VISAGE_SHEEN = 0xede9fe;

// 4.0-second particle assembly duration
const ASSEMBLE_DURATION_SEC = 4.0;

// Anatomical pivot (base of head / upper cervical joint)
const HEAD_PIVOT_Y = 0.24;

// Hand-tracking gentle head turn bounds (±16° yaw, ±10° pitch)
const MAX_HAND_YAW_RAD = THREE.MathUtils.degToRad(16);
const MAX_HAND_PITCH_RAD = THREE.MathUtils.degToRad(10);

// Center-of-face blink wave origins (head-local and torso-local aligned)
const FACE_WAVE_ORIGIN_HEAD = new THREE.Vector3(0.0, 0.56, 0.39);
const FACE_WAVE_ORIGIN_TORSO = new THREE.Vector3(0.0, HEAD_PIVOT_Y + 0.56, 0.39);

// 112,000 total ultra-fine pinpoint bioluminescent micro-particles
const HEAD_PARTICLE_COUNT = 36000;
const TORSO_PARTICLE_COUNT = 42000;
const HAIR_PARTICLE_COUNT = 28000;
const AMBIENT_MIST_COUNT = 6000;

// 68 flowing luminous CatmullRomCurve3 hair strands
const HAIR_HEAD_STRAND_COUNT = 42;
const HAIR_FLOW_STRAND_COUNT = 26;

// Pre-allocated math helpers for zero GC inside render loop
const _tmpColor = new THREE.Color();
const _tmpPrimary = new THREE.Color(COL_SAPPHIRE);
const _tmpSecondary = new THREE.Color(COL_ORCHID);
const _tmpGold = new THREE.Color(COL_CHAMPAGNE);
const _targetTint = new THREE.Color(COL_SAPPHIRE);
const _defaultTint = new THREE.Color(COL_SAPPHIRE);

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Deterministic pseudo-random helper so silhouette sculpting is consistent & symmetric where desired. */
function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Exact CSS cubic-bezier(0.22, 1, 0.36, 1) evaluator via Newton-Raphson solver. */
function cubicBezierEaseOut(t: number): number {
  const x = clamp(t, 0, 1);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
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
    u = clamp(u - sampleX / dX, 0, 1);
  }
  return ((ay * u + by) * u + cy) * u;
}

/**
 * Evaluates a point on the sleek, graceful, COMPLETELY FACELESS female head silhouette
 * in head-local coordinates (`hy` in [0.0, 1.18]; `theta = 0` is smooth front visage `+Z`).
 * Strictly zero eyes, zero eye sockets, zero nose mesh, zero mouth crease.
 */
function sampleFemaleHead(hy: number, theta: number, out: THREE.Vector3): void {
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const absT = Math.abs(theta);

  let rx = 0.0;
  let rz = 0.0;
  let zShift = 0.0;

  if (hy < 0.14) {
    // Delicate pointed feminine chin blending smoothly upward
    const u = smoothstep(0.0, 0.14, hy);
    const e = Math.pow(u, 0.66);
    rx = 0.032 + 0.16 * e;
    rz = 0.036 + 0.21 * e;
    zShift = 0.075 * e;
  } else if (hy < 0.44) {
    // Graceful tapered oval jawline
    const u = (hy - 0.14) / 0.30;
    const e = Math.pow(u, 0.78);
    rx = 0.192 + 0.178 * e;
    rz = 0.246 + 0.172 * e;
    zShift = 0.075 - 0.025 * u;
  } else if (hy < 0.78) {
    // Smooth poised facial plane & temples
    const u = (hy - 0.44) / 0.34;
    rx = 0.37 + 0.036 * Math.sin(u * Math.PI * 0.92);
    rz = 0.418 + 0.034 * Math.sin(u * Math.PI * 0.85);
    zShift = 0.05 - 0.032 * u;
  } else {
    // Rounded serene cranial dome
    const u = clamp((hy - 0.78) / 0.40, 0, 1);
    const dome = Math.sqrt(Math.max(0.001, 1 - u * u));
    rx = 0.388 * dome;
    rz = 0.432 * dome;
    zShift = 0.018 * (1 - u) - 0.045 * u;
  }

  // Subtle cheekbone fullness for unmistakably feminine, serene sculpture (still 100% faceless)
  const frontMask = smoothstep(-0.25, 0.72, cosT);
  const cheek =
    Math.exp(-Math.pow((hy - 0.48) / 0.13, 2)) *
    Math.exp(-Math.pow((absT - 0.56) / 0.32, 2)) *
    frontMask;
  rx += cheek * 0.022;
  rz += cheek * 0.018;

  // Soft chin taper at the front lower plane
  const chinProjection =
    Math.exp(-Math.pow((hy - 0.11) / 0.095, 2)) *
    Math.exp(-Math.pow(absT / 0.55, 2)) *
    frontMask;
  rz += chinProjection * 0.036;

  // Gentle occipital fullness at the back of the head so side profile looks graceful
  const occiput =
    smoothstep(0.30, 0.65, hy) *
    (1 - smoothstep(0.84, 1.12, hy)) *
    smoothstep(-0.15, -0.85, cosT);
  const backDelta = occiput * 0.052;

  // Smooth slight forward tilt poise
  const zPoise = smoothstep(0.18, 0.95, hy) * 0.022;

  // Very gentle side taper near chin so face reads sleek & elegant
  const jawNarrow = hy < 0.30 && cosT > 0.15 ? 0.90 + 0.10 * smoothstep(0.0, 0.30, hy) : 1.0;

  const x = sinT * Math.max(0.004, rx) * jawNarrow;
  const z = cosT * Math.max(0.004, rz) + zShift + zPoise - backDelta * Math.abs(cosT);

  out.set(x, hy, z);
}

/**
 * Evaluates a point on the graceful feminine neck, delicate clavicles, sloped shoulders,
 * and upper torso silhouette (`y` from -1.68 = fading lower bust to 0.30 = upper cervical merge).
 */
function sampleFemaleTorso(y: number, theta: number, out: THREE.Vector3): void {
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const absT = Math.abs(theta);

  let rx = 0.165;
  let rz = 0.175;
  let zShift = -0.025;

  if (y > -0.22) {
    // Slender graceful neck with gentle inward waist curve
    const u = clamp((y + 0.22) / 0.52, 0, 1);
    const pinch = Math.sin(u * Math.PI * 0.85);
    rx = 0.182 - 0.028 * pinch + 0.008 * u;
    rz = 0.19 - 0.02 * pinch;
    zShift = -0.042 + 0.03 * u;

    // Subtle sternocleidomastoid tendons sweeping gently down to suprasternal notch
    const scmAngle = 0.36 + (1 - u) * 0.22;
    const scm = Math.exp(-Math.pow((absT - scmAngle) / 0.16, 2)) * smoothstep(0.0, 0.65, cosT);
    rz += scm * 0.014;
  } else if (y > -0.62) {
    // Delicate sloping trapezius flare into collarbones & refined feminine shoulders
    const u = clamp((-0.22 - y) / 0.40, 0, 1);
    const flare = smoothstep(0.0, 1.0, u);
    const shaped = Math.pow(flare, 0.72);
    rx = 0.182 + 0.785 * shaped;
    rz = 0.19 + 0.225 * Math.pow(flare, 0.84);
    zShift = -0.042 - 0.032 * flare;

    // Delicate prominent clavicles/collarbones
    const clavAngleBand = smoothstep(0.14, 0.52, absT) * (1 - smoothstep(0.82, 1.24, absT));
    const clavY = -0.49 + Math.pow(absT - 0.2, 2) * 0.045;
    const clav = Math.exp(-Math.pow((y - clavY) / 0.042, 2)) * clavAngleBand * smoothstep(0.1, 0.75, cosT);
    rz += clav * 0.038;

    // Subtle suprasternal hollow notch right between the collarbones
    const notch =
      Math.exp(-Math.pow((y + 0.47) / 0.048, 2)) *
      Math.exp(-Math.pow(absT / 0.16, 2)) *
      smoothstep(0.2, 0.8, cosT);
    rz -= notch * 0.022;
  } else {
    // Rounded deltoid shoulders tapering down into elegant upper torso / bust silhouette
    const u = clamp((-0.62 - y) / 1.06, 0, 1);
    const deltoidCap = Math.sin(clamp(u * 2.2, 0, 1) * Math.PI * 0.5);
    rx = 0.967 + 0.045 * Math.sin(deltoidCap * Math.PI) - 0.34 * Math.pow(u, 0.86);
    rz = 0.415 - 0.08 * u;
    zShift = -0.074 - 0.015 * u;

    // Soft anatomical upper chest / bust contour
    const chestCurve =
      Math.exp(-Math.pow((y + 1.05) / 0.28, 2)) *
      Math.exp(-Math.pow((absT - 0.42) / 0.34, 2)) *
      smoothstep(0.05, 0.75, cosT);
    const sternumDip =
      Math.exp(-Math.pow((y + 1.05) / 0.36, 2)) *
      Math.exp(-Math.pow(absT / 0.15, 2)) *
      smoothstep(0.2, 0.85, cosT);
    const spineDip =
      Math.exp(-Math.pow((Math.PI - absT) / 0.25, 2)) *
      smoothstep(0.0, 0.65, -cosT);
    rz += chestCurve * 0.088 - sternumDip * 0.022 - spineDip * 0.032;
  }

  // Graceful downward shoulder slope on outer deltoids
  const slopeY =
    y < -0.44 && y > -0.96
      ? -Math.pow(Math.abs(sinT), 2.2) * 0.085 * smoothstep(-0.42, -0.72, y)
      : 0;

  out.set(sinT * rx, y + slopeY, cosT * rz + zShift);
}

/**
 * Generates a smooth indexed BufferGeometry mesh from a cylindrical/vertical surface sampler
 * with outward vertex normals for the translucent sapphire-indigo Fresnel core.
 */
function buildSmoothLoftGeometry(
  stacks: number,
  slices: number,
  yMin: number,
  yMax: number,
  sampler: (y: number, theta: number, out: THREE.Vector3) => void,
  scaleInset = 0.972
): THREE.BufferGeometry {
  const positions = new Float32Array((stacks + 1) * (slices + 1) * 3);
  const uvs = new Float32Array((stacks + 1) * (slices + 1) * 2);
  const indices: number[] = [];
  const p = new THREE.Vector3();

  let vi = 0;
  let uvi = 0;
  for (let i = 0; i <= stacks; i++) {
    const v = i / stacks;
    const y = yMin + v * (yMax - yMin);
    for (let j = 0; j <= slices; j++) {
      const u = j / slices;
      const theta = u * Math.PI * 2;
      sampler(y, theta, p);
      positions[vi++] = p.x * scaleInset;
      positions[vi++] = p.y;
      positions[vi++] = p.z * scaleInset;
      uvs[uvi++] = u;
      uvs[uvi++] = v;
    }
  }

  // Outward winding for theta increasing CCW around +Y from +Z (sin(t), y, cos(t))
  const stride = slices + 1;
  for (let i = 0; i < stacks; i++) {
    for (let j = 0; j < slices; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates pinpoint bioluminescent surface micro-particles for either the faceless female head
 * or the graceful neck/clavicles/shoulders/torso, with rich per-particle color weighting:
 *   aColorMix.x: cobalt/indigo -> sapphire
 *   aColorMix.y: neon violet/orchid blend
 *   aColorMix.z: warm champagne-gold / rose-white rim highlight
 */
function buildSurfaceParticlesGeometry(
  count: number,
  yMin: number,
  yMax: number,
  sampler: (y: number, theta: number, out: THREE.Vector3) => void,
  isHead: boolean
): THREE.BufferGeometry {
  const positions = new Float32Array(count * 3);
  const startPositions = new Float32Array(count * 3);
  const delays = new Float32Array(count);
  const colorMix = new Float32Array(count * 3);
  const intensities = new Float32Array(count);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);

  const p = new THREE.Vector3();
  const worldYOffset = isHead ? HEAD_PIVOT_Y : 0;

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const rSel = Math.random();

    // Bias extra particle density onto the serene front visage, jawline, clavicles & shoulder crests
    let v = Math.random();
    let theta = Math.random() * Math.PI * 2;
    if (isHead) {
      if (rSel < 0.34) {
        // Luminous smooth front visage density
        v = 0.10 + Math.random() * 0.72;
        theta = (Math.random() - 0.5) * 1.95;
      } else if (rSel < 0.50) {
        // Crisp jawline & cheek rim emphasis
        v = 0.08 + Math.random() * 0.42;
        const side = Math.random() < 0.5 ? -1 : 1;
        theta = side * (0.45 + Math.random() * 0.95);
      }
    } else {
      if (rSel < 0.24) {
        // Delicate clavicle & shoulder crest emphasis
        v = 0.58 + Math.random() * 0.22;
        theta = (Math.random() - 0.5) * 2.55;
      } else if (rSel < 0.40) {
        // Slender neck tendons emphasis
        v = 0.74 + Math.random() * 0.24;
        theta = (Math.random() - 0.5) * 2.1;
      }
    }

    const y = yMin + v * (yMax - yMin);
    sampler(y, theta, p);

    const jitter = isHead ? 0.0085 : 0.014;
    const px = p.x + (Math.random() - 0.5) * jitter;
    const py = p.y + (Math.random() - 0.5) * jitter;
    const pz = p.z + (Math.random() - 0.5) * jitter;
    positions[i3] = px;
    positions[i3 + 1] = py;
    positions[i3 + 2] = pz;

    // Dispersed graceful spiral starting positions for 4.0s assembly
    const spreadAngle = Math.random() * Math.PI * 2;
    const spreadRad = 1.6 + Math.random() * 2.8;
    startPositions[i3] = Math.cos(spreadAngle) * spreadRad + px * 0.4;
    startPositions[i3 + 1] = -2.6 + Math.random() * 4.4 - worldYOffset;
    startPositions[i3 + 2] = Math.sin(spreadAngle) * spreadRad * 0.65 + 0.6;

    // Head finishes gracefully just after torso rises into formation
    delays[i] = (isHead ? 0.14 + v * 0.28 : v * 0.22) + Math.random() * 0.07;

    const cosT = Math.cos(theta);
    const absSinT = Math.abs(Math.sin(theta));
    const frontSheen = smoothstep(-0.35, 0.92, cosT);
    const silhouetteRim = smoothstep(0.55, 0.98, absSinT);

    // Rich sapphire/cobalt base + violet/orchid edges + rare warm champagne-gold / rose highlights
    const sapphireWeight = isHead ? 0.52 + frontSheen * 0.48 : 0.38 + frontSheen * 0.44;
    const violetWeight = clamp(
      silhouetteRim * 0.85 + (1 - frontSheen) * 0.55 + Math.random() * 0.22,
      0,
      1
    );
    const isRimGold = isHead
      ? (v > 0.12 && v < 0.78 && silhouetteRim > 0.62 && Math.random() < 0.28) ||
        (cosT > 0.78 && v > 0.35 && v < 0.68 && Math.random() < 0.14)
      : (v > 0.54 && v < 0.80 && Math.cos(theta) > 0.35 && Math.random() < 0.22) ||
        (silhouetteRim > 0.75 && v > 0.35 && Math.random() < 0.18);
    const goldWeight = isRimGold ? 0.55 + Math.random() * 0.45 : 0.0;

    colorMix[i3] = sapphireWeight;
    colorMix[i3 + 1] = violetWeight;
    colorMix[i3 + 2] = goldWeight;

    // Softly dissolve bottom edge of upper torso into cosmic stardust
    const bottomFade = isHead ? 1.0 : smoothstep(0.0, 0.24, v);
    const baseLum = isHead
      ? 0.28 + frontSheen * 0.48 + silhouetteRim * 0.28
      : 0.20 + frontSheen * 0.34 + silhouetteRim * 0.30;
    intensities[i] = baseLum * bottomFade * (0.72 + Math.random() * 0.42);
    seeds[i] = Math.random() * Math.PI * 2;
    sizes[i] = isRimGold ? 1.28 : 0.78 + Math.random() * 0.52;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aStartPos', new THREE.BufferAttribute(startPositions, 3));
  geo.setAttribute('aDelay', new THREE.BufferAttribute(delays, 1));
  geo.setAttribute('aColorMix', new THREE.BufferAttribute(colorMix, 3));
  geo.setAttribute('aIntensity', new THREE.BufferAttribute(intensities, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  return geo;
}

/**
 * Generates long flowing luminous 3D hair curves (`THREE.CatmullRomCurve3`) parting softly at
 * the crown and draping gracefully past her temples, neck, and shoulders, plus dense streaming
 * micro-particles along those exact curves.
 */
function buildFlowingHairLayer(params: {
  strandCount: number;
  particleCount: number;
  pointsPerStrand: number;
  inHeadSpace: boolean;
  layerSeed: number;
}): { lineGeo: THREE.BufferGeometry; particleGeo: THREE.BufferGeometry } {
  const { strandCount, particleCount, pointsPerStrand, inHeadSpace, layerSeed } = params;
  const linePos: number[] = [];
  const lineStarts: number[] = [];
  const lineDelays: number[] = [];
  const lineAlong: number[] = [];
  const lineColorMix: number[] = [];
  const lineSeeds: number[] = [];

  const curves: Array<{ curve: THREE.CatmullRomCurve3; seed: number; colorTone: number; lengthFactor: number }> = [];
  const yOffset = inHeadSpace ? 0 : HEAD_PIVOT_Y;
  const headPt = new THREE.Vector3();

  for (let s = 0; s < strandCount; s++) {
    const r0 = hash1(s * 7.3 + layerSeed);
    const r1 = hash1(s * 13.7 + layerSeed);
    const r2 = hash1(s * 29.1 + layerSeed);
    const r3 = hash1(s * 43.9 + layerSeed);

    const side = s % 2 === 0 ? 1 : -1;
    // Soft center parting near crown
    const partOffset = (0.018 + Math.pow(r0, 1.35) * 0.24) * side;
    const crownStartAngle = side * (0.28 + r1 * (inHeadSpace ? 2.15 : 2.65));
    const startY = 1.13 - Math.pow(r0, 1.6) * 0.14;

    const lengthFactor = inHeadSpace ? 0.85 + r2 * 0.65 : 1.0 + r2 * 0.75;
    const strandSpanY = (inHeadSpace ? 1.55 : 1.98) * lengthFactor;
    const flareOut = (inHeadSpace ? 0.42 : 0.64) + r3 * 0.34;
    const waveFreq = 2.0 + r1 * 1.4;
    const wavePhase = r2 * Math.PI * 2;

    const controlPts: THREE.Vector3[] = [];
    const ctrlCount = 7;

    for (let k = 0; k < ctrlCount; k++) {
      const t = k / (ctrlCount - 1);
      if (k === 0) {
        // Crown parting root
        controlPts.push(new THREE.Vector3(partOffset * 0.55, startY + yOffset, 0.08 - r1 * 0.16));
      } else if (k === 1) {
        // Sweep across upper parietal skull
        const hy = clamp(startY - 0.18, 0.2, 1.14);
        sampleFemaleHead(hy, crownStartAngle * 0.92, headPt);
        controlPts.push(
          new THREE.Vector3(
            headPt.x * 1.06 + side * 0.03,
            hy + yOffset,
            headPt.z * 1.06 - 0.02
          )
        );
      } else {
        // Cascade gracefully past temples, jawline, neck, and billowing past shoulders
        const cascadeT = (t - 0.18) / 0.82;
        const dropY = startY - 0.18 - cascadeT * strandSpanY;
        const templeWave = Math.sin(cascadeT * waveFreq * Math.PI + wavePhase) * (0.045 + cascadeT * 0.11);
        const shoulderBillow = smoothstep(0.28, 0.85, cascadeT) * flareOut;
        const sweepBack = inHeadSpace
          ? -0.06 - cascadeT * (0.34 + r3 * 0.22)
          : -0.14 - cascadeT * (0.58 + r1 * 0.26);

        const baseX = side * (0.34 + Math.pow(Math.abs(Math.sin(crownStartAngle)), 0.72) * 0.16 + shoulderBillow * (0.55 + r0 * 0.55));
        const x = baseX + templeWave + (inHeadSpace ? 0 : side * cascadeT * 0.18);
        const z =
          Math.cos(crownStartAngle) * 0.24 * (1 - cascadeT * 0.55) +
          sweepBack +
          Math.cos(cascadeT * waveFreq * Math.PI + wavePhase * 0.7) * (0.035 + cascadeT * 0.07);

        controlPts.push(new THREE.Vector3(x, dropY + yOffset, z));
      }
    }

    const curve = new THREE.CatmullRomCurve3(controlPts, false, 'centripetal', 0.5);
    const seed = r0 * Math.PI * 2 + layerSeed;
    const colorTone = r3;
    curves.push({ curve, seed, colorTone, lengthFactor });

    // Multi-segment LineSegments along the CatmullRomCurve3 for glowing luminous ribbons
    const sampled = curve.getPoints(pointsPerStrand);
    const baseDelay = inHeadSpace ? 0.24 + r0 * 0.20 : 0.28 + r0 * 0.22;
    for (let i = 0; i < sampled.length - 1; i++) {
      const p0 = sampled[i];
      const p1 = sampled[i + 1];
      const u0 = i / (sampled.length - 1);
      const u1 = (i + 1) / (sampled.length - 1);

      linePos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
      lineStarts.push(
        p0.x * 1.8, p0.y + 1.4, p0.z - 0.9,
        p1.x * 1.8, p1.y + 1.4, p1.z - 0.9
      );
      lineDelays.push(baseDelay + u0 * 0.14, baseDelay + u1 * 0.14);
      lineAlong.push(u0, u1);
      lineSeeds.push(seed, seed);

      // Blend cobalt-blue, neon cyan-violet, and shimmering champagne-gold / rose highlights
      const goldHit = colorTone > 0.72 ? 0.82 : colorTone > 0.48 ? 0.34 : 0.0;
      const violetHit = clamp(0.38 + colorTone * 0.62, 0, 1);
      const sapphireHit = clamp(1.0 - goldHit * 0.6, 0, 1);
      lineColorMix.push(sapphireHit, violetHit, goldHit, sapphireHit, violetHit, goldHit);
    }
  }

  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
  lineGeo.setAttribute('aStartPos', new THREE.Float32BufferAttribute(lineStarts, 3));
  lineGeo.setAttribute('aDelay', new THREE.Float32BufferAttribute(lineDelays, 1));
  lineGeo.setAttribute('aAlong', new THREE.Float32BufferAttribute(lineAlong, 1));
  lineGeo.setAttribute('aColorMix', new THREE.Float32BufferAttribute(lineColorMix, 3));
  lineGeo.setAttribute('aSeed', new THREE.Float32BufferAttribute(lineSeeds, 1));

  // Dense streaming micro-particles flowing along the exact hair curves
  const pPos = new Float32Array(particleCount * 3);
  const pStarts = new Float32Array(particleCount * 3);
  const pDelays = new Float32Array(particleCount);
  const pAlong = new Float32Array(particleCount);
  const pColorMix = new Float32Array(particleCount * 3);
  const pInts = new Float32Array(particleCount);
  const pSeeds = new Float32Array(particleCount);
  const pSizes = new Float32Array(particleCount);

  const curvePt = new THREE.Vector3();
  for (let i = 0; i < particleCount; i++) {
    const i3 = i * 3;
    const entry = curves[i % curves.length];
    const along = Math.pow(Math.random(), 0.92);
    entry.curve.getPoint(along, curvePt);

    const spread = 0.012 + along * 0.068;
    const px = curvePt.x + (Math.random() - 0.5) * spread;
    const py = curvePt.y + (Math.random() - 0.5) * spread * 0.6;
    const pz = curvePt.z + (Math.random() - 0.5) * spread;

    pPos[i3] = px;
    pPos[i3 + 1] = py;
    pPos[i3 + 2] = pz;

    const ang = Math.random() * Math.PI * 2;
    const dist = 1.8 + Math.random() * 2.4;
    pStarts[i3] = Math.cos(ang) * dist;
    pStarts[i3 + 1] = 2.0 + Math.random() * 1.4 - (inHeadSpace ? HEAD_PIVOT_Y : 0);
    pStarts[i3 + 2] = Math.sin(ang) * dist * 0.6 - 0.5;

    pDelays[i] = 0.22 + along * 0.24 + Math.random() * 0.06;
    pAlong[i] = along;

    const isGold = entry.colorTone > 0.72 || (along > 0.15 && along < 0.85 && Math.random() < 0.16);
    pColorMix[i3] = isGold ? 0.22 : 0.45 + Math.random() * 0.55;
    pColorMix[i3 + 1] = clamp(0.35 + entry.colorTone * 0.58 + along * 0.22, 0, 1);
    pColorMix[i3 + 2] = isGold ? 0.68 + Math.random() * 0.32 : 0.0;

    // Fade tips gracefully so hair dissolves into glowing ethereal cosmic wisps
    const tipFade = 1.0 - smoothstep(0.68, 1.0, along);
    const rootFade = smoothstep(0.0, 0.08, along);
    pInts[i] = (0.35 + Math.random() * 0.55) * tipFade * (0.45 + rootFade * 0.55);
    pSeeds[i] = entry.seed + Math.random() * 0.8;
    pSizes[i] = isGold ? 1.32 : 0.72 + Math.random() * 0.60;
  }

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  particleGeo.setAttribute('aStartPos', new THREE.BufferAttribute(pStarts, 3));
  particleGeo.setAttribute('aDelay', new THREE.BufferAttribute(pDelays, 1));
  particleGeo.setAttribute('aAlong', new THREE.BufferAttribute(pAlong, 1));
  particleGeo.setAttribute('aColorMix', new THREE.BufferAttribute(pColorMix, 3));
  particleGeo.setAttribute('aIntensity', new THREE.BufferAttribute(pInts, 1));
  particleGeo.setAttribute('aSeed', new THREE.BufferAttribute(pSeeds, 1));
  particleGeo.setAttribute('aSize', new THREE.BufferAttribute(pSizes, 1));

  return { lineGeo, particleGeo };
}

/**
 * Generates curved bioluminescent anatomical energy filaments tracing the jawline, neck tendons,
 * collarbones, shoulder crests, and torso contours with champagne-gold / cobalt / violet tones.
 */
function buildEnergyFilamentsGeometry(isHead: boolean): THREE.BufferGeometry {
  const pos: number[] = [];
  const starts: number[] = [];
  const delays: number[] = [];
  const alongArr: number[] = [];
  const colorMix: number[] = [];
  const seeds: number[] = [];

  const pt = new THREE.Vector3();
  const offset = isHead ? 0.011 : 0.014;

  const pushCurve = (
    rawPts: Array<[number, number]>,
    sampler: (y: number, t: number, out: THREE.Vector3) => void,
    colorVec: [number, number, number],
    delayBase: number,
    seed: number,
    segments = 44
  ) => {
    const v3Pts = rawPts.map(([y, t]) => {
      sampler(y, t, pt);
      // Slight radial push outward to sit crisply over translucent core
      const lenXZ = Math.hypot(pt.x, pt.z) || 1;
      return new THREE.Vector3(
        pt.x + (pt.x / lenXZ) * offset,
        pt.y,
        pt.z + (pt.z / lenXZ) * offset
      );
    });
    const curve = new THREE.CatmullRomCurve3(v3Pts, false, 'centripetal', 0.5);
    const sampled = curve.getPoints(segments);
    for (let i = 0; i < sampled.length - 1; i++) {
      const a = sampled[i];
      const b = sampled[i + 1];
      const u0 = i / (sampled.length - 1);
      const u1 = (i + 1) / (sampled.length - 1);
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      starts.push(a.x * 1.4, -2.2, a.z + 1.0, b.x * 1.4, -2.2, b.z + 1.0);
      delays.push(delayBase + u0 * 0.14, delayBase + u1 * 0.14);
      alongArr.push(u0, u1);
      colorMix.push(...colorVec, ...colorVec);
      seeds.push(seed, seed);
    }
  };

  if (isHead) {
    // Sleek jawline contour ribbons (champagne-gold & violet rim highlight, strictly faceless)
    pushCurve(
      [[0.03, 0.0], [0.11, 0.36], [0.24, 0.78], [0.40, 1.18], [0.58, 1.48]],
      sampleFemaleHead,
      [0.25, 0.65, 0.92],
      0.28,
      0.4
    );
    pushCurve(
      [[0.03, 0.0], [0.11, -0.36], [0.24, -0.78], [0.40, -1.18], [0.58, -1.48]],
      sampleFemaleHead,
      [0.25, 0.65, 0.92],
      0.28,
      1.1
    );
    // Cheek-to-temple luminous sapphire-violet ribbons
    pushCurve(
      [[0.16, 0.24], [0.34, 0.56], [0.54, 0.72], [0.76, 0.86], [0.96, 1.25]],
      sampleFemaleHead,
      [0.85, 0.88, 0.18],
      0.32,
      2.2
    );
    pushCurve(
      [[0.16, -0.24], [0.34, -0.56], [0.54, -0.72], [0.76, -0.86], [0.96, -1.25]],
      sampleFemaleHead,
      [0.85, 0.88, 0.18],
      0.32,
      2.8
    );
    // Graceful temple-to-crown arcs framing the smooth visage
    for (const side of [-1, 1]) {
      pushCurve(
        [[0.22, side * 0.96], [0.46, side * 1.05], [0.72, side * 0.94], [0.96, side * 0.62], [1.11, side * 0.18]],
        sampleFemaleHead,
        [0.42, 0.95, 0.52],
        0.34,
        3.5 + side
      );
      // Outer subtle cobalt halo contour
      pushCurve(
        [[0.46, side * 1.48], [0.72, side * 1.40], [0.94, side * 1.12], [1.08, side * 0.65], [1.15, 0.0]],
        sampleFemaleHead,
        [0.95, 0.50, 0.0],
        0.36,
        4.6 + side
      );
    }
  } else {
    // Delicate clavicle / collarbone highlight ribbons (left & right)
    for (const side of [-1, 1]) {
      pushCurve(
        [[-0.49, side * 0.12], [-0.47, side * 0.45], [-0.48, side * 0.82], [-0.55, side * 1.24], [-0.66, side * 1.62]],
        sampleFemaleTorso,
        [0.18, 0.58, 0.95],
        0.18,
        0.6 + side
      );
      // Secondary violet-sapphire ribbon tracing just below clavicle
      pushCurve(
        [[-0.57, side * 0.08], [-0.56, side * 0.42], [-0.59, side * 0.88], [-0.70, side * 1.38]],
        sampleFemaleTorso,
        [0.90, 0.78, 0.25],
        0.22,
        1.7 + side
      );
      // Neck sternocleidomastoid tendon ribbons
      pushCurve(
        [[0.22, side * 0.48], [0.04, side * 0.42], [-0.14, side * 0.36], [-0.32, side * 0.26], [-0.48, side * 0.12]],
        sampleFemaleTorso,
        [0.72, 0.92, 0.48],
        0.16,
        2.9 + side
      );
      // Sweeping shoulder crest down deltoid curve
      pushCurve(
        [[-0.36, side * 0.88], [-0.48, side * 1.28], [-0.66, side * 1.56], [-0.94, side * 1.58], [-1.28, side * 1.48]],
        sampleFemaleTorso,
        [0.45, 0.95, 0.65],
        0.20,
        4.1 + side
      );
      // Graceful curved upper torso / chest contour sweeps
      pushCurve(
        [[-0.50, side * 0.04], [-0.76, side * 0.36], [-1.02, side * 0.64], [-1.28, side * 0.72], [-1.52, side * 0.58]],
        sampleFemaleTorso,
        [0.88, 0.72, 0.30],
        0.24,
        5.2 + side
      );
      pushCurve(
        [[-0.78, side * 0.16], [-1.05, side * 0.26], [-1.32, side * 0.20], [-1.54, side * 0.08]],
        sampleFemaleTorso,
        [0.65, 0.96, 0.15],
        0.26,
        6.1 + side
      );
    }
    // Delicate central sternum filament
    pushCurve(
      [[-0.46, 0.0], [-0.70, 0.0], [-0.96, 0.0], [-1.24, 0.0], [-1.50, 0.0]],
      sampleFemaleTorso,
      [0.32, 0.56, 0.98],
      0.20,
      7.4
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aStartPos', new THREE.Float32BufferAttribute(starts, 3));
  geo.setAttribute('aDelay', new THREE.Float32BufferAttribute(delays, 1));
  geo.setAttribute('aAlong', new THREE.Float32BufferAttribute(alongArr, 1));
  geo.setAttribute('aColorMix', new THREE.Float32BufferAttribute(colorMix, 3));
  geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
  return geo;
}

/**
 * Generates ambient floating stardust & gentle cosmic wisps around the bust & crown.
 */
function buildAmbientMistGeometry(count: number): THREE.BufferGeometry {
  const pos = new Float32Array(count * 3);
  const starts = new Float32Array(count * 3);
  const delays = new Float32Array(count);
  const colorMix = new Float32Array(count * 3);
  const ints = new Float32Array(count);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const isHalo = i < count * 0.45;
    if (isHalo) {
      const ang = Math.random() * Math.PI * 2;
      const r = 0.65 + Math.random() * 1.45;
      const y = -1.6 + Math.random() * 3.4;
      pos[i3] = Math.cos(ang) * r;
      pos[i3 + 1] = y;
      pos[i3 + 2] = Math.sin(ang) * r * 0.6 - 0.35;
    } else {
      const ang = Math.random() * Math.PI * 2;
      const r = 0.25 + Math.random() * 2.8;
      pos[i3] = Math.cos(ang) * r;
      pos[i3 + 1] = -2.1 + Math.random() * 4.4;
      pos[i3 + 2] = -0.6 - Math.random() * 2.2;
    }

    starts[i3] = pos[i3] * 1.7;
    starts[i3 + 1] = pos[i3 + 1] - 0.8;
    starts[i3 + 2] = pos[i3 + 2] - 0.5;

    delays[i] = 0.1 + Math.random() * 0.45;
    const g = Math.random();
    colorMix[i3] = 0.45 + Math.random() * 0.55;
    colorMix[i3 + 1] = Math.random();
    colorMix[i3 + 2] = g > 0.72 ? 0.85 : g > 0.58 ? 0.35 : 0.0;
    ints[i] = 0.16 + Math.random() * 0.38;
    seeds[i] = Math.random() * Math.PI * 2;
    sizes[i] = g > 0.88 ? 1.55 : 0.65 + Math.random() * 0.75;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aStartPos', new THREE.BufferAttribute(starts, 3));
  geo.setAttribute('aDelay', new THREE.BufferAttribute(delays, 1));
  geo.setAttribute('aColorMix', new THREE.BufferAttribute(colorMix, 3));
  geo.setAttribute('aIntensity', new THREE.BufferAttribute(ints, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  return geo;
}

/**
 * Translucent sapphire-blue / cosmic-indigo Fresnel glass core with a soft violet-white specular
 * sheen sweeping gently across the completely smooth, faceless female visage.
 */
function createCoreGlassMaterial(isHead: boolean, waveOrigin: THREE.Vector3): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAssemble: { value: 0 },
      uWaveAge: { value: 99 },
      uWaveOrigin: { value: waveOrigin.clone() },
      uTint: { value: new THREE.Color(COL_SAPPHIRE) },
      uIsHead: { value: isHead ? 1.0 : 0.0 },
      uSpeechPulse: { value: 0.0 },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uWaveAge;
      uniform vec3 uWaveOrigin;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      varying float vWave;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vLocalPos = position;

        vec3 toVert = position - uWaveOrigin;
        float dist = length(toVert);
        float radius = uWaveAge * 2.15;
        float waveBand = exp(-pow((dist - radius) / 0.24, 2.0))
                       * smoothstep(1.9, 0.0, uWaveAge)
                       * smoothstep(0.0, 0.04, uWaveAge);
        vWave = waveBand;

        vec3 displaced = position;
        vec3 nDir = length(normal) > 0.001 ? normalize(normal) : vec3(0.0, 1.0, 0.0);
        displaced += nDir * waveBand * 0.018;

        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uAssemble;
      uniform vec3 uTint;
      uniform float uIsHead;
      uniform float uSpeechPulse;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      varying float vWave;
      varying vec2 vUv;

      void main() {
        vec3 N = normalize(vNormalView);
        vec3 V = normalize(vViewPos);
        float ndv = max(0.0, dot(N, V));
        float fresnel = pow(1.0 - ndv, 2.55);

        vec3 deepIndigo = vec3(0.11, 0.14, 0.44);
        vec3 sapphire = mix(vec3(0.22, 0.74, 0.97), uTint, 0.35);
        vec3 violet = vec3(0.58, 0.36, 0.98);
        vec3 visageSheen = vec3(0.93, 0.91, 1.0);
        vec3 goldWave = vec3(0.99, 0.90, 0.54);
        vec3 roseEdge = vec3(0.98, 0.66, 0.83);

        // Soft directional specular sheen sweeping across the smooth faceless visage
        vec3 keyDir = normalize(vec3(0.32 * sin(uTime * 0.38) + 0.18, 0.48, 0.84));
        vec3 halfVec = normalize(keyDir + V);
        float spec = pow(max(0.0, dot(N, halfVec)), 18.0);
        float rimTop = pow(max(0.0, N.y * 0.6 + (1.0 - ndv) * 0.6), 2.8);

        // Soft bottom fade on torso so silhouette dissolves seamlessly
        float vertFade = uIsHead > 0.5
          ? 1.0
          : smoothstep(0.0, 0.28, vUv.y);

        vec3 col = mix(deepIndigo, sapphire, fresnel * 0.78 + ndv * 0.22);
        col = mix(col, violet, pow(fresnel, 1.45) * 0.62);
        col += visageSheen * spec * (uIsHead > 0.5 ? 0.52 : 0.22);
        col += roseEdge * rimTop * 0.20 * fresnel;
        col += mix(violet, goldWave, 0.65) * vWave * 0.85;
        col += sapphire * uSpeechPulse * 0.18;

        float reveal = smoothstep(0.18, 0.92, uAssemble);
        float baseAlpha = uIsHead > 0.5
          ? (0.28 + fresnel * 0.56 + spec * 0.22)
          : (0.18 + fresnel * 0.48 + spec * 0.14);
        float a = clamp((baseAlpha + vWave * 0.42) * reveal * vertFade, 0.0, 0.88);
        if (a < 0.005) discard;
        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.NormalBlending,
  });
}

/**
 * Custom GPU vertex+fragment shader for 112,000+ ultra-fine pinpoint particles
 * (`size = 0.011`, `AdditiveBlending`, `depthWrite = false`), supporting 4.0s assembly,
 * zero-gravity hair sway, and expanding iridescent violet-gold blink ripple wave.
 */
function createPinpointParticleMaterial(params: {
  waveOrigin: THREE.Vector3;
  baseSize: number;
  opacity: number;
  hairSwayStrength?: number;
  isMist?: boolean;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAssemble: { value: 0 },
      uWaveAge: { value: 99 },
      uWaveOrigin: { value: params.waveOrigin.clone() },
      uPointSize: { value: params.baseSize },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uOpacity: { value: params.opacity },
      uHairSway: { value: params.hairSwayStrength ?? 0.0 },
      uIsMist: { value: params.isMist ? 1.0 : 0.0 },
      uTint: { value: new THREE.Color(COL_SAPPHIRE) },
      uSecondaryTint: { value: new THREE.Color(COL_ORCHID) },
      uSpeechPulse: { value: 0.0 },
    },
    vertexShader: `
      attribute vec3 aStartPos;
      attribute float aDelay;
      attribute vec3 aColorMix;
      attribute float aIntensity;
      attribute float aSeed;
      attribute float aSize;
      uniform float uTime;
      uniform float uAssemble;
      uniform float uWaveAge;
      uniform vec3 uWaveOrigin;
      uniform float uPointSize;
      uniform float uPixelRatio;
      uniform float uHairSway;
      uniform float uIsMist;
      uniform float uSpeechPulse;
      varying vec3 vColorMix;
      varying float vAlpha;
      varying float vWave;
      varying float vShimmer;

      void main() {
        float localT = clamp((uAssemble - aDelay) / max(0.22, 1.0 - aDelay), 0.0, 1.0);
        float eased = 1.0 - pow(1.0 - localT, 3.0);
        vec3 pos = mix(aStartPos, position, eased);

        // Graceful orbital stream swirl during the 4.0-second assembly
        float swirlAmp = sin(eased * 3.14159265) * 0.42;
        pos.x += sin(aSeed + eased * 5.2) * swirlAmp;
        pos.z += cos(aSeed * 1.17 + eased * 4.4) * swirlAmp * 0.72;

        // Gentle zero-gravity flowing wave for hair streams & ambient mist
        if (uHairSway > 0.001) {
          float fallFactor = clamp((1.05 - position.y) * 0.45, 0.0, 1.0);
          float sway = fallFactor * fallFactor * uHairSway;
          pos.x += sin(uTime * 1.15 + position.y * 1.9 + aSeed) * sway;
          pos.z += cos(uTime * 0.92 + position.y * 1.6 + aSeed * 1.3) * sway * 0.85;
          pos.y += sin(uTime * 0.75 + aSeed) * sway * 0.14;
        } else if (uIsMist > 0.5) {
          pos.y += mod(uTime * 0.11 + aSeed * 0.28, 0.85) - 0.42;
          pos.x += sin(uTime * 0.48 + aSeed) * 0.09;
        } else {
          pos.y += sin(uTime * 1.25 + aSeed) * 0.003 * eased;
        }

        // Expanding iridescent violet-gold blink ripple wave from center of faceless visage
        vec3 toVert = position - uWaveOrigin;
        float distFromFace = length(toVert);
        float waveRadius = uWaveAge * 2.15;
        float waveBand = exp(-pow((distFromFace - waveRadius) / 0.24, 2.0))
                       * smoothstep(1.9, 0.0, uWaveAge)
                       * smoothstep(0.0, 0.04, uWaveAge)
                       * eased;
        vec3 radialDir = distFromFace > 0.001 ? toVert / distFromFace : vec3(0.0, 0.0, 1.0);
        pos += radialDir * waveBand * (uIsMist > 0.5 ? 0.09 : 0.055);

        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPos;
        float dist = max(1.15, -mvPos.z);

        float twinkle = 0.82 + 0.18 * sin(uTime * 2.8 + aSeed * 4.1);
        float sizeMul = aSize * (1.0 + waveBand * 0.88 + uSpeechPulse * 0.14);
        gl_PointSize = clamp(uPointSize * uPixelRatio * (330.0 / dist) * sizeMul, 1.0, 9.0);

        vColorMix = aColorMix;
        vWave = waveBand;
        vShimmer = twinkle;
        vAlpha = aIntensity * smoothstep(0.0, 0.22, localT) * twinkle;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      uniform vec3 uTint;
      uniform vec3 uSecondaryTint;
      varying vec3 vColorMix;
      varying float vAlpha;
      varying float vWave;
      varying float vShimmer;

      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if (d > 0.5) discard;
        // Crisp pinpoint bioluminescent spark with silky micro-halo
        float halo = smoothstep(0.5, 0.06, d);
        float core = pow(halo, 2.4);

        vec3 cobalt = vec3(0.145, 0.388, 0.922);
        vec3 sapphire = mix(vec3(0.220, 0.741, 0.973), uTint, 0.35);
        vec3 orchid = mix(vec3(0.753, 0.518, 0.988), uSecondaryTint, 0.35);
        vec3 champagne = vec3(0.992, 0.902, 0.541);
        vec3 roseWhite = vec3(0.976, 0.659, 0.831);

        vec3 col = mix(cobalt, sapphire, vColorMix.x);
        col = mix(col, orchid, vColorMix.y * 0.72);
        vec3 warmRim = mix(roseWhite, champagne, clamp(vShimmer, 0.0, 1.0));
        col = mix(col, warmRim, vColorMix.z * 0.82);

        // Iridescent violet-gold ripple wave highlight
        vec3 waveCol = mix(orchid, champagne, 0.58);
        col = mix(col, waveCol, clamp(vWave * 0.92, 0.0, 1.0));
        col = mix(col, vec3(1.0), clamp(core * 0.42 + vWave * 0.32, 0.0, 0.82));

        float a = halo * (vAlpha + vWave * 0.78) * uOpacity;
        if (a < 0.008) discard;
        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Custom GPU shader for glowing curved energy filaments & flowing CatmullRomCurve3 hair ribbons.
 */
function createFilamentLineMaterial(params: {
  waveOrigin: THREE.Vector3;
  opacity: number;
  hairSwayStrength?: number;
  isHair?: boolean;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAssemble: { value: 0 },
      uWaveAge: { value: 99 },
      uWaveOrigin: { value: params.waveOrigin.clone() },
      uOpacity: { value: params.opacity },
      uHairSway: { value: params.hairSwayStrength ?? 0.0 },
      uIsHair: { value: params.isHair ? 1.0 : 0.0 },
      uTint: { value: new THREE.Color(COL_SAPPHIRE) },
      uSecondaryTint: { value: new THREE.Color(COL_ORCHID) },
      uSpeechPulse: { value: 0.0 },
    },
    vertexShader: `
      attribute vec3 aStartPos;
      attribute float aDelay;
      attribute float aAlong;
      attribute vec3 aColorMix;
      attribute float aSeed;
      uniform float uTime;
      uniform float uAssemble;
      uniform float uWaveAge;
      uniform vec3 uWaveOrigin;
      uniform float uHairSway;
      uniform float uIsHair;
      varying vec3 vColorMix;
      varying float vAlong;
      varying float vAlpha;
      varying float vWave;
      varying float vPulse;

      void main() {
        float localT = clamp((uAssemble - aDelay) / max(0.22, 1.0 - aDelay), 0.0, 1.0);
        float eased = 1.0 - pow(1.0 - localT, 3.0);
        vec3 pos = mix(aStartPos, position, eased);

        if (uHairSway > 0.001) {
          float fallFactor = clamp(aAlong, 0.0, 1.0);
          float sway = fallFactor * fallFactor * uHairSway;
          pos.x += sin(uTime * 1.15 + position.y * 1.9 + aSeed) * sway;
          pos.z += cos(uTime * 0.92 + position.y * 1.6 + aSeed * 1.3) * sway * 0.85;
          pos.y += sin(uTime * 0.75 + aSeed) * sway * 0.14;
        }

        vec3 toVert = position - uWaveOrigin;
        float distFromFace = length(toVert);
        float waveRadius = uWaveAge * 2.15;
        float waveBand = exp(-pow((distFromFace - waveRadius) / 0.24, 2.0))
                       * smoothstep(1.9, 0.0, uWaveAge)
                       * smoothstep(0.0, 0.04, uWaveAge)
                       * eased;
        vec3 radialDir = distFromFace > 0.001 ? toVert / distFromFace : vec3(0.0, 0.0, 1.0);
        pos += radialDir * waveBand * 0.04;

        // Traveling luminous glint pulse sweeping gracefully along ribbons & hair curves
        float pulse = pow(0.5 + 0.5 * sin(aAlong * 9.0 - uTime * 2.4 + aSeed * 2.0), 4.0);
        float tipFade = uIsHair > 0.5 ? (1.0 - smoothstep(0.68, 1.0, aAlong)) : 1.0;
        float rootFade = uIsHair > 0.5 ? smoothstep(0.0, 0.08, aAlong) : 1.0;

        vColorMix = aColorMix;
        vAlong = aAlong;
        vWave = waveBand;
        vPulse = pulse;
        vAlpha = smoothstep(0.0, 0.28, localT) * tipFade * (0.45 + rootFade * 0.55) * (0.58 + pulse * 0.52);

        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      uniform vec3 uTint;
      uniform vec3 uSecondaryTint;
      uniform float uSpeechPulse;
      varying vec3 vColorMix;
      varying float vAlong;
      varying float vAlpha;
      varying float vWave;
      varying float vPulse;

      void main() {
        vec3 cobalt = vec3(0.145, 0.388, 0.922);
        vec3 sapphire = mix(vec3(0.220, 0.741, 0.973), uTint, 0.35);
        vec3 violet = mix(vec3(0.545, 0.361, 0.965), uSecondaryTint, 0.35);
        vec3 champagne = vec3(0.992, 0.902, 0.541);
        vec3 rose = vec3(0.976, 0.659, 0.831);

        vec3 col = mix(cobalt, sapphire, vColorMix.x);
        col = mix(col, violet, vColorMix.y * 0.70);
        vec3 warm = mix(rose, champagne, vPulse);
        col = mix(col, warm, vColorMix.z * 0.85);
        col = mix(col, vec3(1.0), clamp(vPulse * 0.28 + vWave * 0.55, 0.0, 0.85));
        col += mix(violet, champagne, 0.6) * vWave * 0.75;

        float a = (vAlpha * (1.0 + uSpeechPulse * 0.25) + vWave * 0.65) * uOpacity;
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
 * Sweeping ambient nebula light waves in the dark blue-black background (`#030712`).
 */
function createNebulaBackdropMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAssemble: { value: 0 },
      uWaveAge: { value: 99 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uAssemble;
      uniform float uWaveAge;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv - vec2(0.5, 0.52);
        float dist = length(p * vec2(1.15, 0.92));

        // Layered sweeping silk nebula aurora ribbons behind the female bust
        float w1 = sin(p.x * 4.2 + uTime * 0.22 + sin(p.y * 3.1 - uTime * 0.14) * 1.4);
        float w2 = cos(p.x * 3.4 - uTime * 0.18 + p.y * 4.5);
        float bandA = exp(-pow((p.y + 0.06 + w1 * 0.12) / 0.24, 2.0));
        float bandB = exp(-pow((p.y - 0.14 + w2 * 0.14) / 0.28, 2.0));

        vec3 base = vec3(0.012, 0.027, 0.071); // #030712
        vec3 cobalt = vec3(0.06, 0.16, 0.48);
        vec3 indigo = vec3(0.18, 0.12, 0.46);
        vec3 violet = vec3(0.38, 0.18, 0.62);
        vec3 warmShimmer = vec3(0.52, 0.34, 0.46);

        float centerGlow = exp(-dist * dist * 3.4);
        float blinkHalo = exp(-pow((dist - uWaveAge * 0.34) / 0.12, 2.0))
                        * smoothstep(1.9, 0.0, uWaveAge)
                        * smoothstep(0.0, 0.04, uWaveAge);

        vec3 col = base;
        col += mix(cobalt, indigo, 0.55) * bandA * 0.28 * centerGlow;
        col += mix(indigo, violet, 0.65) * bandB * 0.22 * centerGlow;
        col += warmShimmer * pow(max(0.0, w1 * w2), 2.0) * 0.10 * centerGlow;
        col += mix(violet, vec3(0.99, 0.90, 0.54), 0.55) * blinkHalo * 0.24;

        float vignette = smoothstep(0.95, 0.22, dist);
        col = mix(base, col, 0.35 + 0.65 * vignette * smoothstep(0.0, 0.7, uAssemble));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    depthWrite: false,
    depthTest: true,
  });
}

function createSoftHaloTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.2, 'rgba(200,180,255,0.55)');
    g.addColorStop(0.48, 'rgba(80,120,255,0.16)');
    g.addColorStop(1, 'rgba(3,7,18,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Luminous 112,000-Particle Ethereal Female AI Hologram:
 *  - Smooth, sleek, completely faceless female bust & head (zero eyes/nose/mouth)
 *  - Iridescent sapphire-blue (#38bdf8) & cosmic-indigo (#4f46e5) translucent Fresnel core
 *  - 68 cascading 3D CatmullRomCurve3 flowing luminous hair strands + 28k hair particle streams
 *  - Glowing cobalt/violet/champagne-gold anatomical energy filaments & sweeping nebula backdrop
 *  - 4.0s cubic-bezier(0.22, 1, 0.36, 1) particle assembly, ±16°/±10° hand-tracking head turn,
 *    2-hand double-pinch zoom, and blink-triggered violet-gold energy ripple wave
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
  const [statusCssHex, setStatusCssHex] = useState('#38bdf8');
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
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(BG_COSMIC_NAVY, 1);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.cursor = 'grab';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(BG_COSMIC_NAVY);

    const initialW = Math.max(container.clientWidth, 1);
    const initialH = Math.max(container.clientHeight, 1);
    renderer.setSize(initialW, initialH, false);

    const camera = new THREE.PerspectiveCamera(38, initialW / initialH, 0.1, 60);
    camera.position.set(0, 0.14, 4.45);

    const MIN_ZOOM = 2.0;
    const MAX_ZOOM = 9.0;
    let targetZoom = 4.45;
    let currentZoom = 4.45;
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
        targetDragYaw = clamp(targetDragYaw + dx * 0.006, -0.78, 0.78);
        targetDragPitch = clamp(targetDragPitch + dy * 0.004, -0.32, 0.32);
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

    // Post-processing bloom only on hardware GPUs (skip on software WebGL)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      try {
        composer = new EffectComposer(renderer);
        composer.addPass(new RenderPass(scene, camera));
        bloomPass = new UnrealBloomPass(
          new THREE.Vector2(initialW, initialH),
          0.52,
          0.42,
          0.26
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

    const softHaloTex = track(createSoftHaloTexture());

    // Sweeping ambient nebula backdrop plane (`#030712` + aurora waves)
    const nebulaMat = track(createNebulaBackdropMaterial());
    const nebulaGeo = track(new THREE.PlaneGeometry(18, 11));
    const nebulaPlane = new THREE.Mesh(nebulaGeo, nebulaMat);
    nebulaPlane.position.set(0, 0.25, -4.6);
    nebulaPlane.renderOrder = -10;
    scene.add(nebulaPlane);

    // Subtle soft atmospheric aura halo sprites behind head & shoulders
    const auraBackMat = track(
      new THREE.SpriteMaterial({
        map: softHaloTex,
        color: COL_INDIGO,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const auraBack = new THREE.Sprite(auraBackMat);
    auraBack.position.set(0, 0.45, -1.2);
    auraBack.scale.set(3.9, 4.2, 1);
    scene.add(auraBack);

    // =========================================================================
    // ETHEREAL 112,000-PARTICLE FEMALE AI HOLOGRAM
    // =========================================================================
    const bustGroup = new THREE.Group();
    bustGroup.position.set(0, -0.06, 0);
    scene.add(bustGroup);

    const torsoGroup = new THREE.Group();
    bustGroup.add(torsoGroup);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, HEAD_PIVOT_Y, 0);
    bustGroup.add(headGroup);

    // 1. Translucent Iridescent Sapphire/Indigo Faceless Core Meshes
    const torsoCoreMat = track(createCoreGlassMaterial(false, FACE_WAVE_ORIGIN_TORSO));
    const torsoCoreGeo = track(buildSmoothLoftGeometry(40, 56, -1.66, 0.28, sampleFemaleTorso, 0.972));
    const torsoCoreMesh = new THREE.Mesh(torsoCoreGeo, torsoCoreMat);
    torsoCoreMesh.renderOrder = 1;
    torsoGroup.add(torsoCoreMesh);

    const headCoreMat = track(createCoreGlassMaterial(true, FACE_WAVE_ORIGIN_HEAD));
    const headCoreGeo = track(buildSmoothLoftGeometry(44, 60, 0.005, 1.18, sampleFemaleHead, 0.978));
    const headCoreMesh = new THREE.Mesh(headCoreGeo, headCoreMat);
    headCoreMesh.renderOrder = 2;
    headGroup.add(headCoreMesh);

    // 2. Ultra-fine Pinpoint Surface Micro-Particles (36k head + 42k torso = 78k)
    const torsoPointMat = track(
      createPinpointParticleMaterial({
        waveOrigin: FACE_WAVE_ORIGIN_TORSO,
        baseSize: 0.011,
        opacity: 0.68,
      })
    );
    const torsoPointsGeo = track(
      buildSurfaceParticlesGeometry(TORSO_PARTICLE_COUNT, -1.68, 0.29, sampleFemaleTorso, false)
    );
    const torsoPoints = new THREE.Points(torsoPointsGeo, torsoPointMat);
    torsoPoints.frustumCulled = false;
    torsoPoints.renderOrder = 3;
    torsoGroup.add(torsoPoints);

    const headPointMat = track(
      createPinpointParticleMaterial({
        waveOrigin: FACE_WAVE_ORIGIN_HEAD,
        baseSize: 0.011,
        opacity: 0.74,
      })
    );
    const headPointsGeo = track(
      buildSurfaceParticlesGeometry(HEAD_PARTICLE_COUNT, 0.004, 1.18, sampleFemaleHead, true)
    );
    const headPoints = new THREE.Points(headPointsGeo, headPointMat);
    headPoints.frustumCulled = false;
    headPoints.renderOrder = 4;
    headGroup.add(headPoints);

    // 3. Long Flowing Luminous Hair Strands (68 CatmullRomCurve3 ribbons + 28k particles)
    const headHair = buildFlowingHairLayer({
      strandCount: HAIR_HEAD_STRAND_COUNT,
      particleCount: Math.floor(HAIR_PARTICLE_COUNT * 0.6),
      pointsPerStrand: 36,
      inHeadSpace: true,
      layerSeed: 1.7,
    });
    track(headHair.lineGeo);
    track(headHair.particleGeo);

    const headHairLineMat = track(
      createFilamentLineMaterial({
        waveOrigin: FACE_WAVE_ORIGIN_HEAD,
        opacity: 0.44,
        hairSwayStrength: 0.055,
        isHair: true,
      })
    );
    const headHairPointMat = track(
      createPinpointParticleMaterial({
        waveOrigin: FACE_WAVE_ORIGIN_HEAD,
        baseSize: 0.011,
        opacity: 0.64,
        hairSwayStrength: 0.055,
      })
    );
    const headHairLines = new THREE.LineSegments(headHair.lineGeo, headHairLineMat);
    headHairLines.frustumCulled = false;
    headHairLines.renderOrder = 5;
    headGroup.add(headHairLines);

    const headHairPoints = new THREE.Points(headHair.particleGeo, headHairPointMat);
    headHairPoints.frustumCulled = false;
    headHairPoints.renderOrder = 5;
    headGroup.add(headHairPoints);

    const backHair = buildFlowingHairLayer({
      strandCount: HAIR_FLOW_STRAND_COUNT,
      particleCount: HAIR_PARTICLE_COUNT - Math.floor(HAIR_PARTICLE_COUNT * 0.6),
      pointsPerStrand: 40,
      inHeadSpace: false,
      layerSeed: 8.3,
    });
    track(backHair.lineGeo);
    track(backHair.particleGeo);

    const backHairLineMat = track(
      createFilamentLineMaterial({
        waveOrigin: FACE_WAVE_ORIGIN_TORSO,
        opacity: 0.36,
        hairSwayStrength: 0.088,
        isHair: true,
      })
    );
    const backHairPointMat = track(
      createPinpointParticleMaterial({
        waveOrigin: FACE_WAVE_ORIGIN_TORSO,
        baseSize: 0.011,
        opacity: 0.56,
        hairSwayStrength: 0.088,
      })
    );
    const backHairLines = new THREE.LineSegments(backHair.lineGeo, backHairLineMat);
    backHairLines.frustumCulled = false;
    backHairLines.renderOrder = 2;
    torsoGroup.add(backHairLines);

    const backHairPoints = new THREE.Points(backHair.particleGeo, backHairPointMat);
    backHairPoints.frustumCulled = false;
    backHairPoints.renderOrder = 2;
    torsoGroup.add(backHairPoints);

    // 4. Glowing Anatomical Energy Filaments (jawline, neck tendons, clavicles, shoulders, torso)
    const headFilamentGeo = track(buildEnergyFilamentsGeometry(true));
    const headFilamentMat = track(
      createFilamentLineMaterial({
        waveOrigin: FACE_WAVE_ORIGIN_HEAD,
        opacity: 0.72,
      })
    );
    const headFilaments = new THREE.LineSegments(headFilamentGeo, headFilamentMat);
    headFilaments.renderOrder = 6;
    headGroup.add(headFilaments);

    const torsoFilamentGeo = track(buildEnergyFilamentsGeometry(false));
    const torsoFilamentMat = track(
      createFilamentLineMaterial({
        waveOrigin: FACE_WAVE_ORIGIN_TORSO,
        opacity: 0.66,
      })
    );
    const torsoFilaments = new THREE.LineSegments(torsoFilamentGeo, torsoFilamentMat);
    torsoFilaments.renderOrder = 5;
    torsoGroup.add(torsoFilaments);

    // 5. Ambient Orbiting Stardust Mist (6,000 fine particles)
    const mistGeo = track(buildAmbientMistGeometry(AMBIENT_MIST_COUNT));
    const mistMat = track(
      createPinpointParticleMaterial({
        waveOrigin: FACE_WAVE_ORIGIN_TORSO,
        baseSize: 0.011,
        opacity: 0.42,
        isMist: true,
      })
    );
    const mistPoints = new THREE.Points(mistGeo, mistMat);
    mistPoints.frustumCulled = false;
    mistPoints.renderOrder = 1;
    scene.add(mistPoints);

    // Subtle soft violet-white inner specular glow behind the smooth faceless visage
    const visageGlowMat = track(
      new THREE.SpriteMaterial({
        map: softHaloTex,
        color: COL_VISAGE_SHEEN,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const visageGlow = new THREE.Sprite(visageGlowMat);
    visageGlow.position.set(0, 0.56, 0.22);
    visageGlow.scale.set(0.76, 0.92, 1);
    headGroup.add(visageGlow);

    // Subtle champagne-rose clavicle luminous glint
    const clavicleGlowMat = track(
      new THREE.SpriteMaterial({
        map: softHaloTex,
        color: COL_CHAMPAGNE,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const clavicleGlow = new THREE.Sprite(clavicleGlowMat);
    clavicleGlow.position.set(0, -0.49, 0.24);
    clavicleGlow.scale.set(0.42, 0.22, 1);
    torsoGroup.add(clavicleGlow);

    const allShaderMats = [
      torsoCoreMat,
      headCoreMat,
      torsoPointMat,
      headPointMat,
      headHairLineMat,
      headHairPointMat,
      backHairLineMat,
      backHairPointMat,
      headFilamentMat,
      torsoFilamentMat,
      mistMat,
      nebulaMat,
    ];
    const allPixelRatioMats = [
      torsoPointMat,
      headPointMat,
      headHairPointMat,
      backHairPointMat,
      mistMat,
    ];
    const allTintedMats = [
      torsoCoreMat,
      headCoreMat,
      torsoPointMat,
      headPointMat,
      headHairLineMat,
      headHairPointMat,
      backHairLineMat,
      backHairPointMat,
      headFilamentMat,
      torsoFilamentMat,
      mistMat,
    ];

    let smoothHeadYaw = 0;
    let smoothHeadPitch = 0;
    let statusShown = false;
    let assemblyDone = false;
    let lastCssReported = '#38bdf8';

    // Blink-triggered iridescent violet-gold ripple wave state
    let prevBlinkClosed = false;
    let waveAge = 99.0;
    let lastWaveAt = -10.0;

    let frameId = 0;
    let disposed = false;
    const startTime = performance.now();
    let lastTime = startTime;
    let elapsed = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const scheduleNextFrame = () => {
      if (disposed) return;
      if (isSoftwareGl) afterDraw(() => animate(performance.now()));
      else frameId = requestAnimationFrame(animate);
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
    };
    const handleContextRestored = () => {
      if (!disposed) {
        lastTime = performance.now();
        scheduleNextFrame();
      }
    };
    domEl.addEventListener('webglcontextlost', handleContextLost);
    domEl.addEventListener('webglcontextrestored', handleContextRestored);

    const animate = (now: number) => {
      if (disposed) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const totalSec = Math.max(0, (now - startTime) / 1000);
      const activeState = stateRef.current;
      const liveAudio = getUltronAudioLevel();
      const usingLiveAudio =
        activeState === 'speaking' && (isUltronAudioPlaying() || liveAudio > 0.02);

      // A. 4.0-SECOND PARTICLE ASSEMBLY (`cubic-bezier(0.22, 1, 0.36, 1)`)
      const rawAssemble = clamp(totalSec / ASSEMBLE_DURATION_SEC, 0, 1);
      const assemble = cubicBezierEaseOut(rawAssemble);

      if (!assemblyDone && totalSec >= ASSEMBLE_DURATION_SEC) {
        assemblyDone = true;
        setAssembling(false);
      }
      if (!statusShown && totalSec >= 3.2) {
        statusShown = true;
        setStatusLabelVisible(true);
      }

      // B. BLINK-TRIGGERED IRIDESCENT VIOLET-GOLD RIPPLE WAVE FROM CENTER OF FACE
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
        Math.exp(-Math.pow(waveAge / 0.42, 2)) * (waveAge < 1.6 ? 1.0 : 0.0);

      // C. SPEECH / THINKING PULSE
      const speechPulse =
        activeState === 'speaking'
          ? usingLiveAudio
            ? liveAudio * 0.65
            : 0.25 + 0.16 * Math.sin(elapsed * 10.5)
          : activeState === 'thinking'
            ? 0.18 + 0.12 * Math.sin(elapsed * 5.2)
            : 0.06 + 0.04 * Math.sin(elapsed * 1.9);

      for (let i = 0; i < allShaderMats.length; i++) {
        const mat = allShaderMats[i];
        mat.uniforms.uTime.value = elapsed;
        mat.uniforms.uAssemble.value = assemble;
        mat.uniforms.uWaveAge.value = waveAge;
        if (mat.uniforms.uSpeechPulse) {
          mat.uniforms.uSpeechPulse.value = speechPulse;
        }
      }

      // D. ETHEREAL PALETTE WITH SUBTLE REACTIVE THEME BLEND
      const liveTheme = themePropRef.current?.current;
      const isOverride = overrideRef.current !== 'auto';
      const isReactive =
        activeState === 'speaking' || activeState === 'thinking' || activeState === 'listening';

      if (liveTheme && isOverride) {
        _targetTint.copy(liveTheme.primary);
        _tmpSecondary.lerp(liveTheme.secondary, Math.min(1, dt * 4.0));
      } else if (liveTheme && isReactive) {
        _targetTint.copy(_defaultTint).lerp(liveTheme.primary, 0.42);
        _tmpSecondary.lerp(_tmpColor.set(COL_ORCHID), Math.min(1, dt * 3.5));
      } else {
        _targetTint.copy(_defaultTint);
        _tmpSecondary.lerp(_tmpColor.set(COL_ORCHID), Math.min(1, dt * 3.5));
      }

      _tmpPrimary.lerp(_targetTint, Math.min(1, dt * 4.2));
      for (let i = 0; i < allTintedMats.length; i++) {
        const u = allTintedMats[i].uniforms;
        if (u.uTint) u.uTint.value.copy(_tmpPrimary);
        if (u.uSecondaryTint) u.uSecondaryTint.value.copy(_tmpSecondary);
      }

      const cssNow = isOverride ? liveTheme?.cssHex ?? '#38bdf8' : '#38bdf8';
      if (cssNow !== lastCssReported) {
        lastCssReported = cssNow;
        setStatusCssHex(cssNow);
      }

      // Soft atmospheric sprites
      const glowReveal = smoothstep(0.35, 1.0, rawAssemble);
      auraBackMat.opacity = glowReveal * (0.28 + wavePulseBoost * 0.14 + speechPulse * 0.12);
      visageGlowMat.opacity = glowReveal * clamp(0.18 + speechPulse * 0.16 + wavePulseBoost * 0.28, 0.08, 0.56);
      visageGlow.scale.set(
        0.76 + wavePulseBoost * 0.24,
        0.92 + wavePulseBoost * 0.22,
        1
      );
      clavicleGlowMat.opacity = glowReveal * clamp(0.24 + speechPulse * 0.18 + wavePulseBoost * 0.22, 0.10, 0.55);
      auraBackMat.color.copy(_tmpPrimary).lerp(_tmpGold, wavePulseBoost * 0.25);

      // E. HAND-TRACKING GENTLE HEAD TURN (±16° YAW, ±10° PITCH) & 2-HAND DOUBLE-PINCH ZOOM
      const hand = handPropRef.current?.current;
      const handDriving = Boolean(hand && hand.active && !isDragging && !ambientRef.current);

      let desiredYaw = Math.sin(elapsed * 0.36) * 0.055;
      let desiredPitch = Math.sin(elapsed * 0.50) * 0.025;

      if (handDriving && hand) {
        if (hand.handCount === 1) {
          desiredYaw = clamp(hand.handX * MAX_HAND_YAW_RAD, -MAX_HAND_YAW_RAD, MAX_HAND_YAW_RAD);
          desiredPitch = clamp(hand.handY * MAX_HAND_PITCH_RAD, -MAX_HAND_PITCH_RAD, MAX_HAND_PITCH_RAD);
          lastDoublePinchDist = null;
        } else if (hand.handCount === 2 && hand.isDoublePinchZoom) {
          if (lastDoublePinchDist !== null) {
            const distDelta = hand.doublePinchDistance - lastDoublePinchDist;
            targetZoom = clamp(targetZoom - distDelta * 18.0, MIN_ZOOM, MAX_ZOOM);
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

      smoothHeadYaw = THREE.MathUtils.damp(smoothHeadYaw, desiredYaw, 5.2, dt);
      smoothHeadPitch = THREE.MathUtils.damp(smoothHeadPitch, desiredPitch, 5.2, dt);

      headGroup.rotation.y = smoothHeadYaw;
      headGroup.rotation.x = smoothHeadPitch;

      dragYaw = THREE.MathUtils.damp(dragYaw, targetDragYaw, 6.5, dt);
      dragPitch = THREE.MathUtils.damp(dragPitch, targetDragPitch, 6.5, dt);

      bustGroup.rotation.y = dragYaw + smoothHeadYaw * 0.18;
      bustGroup.rotation.x = dragPitch;
      bustGroup.position.y = -0.06 + Math.sin(elapsed * 0.95) * 0.024;

      if (bloomPass) {
        const targetBloom =
          (activeState === 'speaking' ? 0.60 : activeState === 'thinking' ? 0.55 : 0.48) +
          wavePulseBoost * 0.18;
        bloomPass.strength = THREE.MathUtils.damp(bloomPass.strength, targetBloom, 4.2, dt);
      }

      currentZoom = THREE.MathUtils.damp(currentZoom, targetZoom, 7.5, dt);
      camera.position.z = currentZoom;

      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      scheduleNextFrame();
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
      const pr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      for (let i = 0; i < allPixelRatioMats.length; i++) {
        allPixelRatioMats[i].uniforms.uPixelRatio.value = pr;
      }
    });
    resizeObserver.observe(container);

    scheduleNextFrame();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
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
      className={`absolute inset-0 bg-[#030712] overflow-hidden z-0 transition-opacity duration-700 ease-in-out ${
        ambient ? 'pointer-events-none' : 'pointer-events-auto'
      } ${className}`}
      style={{ opacity: ambient ? 0.16 : 1 }}
      aria-label={
        ambient
          ? undefined
          : 'Interactive luminous ethereal female AI hologram sculpted from 112,000 fine particles, flowing hair ribbons, energy filaments, and blink-triggered ripple waves'
      }
      aria-hidden={ambient}
    >
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Subtle static assembly status caption (0.0s -> 4.0s) */}
      {!ambient && assembling && (
        <div className="pointer-events-none select-none absolute bottom-12 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
          <span
            className="text-[10px] font-mono font-semibold tracking-[0.26em] uppercase"
            style={{ color: statusCssHex, textShadow: `0 0 12px ${statusCssHex}` }}
          >
            ASSEMBLING ETHEREAL FORM...
          </span>
        </div>
      )}

      {/* Subtle static status readout beside the luminous silhouette */}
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
            <span className="text-[8px] tracking-[0.18em] uppercase text-violet-200/55 mt-0.5">
              ETHEREAL AI FORM
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
