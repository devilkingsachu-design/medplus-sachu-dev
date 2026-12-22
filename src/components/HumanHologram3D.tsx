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

// Pure pitch-black stage & vivid bioluminescent jewel-tone particle palette
const BG_PURE_BLACK = 0x000000;
const COL_ELECTRIC_BLUE = 0x38bdf8;
const COL_ULTRAVIOLET = 0xa855f7;

// 4.0-second base-to-human particle assembly duration
const ASSEMBLE_DURATION_SEC = 4.0;

// Anatomical pivot (base of head / upper cervical joint)
const HEAD_PIVOT_Y = 0.24;

// Hand-tracking gentle head turn bounds (±16° yaw, ±10° pitch)
const MAX_HAND_YAW_RAD = THREE.MathUtils.degToRad(16);
const MAX_HAND_PITCH_RAD = THREE.MathUtils.degToRad(10);

// Center-of-face blink wave origins (head-local and torso-local aligned)
const FACE_WAVE_ORIGIN_HEAD = new THREE.Vector3(0.0, 0.56, 0.39);
const FACE_WAVE_ORIGIN_TORSO = new THREE.Vector3(0.0, HEAD_PIVOT_Y + 0.56, 0.39);

// 324,000 total pure THREE.Points micro-particles (zero solid meshes, zero lines, zero sprites)
const HEAD_PARTICLE_COUNT = 102000;   // 25% luminous interior volume (25.5k) + 75% outer shell (76.5k)
const TORSO_PARTICLE_COUNT = 120000;  // 25% luminous interior volume (30k) + 75% outer shell (90k)
const HAIR_PARTICLE_COUNT = 90000;    // cascading flowing hair streams strictly as micro-particles
const AMBIENT_MIST_COUNT = 12000;     // delicate cosmic specks in pure #000000 void

// 96 flowing CatmullRomCurve3 paths used purely to guide streaming hair particles (no lines rendered)
const HAIR_HEAD_STRAND_COUNT = 56;
const HAIR_FLOW_STRAND_COUNT = 40;

// Pre-allocated math helpers for zero GC inside render loop
const _tmpColor = new THREE.Color();
const _tmpPrimary = new THREE.Color(COL_ELECTRIC_BLUE);
const _tmpSecondary = new THREE.Color(COL_ULTRAVIOLET);
const _targetTint = new THREE.Color(COL_ELECTRIC_BLUE);
const _defaultTint = new THREE.Color(COL_ELECTRIC_BLUE);

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Deterministic pseudo-random helper for balanced, symmetric hair stream sculpting. */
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
 * Evaluates a point on the sleek, graceful, completely faceless female head contour
 * in head-local coordinates (`hy` in [0.0, 1.18]; `theta = 0` is smooth front visage `+Z`).
 * Zero eyes, zero eye sockets, zero nose ridge, zero mouth crease.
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

  // Subtle cheekbone fullness for unmistakably feminine, serene sculpture (100% faceless)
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

  // Gentle occipital fullness at the back of the head for a graceful side profile
  const occiput =
    smoothstep(0.30, 0.65, hy) *
    (1 - smoothstep(0.84, 1.12, hy)) *
    smoothstep(-0.15, -0.85, cosT);
  const backDelta = occiput * 0.052;

  const zPoise = smoothstep(0.18, 0.95, hy) * 0.022;
  const jawNarrow = hy < 0.30 && cosT > 0.15 ? 0.90 + 0.10 * smoothstep(0.0, 0.30, hy) : 1.0;

  const x = sinT * Math.max(0.004, rx) * jawNarrow;
  const z = cosT * Math.max(0.004, rz) + zShift + zPoise - backDelta * Math.abs(cosT);

  out.set(x, hy, z);
}

/**
 * Evaluates a point on the graceful feminine neck, delicate clavicles, sloped shoulders,
 * and upper torso contour (`y` from -1.68 = fading lower bust to 0.30 = upper cervical merge).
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
    rz += scm * 0.015;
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
    rz += clav * 0.042;

    // Subtle suprasternal hollow notch right between the collarbones
    const notch =
      Math.exp(-Math.pow((y + 0.47) / 0.048, 2)) *
      Math.exp(-Math.pow(absT / 0.16, 2)) *
      smoothstep(0.2, 0.8, cosT);
    rz -= notch * 0.024;
  } else {
    // Rounded deltoid shoulders tapering down into elegant upper torso / bust contour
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

  const slopeY =
    y < -0.44 && y > -0.96
      ? -Math.pow(Math.abs(sinT), 2.2) * 0.085 * smoothstep(-0.42, -0.72, y)
      : 0;

  out.set(sinT * rx, y + slopeY, cosT * rz + zShift);
}

/**
 * Estimates smooth outward surface normal via finite differences for pure-particle Fresnel density shading.
 */
function sampleSurfaceNormal(
  y: number,
  theta: number,
  yMin: number,
  yMax: number,
  sampler: (y: number, theta: number, out: THREE.Vector3) => void,
  centerPt: THREE.Vector3,
  pTheta: THREE.Vector3,
  pY: THREE.Vector3,
  tTheta: THREE.Vector3,
  tY: THREE.Vector3,
  outNormal: THREE.Vector3
): void {
  const dT = 0.018;
  const dY = 0.01;
  sampler(y, theta + dT, pTheta);
  sampler(clamp(y + dY, yMin, yMax), theta, pY);
  tTheta.subVectors(pTheta, centerPt);
  tY.subVectors(pY, centerPt);
  // Cross product (dTheta × dY) points strictly outward for (sin(t), y, cos(t))
  outNormal.crossVectors(tTheta, tY);
  if (outNormal.lengthSq() < 1e-10) {
    outNormal.set(Math.sin(theta), 0.15, Math.cos(theta));
  }
  outNormal.normalize();
}

/**
 * Generates ultra-fine pure micro-particles using an **inside-to-outside radial density gradient**
 * (Fresnel shell concentration):
 *   - 25% interior volume particles: sparse, dim (`opacity ~ 0.15`), deep sapphire-indigo (`#3730a3`)
 *   - 75% outer surface shell particles: tightly packed on outer surface (`r in [0.976, 1.005]`),
 *     defining the entire human silhouette naturally from pure particle density with zero solid meshes
 *     and zero drawn outline borders.
 */
function buildVolumeAndShellParticlesGeometry(
  count: number,
  yMin: number,
  yMax: number,
  sampler: (y: number, theta: number, out: THREE.Vector3) => void,
  isHead: boolean
): THREE.BufferGeometry {
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const startPositions = new Float32Array(count * 3);
  const delays = new Float32Array(count);
  const colorMix = new Float32Array(count * 3); // x: shell-blue, y: ultraviolet, z: champagne-gold
  const intensities = new Float32Array(count);
  const shellFlags = new Float32Array(count);   // 0 = dim interior volume, 1 = dense outer shell
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);

  const p = new THREE.Vector3();
  const pT = new THREE.Vector3();
  const pY = new THREE.Vector3();
  const tT = new THREE.Vector3();
  const tY = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const worldYOffset = isHead ? HEAD_PIVOT_Y : 0;

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    // Exactly 75% outer surface shell, 25% sparse dim interior volume
    const isOuterShell = Math.random() < 0.75;
    const rSel = Math.random();

    let v = Math.random();
    let theta = (Math.random() - 0.5) * Math.PI * 2;

    if (isOuterShell) {
      if (isHead) {
        if (rSel < 0.16) {
          // Graceful jawline & chin density emphasis (symmetric left & right)
          v = 0.05 + Math.random() * 0.36;
          const side = i % 2 === 0 ? 1 : -1;
          theta = side * (0.20 + Math.random() * 1.15);
        } else if (rSel < 0.34) {
          // Smooth, evenly distributed faceless visage density (no asymmetry, zero hotspot)
          v = 0.14 + Math.random() * 0.68;
          theta = (Math.random() - 0.5) * 1.9;
        }
      } else {
        if (rSel < 0.18) {
          // Delicate collarbones / clavicles natural density highlight
          v = 0.57 + Math.random() * 0.09;
          const side = i % 2 === 0 ? 1 : -1;
          theta = side * (0.12 + Math.random() * 1.08);
        } else if (rSel < 0.33) {
          // Slender neck contour & sternocleidomastoid density
          v = 0.70 + Math.random() * 0.28;
          theta = (Math.random() - 0.5) * 2.15;
        } else if (rSel < 0.43) {
          // Sloped feminine shoulder contour emphasis
          v = 0.46 + Math.random() * 0.20;
          const side = i % 2 === 0 ? 1 : -1;
          theta = side * (0.95 + Math.random() * 0.90);
        }
      }
    }

    const y = yMin + v * (yMax - yMin);
    sampler(y, theta, p);
    sampleSurfaceNormal(y, theta, yMin, yMax, sampler, p, pT, pY, tT, tY, nrm);

    // Axis centerline inside the head/torso for radial inside-to-outside distribution
    const axisZ = isHead ? 0.025 : -0.055;
    let radialScale = 1.0;
    let jitter = 0.004;

    if (isOuterShell) {
      // Tightly concentrated outer Fresnel surface shell
      radialScale = 0.976 + Math.random() * 0.029;
      jitter = isHead ? 0.0042 : 0.0065;
    } else {
      // Sparse dim interior volume filling smoothly inward toward centerline
      radialScale = 0.16 + Math.pow(Math.random(), 0.58) * 0.78;
      jitter = isHead ? 0.012 : 0.018;
    }

    const px = p.x * radialScale + (Math.random() - 0.5) * jitter;
    const py = p.y + (Math.random() - 0.5) * jitter * (isOuterShell ? 0.8 : 1.3);
    const pz = axisZ + (p.z - axisZ) * radialScale + (Math.random() - 0.5) * jitter;

    positions[i3] = px;
    positions[i3 + 1] = py;
    positions[i3 + 2] = pz;

    normals[i3] = nrm.x;
    normals[i3 + 1] = nrm.y;
    normals[i3 + 2] = nrm.z;

    // 4.0-second base-to-human formation: particles rise from a serene circular cosmic base below
    const baseAngle = Math.random() * Math.PI * 2;
    const baseRadius = 0.25 + Math.pow(Math.random(), 0.7) * 1.45;
    startPositions[i3] = Math.cos(baseAngle) * baseRadius;
    startPositions[i3 + 1] = -1.78 - Math.random() * 0.45 - worldYOffset;
    startPositions[i3 + 2] = Math.sin(baseAngle) * baseRadius * 0.72;

    // Bottom torso rises first (0.0), sweeping smoothly upward to crown (0.48)
    const worldYNorm = clamp((y + worldYOffset + 1.68) / 3.10, 0, 1);
    delays[i] = worldYNorm * 0.44 + Math.random() * 0.06;

    shellFlags[i] = isOuterShell ? 1.0 : 0.0;

    const absSinT = Math.abs(Math.sin(theta));
    const cosT = Math.cos(theta);
    const edgeBand = smoothstep(0.45, 0.96, absSinT);
    const bottomFade = isHead ? 1.0 : smoothstep(0.0, 0.22, v);

    if (isOuterShell) {
      // Check organic delicate champagne-gold zones: clavicles, neck contours, jawline & temple rim
      const onClavicle =
        !isHead &&
        Math.abs(y - (-0.49 + Math.pow(Math.abs(theta) - 0.2, 2) * 0.045)) < 0.048 &&
        Math.abs(theta) > 0.14 &&
        Math.abs(theta) < 1.24 &&
        cosT > 0.2;
      const onNeckContour =
        !isHead &&
        y > -0.45 &&
        y < 0.24 &&
        Math.abs(Math.abs(theta) - (0.36 + (1 - clamp((y + 0.22) / 0.52, 0, 1)) * 0.22)) < 0.14 &&
        cosT > 0.05;
      const onJawRim =
        isHead &&
        y > 0.02 &&
        y < 0.48 &&
        edgeBand > 0.48;
      const onShoulderCrest =
        !isHead &&
        y > -0.78 &&
        y < -0.44 &&
        absSinT > 0.74;

      const goldChance = onClavicle
        ? 0.52
        : onNeckContour
          ? 0.28
          : onJawRim
            ? 0.26
            : onShoulderCrest
              ? 0.22
              : edgeBand > 0.78
                ? 0.11
                : 0.03;
      const isGold = Math.random() < goldChance;

      colorMix[i3] = isGold ? 0.14 : 0.38 + edgeBand * 0.54 + Math.random() * 0.14;
      colorMix[i3 + 1] = clamp(0.36 + edgeBand * 0.52 + Math.random() * 0.24, 0, 1);
      colorMix[i3 + 2] = isGold ? 0.78 + Math.random() * 0.22 : 0.0;

      // Balanced per-particle energy for 324k additive points so silhouette gleams richly without white blowout
      intensities[i] = (0.20 + Math.random() * 0.18) * bottomFade;
      sizes[i] = isGold ? 1.24 : 0.80 + Math.random() * 0.46;
    } else {
      // Luminous interior volume & face core: electric sapphire-blue & rich cosmic violet
      colorMix[i3] = 0.25 + Math.random() * 0.55;
      colorMix[i3 + 1] = 0.30 + Math.random() * 0.55;
      colorMix[i3 + 2] = 0.0;
      intensities[i] = (0.14 + Math.random() * 0.10) * bottomFade;
      sizes[i] = 0.82 + Math.random() * 0.42;
    }

    seeds[i] = Math.random() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aNormal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('aStartPos', new THREE.BufferAttribute(startPositions, 3));
  geo.setAttribute('aDelay', new THREE.BufferAttribute(delays, 1));
  geo.setAttribute('aColorMix', new THREE.BufferAttribute(colorMix, 3));
  geo.setAttribute('aIntensity', new THREE.BufferAttribute(intensities, 1));
  geo.setAttribute('aShellFlag', new THREE.BufferAttribute(shellFlags, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  return geo;
}

/**
 * Generates pure `THREE.Points` cascading hair streams guided by 76 `THREE.CatmullRomCurve3`
 * curves parting softly at the crown and flowing past her temples, neck, and shoulders.
 * Strictly zero LineSegments / tubes — silky organic flow built purely from micro-particles.
 */
function buildFlowingHairParticlesGeometry(params: {
  strandCount: number;
  particleCount: number;
  inHeadSpace: boolean;
  layerSeed: number;
}): THREE.BufferGeometry {
  const { strandCount, particleCount, inHeadSpace, layerSeed } = params;
  const curves: Array<{ curve: THREE.CatmullRomCurve3; seed: number; colorTone: number }> = [];
  const yOffset = inHeadSpace ? 0 : HEAD_PIVOT_Y;
  const headPt = new THREE.Vector3();

  for (let s = 0; s < strandCount; s++) {
    const r0 = hash1(s * 7.3 + layerSeed);
    const r1 = hash1(s * 13.7 + layerSeed);
    const r2 = hash1(s * 29.1 + layerSeed);
    const r3 = hash1(s * 43.9 + layerSeed);

    const side = s % 2 === 0 ? 1 : -1;
    const partOffset = (0.018 + Math.pow(r0, 1.35) * 0.24) * side;
    const crownStartAngle = side * (0.28 + r1 * (inHeadSpace ? 2.15 : 2.65));
    const startY = 1.13 - Math.pow(r0, 1.6) * 0.14;

    const lengthFactor = inHeadSpace ? 0.85 + r2 * 0.65 : 1.0 + r2 * 0.75;
    const strandSpanY = (inHeadSpace ? 1.55 : 2.02) * lengthFactor;
    const flareOut = (inHeadSpace ? 0.42 : 0.66) + r3 * 0.34;
    const waveFreq = 2.0 + r1 * 1.4;
    const wavePhase = r2 * Math.PI * 2;

    const controlPts: THREE.Vector3[] = [];
    const ctrlCount = 7;

    for (let k = 0; k < ctrlCount; k++) {
      const t = k / (ctrlCount - 1);
      if (k === 0) {
        controlPts.push(new THREE.Vector3(partOffset * 0.55, startY + yOffset, 0.08 - r1 * 0.16));
      } else if (k === 1) {
        const hy = clamp(startY - 0.18, 0.2, 1.14);
        sampleFemaleHead(hy, crownStartAngle * 0.92, headPt);
        controlPts.push(
          new THREE.Vector3(
            headPt.x * 1.05 + side * 0.025,
            hy + yOffset,
            headPt.z * 1.05 - 0.02
          )
        );
      } else {
        const cascadeT = (t - 0.18) / 0.82;
        const dropY = startY - 0.18 - cascadeT * strandSpanY;
        const templeWave =
          Math.sin(cascadeT * waveFreq * Math.PI + wavePhase) * (0.045 + cascadeT * 0.11);
        const shoulderBillow = smoothstep(0.28, 0.85, cascadeT) * flareOut;
        const sweepBack = inHeadSpace
          ? -0.06 - cascadeT * (0.34 + r3 * 0.22)
          : -0.14 - cascadeT * (0.58 + r1 * 0.26);

        const baseX =
          side *
          (0.34 +
            Math.pow(Math.abs(Math.sin(crownStartAngle)), 0.72) * 0.16 +
            shoulderBillow * (0.55 + r0 * 0.55));
        const x = baseX + templeWave + (inHeadSpace ? 0 : side * cascadeT * 0.18);
        const z =
          Math.cos(crownStartAngle) * 0.24 * (1 - cascadeT * 0.55) +
          sweepBack +
          Math.cos(cascadeT * waveFreq * Math.PI + wavePhase * 0.7) * (0.035 + cascadeT * 0.07);

        controlPts.push(new THREE.Vector3(x, dropY + yOffset, z));
      }
    }

    curves.push({
      curve: new THREE.CatmullRomCurve3(controlPts, false, 'centripetal', 0.5),
      seed: r0 * Math.PI * 2 + layerSeed,
      colorTone: r3,
    });
  }

  const pPos = new Float32Array(particleCount * 3);
  const pNormals = new Float32Array(particleCount * 3);
  const pStarts = new Float32Array(particleCount * 3);
  const pDelays = new Float32Array(particleCount);
  const pColorMix = new Float32Array(particleCount * 3);
  const pInts = new Float32Array(particleCount);
  const pShellFlags = new Float32Array(particleCount);
  const pSeeds = new Float32Array(particleCount);
  const pSizes = new Float32Array(particleCount);

  const curvePt = new THREE.Vector3();
  const worldYOffset = inHeadSpace ? HEAD_PIVOT_Y : 0;

  for (let i = 0; i < particleCount; i++) {
    const i3 = i * 3;
    const entry = curves[i % curves.length];
    const along = Math.pow(Math.random(), 0.9);
    entry.curve.getPoint(along, curvePt);

    // Gaussian-like silky micro-spread along each flowing hair stream (tighter near crown, wispy at tips)
    const spread = 0.008 + along * 0.064;
    const r = Math.pow(Math.random(), 1.35) * spread;
    const phi = Math.random() * Math.PI * 2;
    const px = curvePt.x + Math.cos(phi) * r;
    const py = curvePt.y + (Math.random() - 0.5) * spread * 0.45;
    const pz = curvePt.z + Math.sin(phi) * r;

    pPos[i3] = px;
    pPos[i3 + 1] = py;
    pPos[i3 + 2] = pz;

    // Outward radial normal relative to head centerline so hair silhouette shimmers gently
    const nLen = Math.hypot(px, pz) || 1;
    pNormals[i3] = px / nLen;
    pNormals[i3 + 1] = 0.14;
    pNormals[i3 + 2] = pz / nLen;

    // Base-to-human assembly start from circular cosmic ring below
    const baseAngle = Math.random() * Math.PI * 2;
    const baseRad = 0.45 + Math.random() * 1.35;
    pStarts[i3] = Math.cos(baseAngle) * baseRad;
    pStarts[i3 + 1] = -1.85 - Math.random() * 0.4 - worldYOffset;
    pStarts[i3 + 2] = Math.sin(baseAngle) * baseRad * 0.7;

    const worldYNorm = clamp((py + worldYOffset + 1.68) / 3.10, 0, 1);
    pDelays[i] = 0.12 + worldYNorm * 0.36 + along * 0.06;

    // 75% bright outer strand highlights, 25% softer recessed depth wisps
    const isOuterWisp = Math.random() < 0.75;
    pShellFlags[i] = isOuterWisp ? 1.0 : 0.0;

    const isGold =
      isOuterWisp && (entry.colorTone > 0.68 || (along > 0.12 && along < 0.85 && Math.random() < 0.16));
    pColorMix[i3] = isGold ? 0.14 : 0.40 + Math.random() * 0.55;
    pColorMix[i3 + 1] = clamp(0.38 + entry.colorTone * 0.52 + along * 0.18, 0, 1);
    pColorMix[i3 + 2] = isGold ? 0.72 + Math.random() * 0.28 : 0.0;

    // Fade tips organically into pure pitch-black void
    const tipFade = 1.0 - smoothstep(0.64, 1.0, along);
    const rootFade = smoothstep(0.0, 0.06, along);
    pInts[i] =
      (isOuterWisp ? 0.22 + Math.random() * 0.22 : 0.12 + Math.random() * 0.09) *
      tipFade *
      (0.45 + rootFade * 0.55);
    pSeeds[i] = entry.seed + Math.random() * 0.7;
    pSizes[i] = isGold ? 1.28 : 0.76 + Math.random() * 0.56;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  geo.setAttribute('aNormal', new THREE.BufferAttribute(pNormals, 3));
  geo.setAttribute('aStartPos', new THREE.BufferAttribute(pStarts, 3));
  geo.setAttribute('aDelay', new THREE.BufferAttribute(pDelays, 1));
  geo.setAttribute('aColorMix', new THREE.BufferAttribute(pColorMix, 3));
  geo.setAttribute('aIntensity', new THREE.BufferAttribute(pInts, 1));
  geo.setAttribute('aShellFlag', new THREE.BufferAttribute(pShellFlags, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(pSeeds, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(pSizes, 1));
  return geo;
}

/**
 * Generates very sparse, delicate cosmic stardust specks drifting silently in pure `#000000` space.
 */
function buildAmbientMistGeometry(count: number): THREE.BufferGeometry {
  const pos = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const starts = new Float32Array(count * 3);
  const delays = new Float32Array(count);
  const colorMix = new Float32Array(count * 3);
  const ints = new Float32Array(count);
  const shellFlags = new Float32Array(count);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const ang = Math.random() * Math.PI * 2;
    const r = 0.85 + Math.random() * 2.25;
    pos[i3] = Math.cos(ang) * r;
    pos[i3 + 1] = -1.9 + Math.random() * 4.0;
    pos[i3 + 2] = Math.sin(ang) * r * 0.65 - 0.35;

    normals[i3] = Math.cos(ang);
    normals[i3 + 1] = 0;
    normals[i3 + 2] = Math.sin(ang);

    starts[i3] = pos[i3] * 0.65;
    starts[i3 + 1] = -2.0;
    starts[i3 + 2] = pos[i3 + 2] * 0.65;

    delays[i] = 0.15 + Math.random() * 0.45;
    const g = Math.random();
    colorMix[i3] = 0.35 + Math.random() * 0.55;
    colorMix[i3 + 1] = 0.3 + Math.random() * 0.6;
    colorMix[i3 + 2] = g > 0.74 ? 0.86 : 0.0;
    ints[i] = 0.16 + Math.random() * 0.24;
    shellFlags[i] = 1.0;
    seeds[i] = Math.random() * Math.PI * 2;
    sizes[i] = g > 0.88 ? 1.32 : 0.68 + Math.random() * 0.58;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aNormal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('aStartPos', new THREE.BufferAttribute(starts, 3));
  geo.setAttribute('aDelay', new THREE.BufferAttribute(delays, 1));
  geo.setAttribute('aColorMix', new THREE.BufferAttribute(colorMix, 3));
  geo.setAttribute('aIntensity', new THREE.BufferAttribute(ints, 1));
  geo.setAttribute('aShellFlag', new THREE.BufferAttribute(shellFlags, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  return geo;
}

/**
 * Pure `THREE.Points` GPU shader with inside-to-outside Fresnel shell concentration:
 *  - Interior volume (`aShellFlag = 0.0`): dim (`opacity ~ 0.15`), deep sapphire-indigo (`#3730a3`)
 *  - Outer shell (`aShellFlag = 1.0`): smooth, evenly lit deep sapphire-indigo (`#1e1b4b`/`#312e81`)
 *    across the front faceless visage with ZERO white specular glare, organically intensifying into
 *    electric blue (`#38bdf8`), ultraviolet (`#a855f7`), and delicate champagne-gold (`#fde68a`)
 *    along the grazing Fresnel silhouette, collarbones, neck contours, and flowing hair streams.
 */
function createFresnelParticleMaterial(params: {
  waveOrigin: THREE.Vector3;
  baseSize: number;
  opacity: number;
  hairSwayStrength?: number;
  isMist?: boolean;
  isHair?: boolean;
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
      uIsHair: { value: params.isHair ? 1.0 : 0.0 },
      uTint: { value: new THREE.Color(COL_ELECTRIC_BLUE) },
      uSecondaryTint: { value: new THREE.Color(COL_ULTRAVIOLET) },
      uSpeechPulse: { value: 0.0 },
    },
    vertexShader: `
      attribute vec3 aNormal;
      attribute vec3 aStartPos;
      attribute float aDelay;
      attribute vec3 aColorMix;
      attribute float aIntensity;
      attribute float aShellFlag;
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
      uniform float uIsHair;
      uniform float uSpeechPulse;
      varying vec3 vColorMix;
      varying float vAlpha;
      varying float vWave;
      varying float vFresnel;
      varying float vShell;
      varying float vShimmer;

      void main() {
        float localT = clamp((uAssemble - aDelay) / max(0.22, 1.0 - aDelay), 0.0, 1.0);
        float eased = 1.0 - pow(1.0 - localT, 3.0);
        vec3 pos = mix(aStartPos, position, eased);

        // Graceful orbital stream swirl as particles rise from base to human silhouette over 4.0s
        float swirlAmp = sin(eased * 3.14159265) * 0.34;
        pos.x += sin(aSeed + eased * 4.8) * swirlAmp;
        pos.z += cos(aSeed * 1.13 + eased * 4.1) * swirlAmp * 0.72;

        // Gentle zero-gravity flowing wave for hair streams & ambient wisps
        if (uHairSway > 0.001) {
          float fallFactor = clamp((1.05 - position.y) * 0.45, 0.0, 1.0);
          float sway = fallFactor * fallFactor * uHairSway;
          pos.x += sin(uTime * 1.12 + position.y * 1.85 + aSeed) * sway;
          pos.z += cos(uTime * 0.90 + position.y * 1.55 + aSeed * 1.3) * sway * 0.85;
          pos.y += sin(uTime * 0.74 + aSeed) * sway * 0.14;
        } else if (uIsMist > 0.5) {
          pos.y += mod(uTime * 0.09 + aSeed * 0.28, 0.85) - 0.42;
          pos.x += sin(uTime * 0.44 + aSeed) * 0.08;
        } else {
          pos.y += sin(uTime * 1.2 + aSeed) * 0.0025 * eased;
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
        pos += radialDir * waveBand * (uIsMist > 0.5 ? 0.08 : 0.052);

        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPos;
        float dist = max(1.15, -mvPos.z);

        // Pure-particle Fresnel shell factor (symmetric, view-based — zero right-side hotspot glare)
        vec3 nView = normalize(normalMatrix * aNormal);
        vec3 vDir = normalize(-mvPos.xyz);
        float ndv = abs(dot(nView, vDir));
        float fresnel = pow(clamp(1.0 - ndv, 0.0, 1.0), 1.65);

        float twinkle = 0.86 + 0.14 * sin(uTime * 2.6 + aSeed * 4.1);
        // Bright, vivid visibility across BOTH luminous interior volume AND dense outer Fresnel shell
        float shellGain = aShellFlag > 0.5
          ? (uIsHair > 0.5 ? 0.72 + fresnel * 0.56 : (uIsMist > 0.5 ? 0.75 : 0.38 + fresnel * 1.18))
          : 0.44;

        float sizeMul = aSize * (aShellFlag > 0.5 ? (0.90 + fresnel * 0.34) : 0.86)
                      * (1.0 + waveBand * 0.72 + uSpeechPulse * 0.10);
        gl_PointSize = clamp(uPointSize * uPixelRatio * (340.0 / dist) * sizeMul, 1.2, 6.2);

        vColorMix = aColorMix;
        vWave = waveBand;
        vFresnel = fresnel;
        vShell = aShellFlag;
        vShimmer = twinkle;
        vAlpha = aIntensity * shellGain * smoothstep(0.0, 0.22, localT) * twinkle;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      uniform float uIsHair;
      uniform float uIsMist;
      uniform vec3 uTint;
      uniform vec3 uSecondaryTint;
      varying vec3 vColorMix;
      varying float vAlpha;
      varying float vWave;
      varying float vFresnel;
      varying float vShell;
      varying float vShimmer;

      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if (d > 0.5) discard;

        // Crisp luminous bioluminescent spark with velvety halo against pure #000000
        float halo = smoothstep(0.5, 0.04, d);
        float core = pow(halo, 1.9);

        // Luminous Interior Volume & Face Core palette (#3b82f6 / #38bdf8 & #8b5cf6 / #a855f7)
        vec3 sapphireBlue = vec3(0.231, 0.510, 0.965);   // #3b82f6
        vec3 electricBlue = mix(vec3(0.220, 0.741, 0.973), uTint, 0.35);       // #38bdf8
        vec3 cosmicViolet = vec3(0.545, 0.361, 0.965);   // #8b5cf6
        vec3 ultraViolet  = mix(vec3(0.659, 0.333, 0.969), uSecondaryTint, 0.35); // #a855f7

        // Bright Outer Edge & Flowing Hair palette (#60a5fa / #7dd3fc, #c084fc, #fde68a / #fbbf24)
        vec3 brightCyan   = mix(vec3(0.376, 0.647, 0.980), vec3(0.490, 0.827, 0.988), 0.55); // #60a5fa/#7dd3fc
        vec3 neonViolet   = vec3(0.753, 0.518, 0.988);   // #c084fc
        vec3 champagne    = mix(vec3(0.992, 0.902, 0.541), vec3(0.984, 0.749, 0.141), 0.32); // #fde68a/#fbbf24

        vec3 col;
        if (vShell < 0.5) {
          // Interior volume & deep core: luminous electric sapphire-blue & rich cosmic violet
          vec3 interiorBlue = mix(sapphireBlue, electricBlue, vColorMix.x);
          vec3 interiorViolet = mix(cosmicViolet, ultraViolet, vColorMix.y);
          col = mix(interiorBlue, interiorViolet, 0.35 + 0.38 * vShimmer);
        } else if (uIsHair > 0.5 || uIsMist > 0.5) {
          // Flowing hair streams & ambient specks: bright cyan-blue, neon violet & warm champagne-gold
          col = mix(brightCyan, neonViolet, vColorMix.y * 0.74);
          col = mix(col, electricBlue, vColorMix.x * 0.35);
          col = mix(col, champagne, vColorMix.z * 0.88);
        } else {
          // Outer surface shell: soft iridescent violet-blue visage seamlessly rising into
          // bright cyan-blue, neon violet & warm champagne-gold along silhouette & collarbones
          vec3 faceCore = mix(electricBlue, cosmicViolet, 0.42 + 0.18 * vShimmer);
          vec3 shellRim = mix(brightCyan, neonViolet, vColorMix.y * 0.64);
          shellRim = mix(shellRim, champagne, vColorMix.z * 0.84);
          float rimBlend = smoothstep(0.10, 0.76, vFresnel);
          col = mix(faceCore, shellRim, clamp(rimBlend + vColorMix.z * 0.48, 0.0, 1.0));
        }

        // Iridescent violet-gold blink ripple wave
        vec3 waveCol = mix(neonViolet, champagne, 0.54);
        col = mix(col, waveCol, clamp(vWave * 0.90, 0.0, 1.0));
        // Rich jewel-tone energy peak balanced for 324,000 additive particles
        col *= 0.62 + core * 0.36 + vWave * 0.34;

        float a = halo * (vAlpha + vWave * 0.36) * uOpacity;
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
 * Pure Pitch-Black (`#000000`) 124,000-Particle Faceless Female AI Hologram:
 *  - ZERO solid/translucent meshes, ZERO drawn outline lines/tubes, ZERO white specular glare
 *  - Inside-to-outside radial density gradient (25% dim #3730a3 interior volume, 75% outer shell)
 *  - Smooth, evenly lit deep sapphire-indigo (#1e1b4b / #312e81) faceless visage with soft
 *    electric blue (#38bdf8), ultraviolet (#a855f7), and warm champagne-gold (#fde68a) shell shimmer
 *  - 76 cascading hair curves rendered strictly as streaming micro-particles
 *  - 4.0s base-to-human formation, ±16°/±10° hand-tracking head turn, 2-hand double-pinch zoom,
 *    and blink-triggered violet-gold ripple wave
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
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(BG_PURE_BLACK, 1);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.cursor = 'grab';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(BG_PURE_BLACK);
    scene.fog = new THREE.FogExp2(BG_PURE_BLACK, 0.045);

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

    // Subtle selective bloom only on hardware GPUs (keeps #000000 stage pitch black with zero haze)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      try {
        composer = new EffectComposer(renderer);
        composer.addPass(new RenderPass(scene, camera));
        bloomPass = new UnrealBloomPass(
          new THREE.Vector2(initialW, initialH),
          0.46,
          0.40,
          0.38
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

    // =========================================================================
    // PURE 324,000-PARTICLE FEMALE AI HOLOGRAM (ZERO MESHES, ZERO LINES, ZERO GLARE)
    // =========================================================================
    const bustGroup = new THREE.Group();
    bustGroup.position.set(0, -0.06, 0);
    scene.add(bustGroup);

    const torsoGroup = new THREE.Group();
    bustGroup.add(torsoGroup);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, HEAD_PIVOT_Y, 0);
    bustGroup.add(headGroup);

    // 1. Torso, Neck, Clavicles & Shoulders (120,000 particles: 25% luminous interior + 75% outer shell)
    const torsoPointMat = track(
      createFresnelParticleMaterial({
        waveOrigin: FACE_WAVE_ORIGIN_TORSO,
        baseSize: 0.015,
        opacity: 0.85,
      })
    );
    const torsoPointsGeo = track(
      buildVolumeAndShellParticlesGeometry(TORSO_PARTICLE_COUNT, -1.68, 0.29, sampleFemaleTorso, false)
    );
    const torsoPoints = new THREE.Points(torsoPointsGeo, torsoPointMat);
    torsoPoints.frustumCulled = false;
    torsoGroup.add(torsoPoints);

    // 2. Smooth Faceless Female Head (102,000 particles: 25% luminous interior + 75% outer shell)
    const headPointMat = track(
      createFresnelParticleMaterial({
        waveOrigin: FACE_WAVE_ORIGIN_HEAD,
        baseSize: 0.015,
        opacity: 0.85,
      })
    );
    const headPointsGeo = track(
      buildVolumeAndShellParticlesGeometry(HEAD_PARTICLE_COUNT, 0.004, 1.18, sampleFemaleHead, true)
    );
    const headPoints = new THREE.Points(headPointsGeo, headPointMat);
    headPoints.frustumCulled = false;
    headGroup.add(headPoints);

    // 3. Long Flowing Luminous Hair Streams (90,000 particles guided by 96 curves — zero lines)
    const headHairCount = Math.floor(HAIR_PARTICLE_COUNT * 0.6);
    const headHairGeo = track(
      buildFlowingHairParticlesGeometry({
        strandCount: HAIR_HEAD_STRAND_COUNT,
        particleCount: headHairCount,
        inHeadSpace: true,
        layerSeed: 1.7,
      })
    );
    const headHairMat = track(
      createFresnelParticleMaterial({
        waveOrigin: FACE_WAVE_ORIGIN_HEAD,
        baseSize: 0.015,
        opacity: 0.85,
        hairSwayStrength: 0.055,
        isHair: true,
      })
    );
    const headHairPoints = new THREE.Points(headHairGeo, headHairMat);
    headHairPoints.frustumCulled = false;
    headGroup.add(headHairPoints);

    const backHairGeo = track(
      buildFlowingHairParticlesGeometry({
        strandCount: HAIR_FLOW_STRAND_COUNT,
        particleCount: HAIR_PARTICLE_COUNT - headHairCount,
        inHeadSpace: false,
        layerSeed: 8.3,
      })
    );
    const backHairMat = track(
      createFresnelParticleMaterial({
        waveOrigin: FACE_WAVE_ORIGIN_TORSO,
        baseSize: 0.015,
        opacity: 0.85,
        hairSwayStrength: 0.088,
        isHair: true,
      })
    );
    const backHairPoints = new THREE.Points(backHairGeo, backHairMat);
    backHairPoints.frustumCulled = false;
    torsoGroup.add(backHairPoints);

    // 4. Delicate Cosmic Stardust Wisps (12,000 fine specks in pure #000000 void)
    const mistGeo = track(buildAmbientMistGeometry(AMBIENT_MIST_COUNT));
    const mistMat = track(
      createFresnelParticleMaterial({
        waveOrigin: FACE_WAVE_ORIGIN_TORSO,
        baseSize: 0.015,
        opacity: 0.62,
        isMist: true,
      })
    );
    const mistPoints = new THREE.Points(mistGeo, mistMat);
    mistPoints.frustumCulled = false;
    scene.add(mistPoints);

    const allShaderMats = [torsoPointMat, headPointMat, headHairMat, backHairMat, mistMat];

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

      // A. 4.0-SECOND BASE-TO-HUMAN PARTICLE FORMATION (`cubic-bezier(0.22, 1, 0.36, 1)`)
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
            ? liveAudio * 0.62
            : 0.24 + 0.14 * Math.sin(elapsed * 10.5)
          : activeState === 'thinking'
            ? 0.16 + 0.10 * Math.sin(elapsed * 5.2)
            : 0.05 + 0.03 * Math.sin(elapsed * 1.9);

      // D. JEWEL-TONE PALETTE WITH SUBTLE REACTIVE THEME BLEND
      const liveTheme = themePropRef.current?.current;
      const isOverride = overrideRef.current !== 'auto';
      const isReactive =
        activeState === 'speaking' || activeState === 'thinking' || activeState === 'listening';

      if (liveTheme && isOverride) {
        _targetTint.copy(liveTheme.primary);
        _tmpSecondary.lerp(liveTheme.secondary, Math.min(1, dt * 4.0));
      } else if (liveTheme && isReactive) {
        _targetTint.copy(_defaultTint).lerp(liveTheme.primary, 0.42);
        _tmpSecondary.lerp(_tmpColor.set(COL_ULTRAVIOLET), Math.min(1, dt * 3.5));
      } else {
        _targetTint.copy(_defaultTint);
        _tmpSecondary.lerp(_tmpColor.set(COL_ULTRAVIOLET), Math.min(1, dt * 3.5));
      }

      _tmpPrimary.lerp(_targetTint, Math.min(1, dt * 4.2));

      for (let i = 0; i < allShaderMats.length; i++) {
        const u = allShaderMats[i].uniforms;
        u.uTime.value = elapsed;
        u.uAssemble.value = assemble;
        u.uWaveAge.value = waveAge;
        u.uSpeechPulse.value = speechPulse;
        u.uTint.value.copy(_tmpPrimary);
        u.uSecondaryTint.value.copy(_tmpSecondary);
      }

      const cssNow = isOverride ? liveTheme?.cssHex ?? '#38bdf8' : '#38bdf8';
      if (cssNow !== lastCssReported) {
        lastCssReported = cssNow;
        setStatusCssHex(cssNow);
      }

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
      bustGroup.position.y = -0.06 + Math.sin(elapsed * 0.95) * 0.022;

      if (bloomPass) {
        const targetBloom =
          (activeState === 'speaking' ? 0.54 : activeState === 'thinking' ? 0.48 : 0.44) +
          wavePulseBoost * 0.16;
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
      for (let i = 0; i < allShaderMats.length; i++) {
        allShaderMats[i].uniforms.uPixelRatio.value = pr;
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
      className={`absolute inset-0 bg-[#000000] overflow-hidden z-0 transition-opacity duration-700 ease-in-out ${
        ambient ? 'pointer-events-none' : 'pointer-events-auto'
      } ${className}`}
      style={{ opacity: ambient ? 0.16 : 1 }}
      aria-label={
        ambient
          ? undefined
          : 'Pure pitch-black 324,000-particle bioluminescent female AI hologram sculpted exclusively by inside-to-outside Fresnel particle density with zero solid meshes or outline tubes'
      }
      aria-hidden={ambient}
    >
      <div ref={mountRef} className="absolute inset-0 w-full h-full bg-[#000000]" />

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
