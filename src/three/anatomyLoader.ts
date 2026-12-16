import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import {
  AnatomicalCatalogEntry,
  AnatomicalSex,
  DissectionLayerId,
  OrganExplorationId,
} from '../types/medical';
import { SystemLoadBatch } from '../data/anatomyCatalogService';
import { normalizeAnatomicalName } from '../utils/anatomyNameNormalizer';
import {
  ProceduralMicroTextures,
  SharedAnatomicalMaterialPool,
} from './anatomyMaterials';

// Disable Three.js in-memory ArrayBuffer cache so decoded GLB buffers are reclaimed by GC
THREE.Cache.enabled = false;

export interface LoadedMeshPrimitive {
  mesh: THREE.Mesh;
  sharedMaterial: THREE.MeshStandardMaterial;
  overrideMaterial: THREE.MeshStandardMaterial | null;
  baseColor: THREE.Color;
  basePos: THREE.Vector3;
  originalPos: THREE.Vector3;
  originalRotation: THREE.Euler;
  originalScale: THREE.Vector3;
  gridTargetPos: THREE.Vector3;
}

export interface LoadedMeshRecord {
  id: string;
  mesh: THREE.Mesh;
  sharedMaterial: THREE.MeshStandardMaterial;
  overrideMaterial: THREE.MeshStandardMaterial | null;
  baseColor: THREE.Color;
  basePos: THREE.Vector3;
  originalPos: THREE.Vector3;
  originalRotation: THREE.Euler;
  originalScale: THREE.Vector3;
  explodeDir: THREE.Vector3;
  restWorldCenter: THREE.Vector3;
  restWorldSize: THREE.Vector3;
  boundingVolume: number;
  boundingDiagonal: number;
  boundingRadius: number;
  gridTargetPos: THREE.Vector3;
  hasGridTarget: boolean;
  entry: AnatomicalCatalogEntry;
  extraPrimitives: LoadedMeshPrimitive[];
}

const _shiftMat4 = new THREE.Matrix4();
const _shiftVecTmp = new THREE.Vector3();

export function computeWorldShiftToLocalPos(
  mesh: THREE.Mesh,
  originalPos: THREE.Vector3,
  worldShift: THREE.Vector3,
  outLocalPos: THREE.Vector3
): THREE.Vector3 {
  const parent = mesh.parent;
  if (!parent) {
    return outLocalPos.copy(originalPos).add(worldShift);
  }
  parent.updateWorldMatrix(true, false);
  _shiftVecTmp.copy(originalPos).applyMatrix4(parent.matrixWorld).add(worldShift);
  _shiftMat4.copy(parent.matrixWorld).invert();
  return outLocalPos.copy(_shiftVecTmp).applyMatrix4(_shiftMat4);
}

const MALE_ONLY_MESH_RE =
  /\b(penis|penile|scrotum|scrotal|testis|testes|testicular|prostate|prostatic|seminal|epididymis|epididymal|vas[_ ]deferens|ductus deferens|ejaculatory|spermatic|cremaster|corpora cavernosa|corpus cavernosum|corpus spongiosum|glans penis|prepuce|urethra)\b|external pudendal|superficial external pudendal|urogenital region|male reproductive/i;

const PUBIC_HAIR_RE = /pubic|hair_pubic|groin_hair/i;

const TEXT_NODE_RE =
  /\.g$|^(skeletal system|muscular system|joints|lymphoid organs|nervous system & sense organs|visceral systems|regions of human body)$/i;

const OUTER_FASCIA_WRAPPER_RE =
  /\b(fascia lata|crural fascia|pectoral fascia|deltoid fascia|brachial fascia|antebrachial fascia|investing abdominal fascia|superficial investing cervical fascia|clavipectoral fascia|thoracolumbar fascia|transversalis fascia|iliopsoas fascia|diaphragmatic fascia|epicranial aponeurosis|dorsal fascia|palmar aponeurosis|plantar aponeurosis|iliotibial tract|retinaculum)\b/i;

function isDarkHairMaterial(sourceMat: THREE.Material | undefined, rawName: string): boolean {
  const matName = (sourceMat?.name || '').toLowerCase();
  if (matName.includes('black') || PUBIC_HAIR_RE.test(matName)) return true;
  if (sourceMat && 'color' in sourceMat) {
    const std = sourceMat as THREE.MeshStandardMaterial;
    const c = std.color;
    const isVeryDark = Boolean(c && c.r < 0.16 && c.g < 0.16 && c.b < 0.16);
    const isHighRoughness = typeof std.roughness === 'number' && std.roughness >= 0.85;
    if (isVeryDark && (isHighRoughness || /hair|bristle|tuft/i.test(rawName + ' ' + matName))) {
      return true;
    }
  }
  return false;
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(e0: number, e1: number, v: number): number {
  const t = clamp01((v - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

function bandWeight(
  y: number,
  low: number,
  peakLow: number,
  peakHigh: number,
  high: number
): number {
  if (y <= low || y >= high) return 0;
  if (y < peakLow) return smoothstep(low, peakLow, y);
  if (y > peakHigh) return smoothstep(high, peakHigh, y);
  return 1;
}

/**
 * Continuous C1 anatomical female dimorphism deformation in canonical standing body space.
 * Applied uniformly to ALL shared Z-Anatomy systems + bilateral kidneys so bones, muscles,
 * fascia, vessels, nerves, viscera, lymphatics, and skin surface wrap 1:1 with zero gaps.
 */
export function deformFemaleBodyCoord(
  x: number,
  y: number,
  z: number,
  opts: { isSkin?: boolean; isUrogenital?: boolean } = {}
): [number, number, number] {
  const wShoulder = bandWeight(y, 1.14, 1.34, 1.46, 1.58);
  const wChest = bandWeight(y, 1.06, 1.22, 1.38, 1.50);
  const wWaist = bandWeight(y, 0.90, 1.02, 1.11, 1.24);
  const wPelvis = bandWeight(y, 0.62, 0.82, 0.94, 1.08);
  const wNeck = bandWeight(y, 1.40, 1.46, 1.52, 1.60);
  const wHead = smoothstep(1.52, 1.64, y);
  const wJaw = bandWeight(y, 1.475, 1.505, 1.545, 1.585) * smoothstep(-0.02, 0.045, z);
  const wLeg = smoothstep(0.76, 0.45, y);

  const scaleXTorso =
    1.0 -
    0.105 * wShoulder -
    0.060 * wChest -
    0.135 * wWaist +
    0.080 * wPelvis -
    0.080 * wNeck -
    0.030 * wHead -
    0.045 * wJaw -
    0.045 * wLeg;

  const scaleZTorso =
    1.0 -
    0.060 * wChest -
    0.100 * wWaist +
    0.045 * wPelvis -
    0.070 * wNeck -
    0.030 * wHead -
    0.035 * wLeg;

  // Separate hanging upper limbs from axial torso so arms remain cylindrical and slim
  const torsoLimitX =
    0.145 +
    0.045 * smoothstep(1.00, 0.85, y) +
    0.015 * smoothstep(1.25, 1.42, y);
  const absX = Math.abs(x);
  const wArm =
    smoothstep(torsoLimitX, torsoLimitX + 0.035, absX) *
    bandWeight(y, 0.60, 0.70, 1.42, 1.52);

  const txX = x * scaleXTorso;
  const signX = x >= 0 ? 1 : -1;
  const armCenterX = signX * (0.205 + 0.065 * smoothstep(1.38, 0.76, y));
  const armShiftX = signX * (0.004 + 0.014 * smoothstep(0.80, 1.38, y));
  const armX = armCenterX + (x - armCenterX) * 0.90 - armShiftX;

  let nx = txX * (1 - wArm) + armX * wArm;
  let ny = y;
  let nz = z * (scaleZTorso * (1 - wArm) + 0.91 * wArm);

  // Subtle chin/mentum refinement for softer female lower facial contour
  if (z > 0.055 && y > 1.485 && y < 1.545) {
    nz -= 0.004 * bandWeight(y, 1.485, 1.505, 1.528, 1.545) * smoothstep(0.055, 0.09, z);
  }

  // Subtle female lumbar lordosis + gluteal contour
  const wLordosis = bandWeight(y, 0.93, 1.03, 1.11, 1.22);
  nz += 0.010 * wLordosis * (1 - wArm);

  const wGlute = bandWeight(y, 0.72, 0.83, 0.92, 1.02);
  if (z < -0.01) {
    nz -= 0.014 * wGlute * smoothstep(-0.01, -0.08, z) * (1 - wArm);
  }

  // Female skin surface contours: natural bilateral breast envelope
  if (opts.isSkin) {
    const wAnt = smoothstep(0.042, 0.092, z);
    const dx = absX - 0.076;
    const dy = y - 1.252;
    const bustGaussian = Math.exp(
      -(dx * dx) / (2 * 0.044 * 0.044) - (dy * dy) / (2 * 0.048 * 0.048)
    );
    nz += 0.062 * bustGaussian * wAnt;
    ny -= 0.009 * bustGaussian * wAnt;
  }

  return [nx * 0.97, ny * 0.97, nz * 0.97];
}

export class AnatomyPackManager {
  public readonly rootGroup = new THREE.Group();
  public readonly loadedFiles = new Set<string>();
  public readonly loadingFiles = new Set<string>();
  public readonly failedFiles = new Map<string, string>();
  public readonly recordsById = new Map<string, LoadedMeshRecord>();
  public readonly clickableMeshes: THREE.Mesh[] = [];
  public readonly materialPool: SharedAnatomicalMaterialPool;

  private readonly fileGroups = new Map<string, THREE.Group>();
  private readonly loader: GLTFLoader;
  private readonly dracoLoader: DRACOLoader;
  private readonly textures: ProceduralMicroTextures;
  private readonly catalogByFileAndRaw = new Map<string, AnatomicalCatalogEntry>();
  private sex: AnatomicalSex;
  private lightweightMobile: boolean;
  private generation = 0;

  constructor(
    sex: AnatomicalSex,
    catalog: AnatomicalCatalogEntry[],
    textures: ProceduralMicroTextures,
    clipPlanes: THREE.Plane[],
    lightweightMobile = false
  ) {
    this.sex = sex;
    this.textures = textures;
    this.lightweightMobile = lightweightMobile;
    this.materialPool = new SharedAnatomicalMaterialPool(
      textures,
      clipPlanes,
      lightweightMobile
    );

    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath('/draco/');
    if (lightweightMobile) {
      this.dracoLoader.setWorkerLimit(1);
    }

    this.loader = new GLTFLoader();
    this.loader.setDRACOLoader(this.dracoLoader);

    this.rebuildCatalogIndex(catalog);
  }

  private rebuildCatalogIndex(catalog: AnatomicalCatalogEntry[]): void {
    this.catalogByFileAndRaw.clear();
    for (const c of catalog) {
      this.catalogByFileAndRaw.set(`${c.file}::${c.raw}`, c);
    }
  }

  public resetForSexSwitch(nextSex: AnatomicalSex, nextCatalog: AnatomicalCatalogEntry[]): void {
    this.generation += 1;
    this.sex = nextSex;
    this.failedFiles.clear();
    this.loadingFiles.clear();

    this.fileGroups.forEach((group, file) => {
      if (file.startsWith('custom_')) return;
      this.rootGroup.remove(group);
      this.disposeGroupResources(group);
      this.fileGroups.delete(file);
      this.loadedFiles.delete(file);
    });

    this.rebuildCatalogIndex(nextCatalog);
  }

  private getFileTransform(file: string): { offset: THREE.Vector3; scale: number } {
    if (file.startsWith('male/VH_M_Kidney')) {
      return { offset: new THREE.Vector3(0, 0.81, 0.01), scale: 1.0 };
    }
    if (file.startsWith('female/VH_F_Mammary')) {
      return { offset: new THREE.Vector3(0, 0, 0), scale: 1.0 };
    }
    if (file.startsWith('female/')) {
      return { offset: new THREE.Vector3(0.0125, 0.818, 0.042), scale: 0.96 };
    }
    return { offset: new THREE.Vector3(0, 0, 0), scale: 1.0 };
  }

  private async loadGlbAsset(file: string) {
    let lastErr: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await this.loader.loadAsync(`/models/anatomy/${file}`);
      } catch (err) {
        lastErr = err;
        if (attempt === 0) {
          await sleepMs(160);
        }
      }
    }
    throw lastErr;
  }

  private resolveCanonicalNodeName(
    mesh: THREE.Mesh,
    file: string,
    fileGroup: THREE.Group
  ): string {
    const direct = (mesh.name || '').trim();
    if (direct && this.catalogByFileAndRaw.has(`${file}::${direct}`)) {
      return direct;
    }

    let firstFallback = '';
    let cur: THREE.Object3D | null = mesh.parent;
    while (cur && cur !== fileGroup) {
      const udName =
        typeof cur.userData?.name === 'string' ? cur.userData.name.trim() : '';
      if (udName && this.catalogByFileAndRaw.has(`${file}::${udName}`)) {
        return udName;
      }
      const pName = (cur.name || '').trim();
      if (pName && this.catalogByFileAndRaw.has(`${file}::${pName}`)) {
        return pName;
      }
      if (!firstFallback && (udName || pName)) {
        firstFallback = udName || pName;
      }
      cur = cur.parent;
    }

    const stripped = direct
      .replace(/_\d+$/, '')
      .replace(/\.00\d$/, '')
      .trim();
    if (stripped && this.catalogByFileAndRaw.has(`${file}::${stripped}`)) {
      return stripped;
    }
    if (firstFallback) {
      const strippedFallback = firstFallback
        .replace(/_\d+$/, '')
        .replace(/\.00\d$/, '')
        .trim();
      if (strippedFallback && this.catalogByFileAndRaw.has(`${file}::${strippedFallback}`)) {
        return strippedFallback;
      }
    }
    return direct || firstFallback || 'Structure';
  }

  private createFemaleNapeHairContour(skinGroup: THREE.Group): void {
    const geom = new THREE.SphereGeometry(1, 28, 20);
    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i) * 0.056;
      let y = pos.getY(i) * 0.052;
      let z = pos.getZ(i) * 0.044;
      // Gently taper inferior nape contour and flatten anteriorly against occiput
      if (y < 0) {
        x *= 1.0 - 0.14 * clamp01(-y / 0.052);
      }
      if (z > 0) {
        z *= 0.65;
      }
      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
    geom.computeVertexNormals();
    geom.computeBoundingBox();
    geom.computeBoundingSphere();

    const { material, baseColor } = this.materialPool.getSharedMaterial(
      'skin',
      '09_regions.glb',
      'Female Nape Hair Contour',
      undefined
    );

    const bunMesh = new THREE.Mesh(geom, material);
    bunMesh.name = 'Female Cranial Hair Contour';
    bunMesh.position.set(0, 1.505, -0.106);
    bunMesh.castShadow = false;
    bunMesh.receiveShadow = false;
    const contourId = 'female_cranial_hair_contour';
    bunMesh.userData.structureId = contourId;
    skinGroup.add(bunMesh);

    const catEntry: AnatomicalCatalogEntry = {
      id: contourId,
      raw: 'Female Cranial Hair Contour',
      name: 'Female Cranial Hair Contour',
      file: '09_regions.glb',
      src: 'Z-Anatomy',
      layer: 'skin',
      sys: 'integumentary',
      sub: 'Head & Scalp',
      focus: null,
      side: 'midline',
      reg: 'Head & Neck Surface',
      pos: [0, 1.505, -0.106],
      mm: 85,
    };

    bunMesh.updateMatrixWorld(true);
    const bunBox = new THREE.Box3().setFromObject(bunMesh);
    const bunCenter = new THREE.Vector3();
    const bunSize = new THREE.Vector3(0.08, 0.08, 0.08);
    if (!bunBox.isEmpty()) {
      bunBox.getCenter(bunCenter);
      bunBox.getSize(bunSize);
    } else {
      bunCenter.set(0, 1.505, -0.106);
    }
    const bunDiag = Math.max(0.02, bunSize.length());

    const rec: LoadedMeshRecord = {
      id: contourId,
      mesh: bunMesh,
      sharedMaterial: material,
      overrideMaterial: null,
      baseColor: baseColor.clone(),
      basePos: bunMesh.position.clone(),
      originalPos: bunMesh.position.clone(),
      originalRotation: bunMesh.rotation.clone(),
      originalScale: bunMesh.scale.clone(),
      explodeDir: new THREE.Vector3(0, 0.08, -0.4),
      restWorldCenter: bunCenter,
      restWorldSize: bunSize,
      boundingVolume: Math.max(1e-7, bunSize.x * bunSize.y * bunSize.z),
      boundingDiagonal: bunDiag,
      boundingRadius: Math.max(0.015, bunDiag * 0.5),
      gridTargetPos: bunMesh.position.clone(),
      hasGridTarget: false,
      entry: catEntry,
      extraPrimitives: [],
    };
    this.recordsById.set(contourId, rec);
    this.clickableMeshes.push(bunMesh);
  }

  private createFemalePelvicSurfacePatch(skinGroup: THREE.Group): void {
    // Smooth anatomically female mons pubis & perineal contour patch closing the lower pelvic cleft
    const segU = 18;
    const segV = 18;
    const geom = new THREE.PlaneGeometry(1, 1, segU, segV);
    const pos = geom.attributes.position;

    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) * 2; // -1 .. +1 lateral
      const v = pos.getY(i) + 0.5; // 0 (posterior perineum) .. 1 (superior mons pubis)

      // Width tapers gently from mons pubis down through perineum
      const halfWidth = 0.040 * (0.65 + 0.35 * smoothstep(0.0, 0.85, v));
      const rawX = u * halfWidth;

      // Smooth arc from posterior perineal base (Y=0.738, Z=-0.016) up to suprapubic mons (Y=0.836, Z=0.064)
      const rawY = 0.738 + 0.098 * v + 0.004 * Math.sin(Math.PI * v);
      const zBase = -0.016 + 0.080 * Math.pow(v, 0.72);
      const zCrown = 0.010 * Math.sin(Math.PI * v) * (1 - u * u * 0.65);
      const rawZ = zBase + zCrown - 0.005 * (u * u) * (1 - 0.3 * v);
      const [dx, dy, dz] = deformFemaleBodyCoord(rawX, rawY, rawZ);

      pos.setXYZ(i, dx, dy, dz);
    }

    pos.needsUpdate = true;
    geom.computeVertexNormals();
    geom.computeBoundingBox();
    geom.computeBoundingSphere();

    const { material, baseColor } = this.materialPool.getSharedMaterial(
      'skin',
      '09_regions.glb',
      'Female Pelvic Surface Contour',
      undefined
    );

    const patchMesh = new THREE.Mesh(geom, material);
    patchMesh.name = 'Female Pelvic Surface Contour';
    patchMesh.castShadow = false;
    patchMesh.receiveShadow = false;
    const patchId = 'female_pelvic_surface_contour';
    patchMesh.userData.structureId = patchId;
    skinGroup.add(patchMesh);

    const catEntry: AnatomicalCatalogEntry = {
      id: patchId,
      raw: 'Female Pelvic Surface Contour',
      name: 'Female Pelvic Surface Contour',
      file: '09_regions.glb',
      src: 'Z-Anatomy',
      layer: 'skin',
      sys: 'integumentary',
      sub: 'Pelvic & Perineal Region',
      focus: null,
      side: 'midline',
      reg: 'Pelvic Surface',
      pos: [0, 0.77, 0.03],
      mm: 88,
    };

    patchMesh.updateMatrixWorld(true);
    const patchBox = new THREE.Box3().setFromObject(patchMesh);
    const patchCenter = new THREE.Vector3();
    const patchSize = new THREE.Vector3(0.08, 0.08, 0.05);
    if (!patchBox.isEmpty()) {
      patchBox.getCenter(patchCenter);
      patchBox.getSize(patchSize);
    } else {
      patchCenter.set(0, 0.77, 0.03);
    }
    const patchDiag = Math.max(0.02, patchSize.length());

    const rec: LoadedMeshRecord = {
      id: patchId,
      mesh: patchMesh,
      sharedMaterial: material,
      overrideMaterial: null,
      baseColor: baseColor.clone(),
      basePos: patchMesh.position.clone(),
      originalPos: patchMesh.position.clone(),
      originalRotation: patchMesh.rotation.clone(),
      originalScale: patchMesh.scale.clone(),
      explodeDir: new THREE.Vector3(0, -0.04, 0.4),
      restWorldCenter: patchCenter,
      restWorldSize: patchSize,
      boundingVolume: Math.max(1e-7, patchSize.x * patchSize.y * patchSize.z),
      boundingDiagonal: patchDiag,
      boundingRadius: Math.max(0.015, patchDiag * 0.5),
      gridTargetPos: patchMesh.position.clone(),
      hasGridTarget: false,
      entry: catEntry,
      extraPrimitives: [],
    };
    this.recordsById.set(patchId, rec);
    this.clickableMeshes.push(patchMesh);
  }

  private deformFemaleMeshGeometry(
    mesh: THREE.Mesh,
    file: string,
    rawName: string,
    extraOffset: THREE.Vector3
  ): void {
    const geom = mesh.geometry;
    if (!geom) return;
    const posAttr = geom.attributes.position;
    if (!posAttr || posAttr.count === 0) return;

    const isMammary = file.startsWith('female/VH_F_Mammary');
    const isSkin = file === '09_regions.glb';
    const isUrogenital = isSkin && /Urogenital region/i.test(rawName);
    const meshMatrixWorld = mesh.matrixWorld;
    const parentInvMatrix = mesh.parent
      ? new THREE.Matrix4().copy(mesh.parent.matrixWorld).invert()
      : new THREE.Matrix4();
    const vTmp = new THREE.Vector3();

    let minX = Infinity,
      minY = Infinity,
      minZ = Infinity;
    let maxX = -Infinity,
      maxY = -Infinity,
      maxZ = -Infinity;

    for (let i = 0; i < posAttr.count; i++) {
      vTmp.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(meshMatrixWorld);
      const rx = vTmp.x + extraOffset.x;
      const ry = vTmp.y + extraOffset.y;
      const rz = vTmp.z + extraOffset.z;

      let nx: number;
      let ny: number;
      let nz: number;

      if (isMammary) {
        nx = (rx + 0.006) * 0.72;
        ny = ry * 0.64 + 0.975;
        nz = rz * 0.50 + 0.094;
      } else {
        [nx, ny, nz] = deformFemaleBodyCoord(rx, ry, rz, { isSkin, isUrogenital });
      }

      posAttr.setXYZ(i, nx, ny, nz);
      if (nx < minX) minX = nx;
      if (ny < minY) minY = ny;
      if (nz < minZ) minZ = nz;
      if (nx > maxX) maxX = nx;
      if (ny > maxY) maxY = ny;
      if (nz > maxZ) maxZ = nz;
    }

    if (Number.isFinite(minX)) {
      const cx = (minX + maxX) * 0.5;
      const cy = (minY + maxY) * 0.5;
      const cz = (minZ + maxZ) * 0.5;
      for (let i = 0; i < posAttr.count; i++) {
        posAttr.setXYZ(
          i,
          posAttr.getX(i) - cx,
          posAttr.getY(i) - cy,
          posAttr.getZ(i) - cz
        );
      }
      vTmp.set(cx, cy, cz).applyMatrix4(parentInvMatrix);
      mesh.position.copy(vTmp);
      mesh.rotation.set(0, 0, 0);
      mesh.scale.set(1, 1, 1);
    }

    posAttr.needsUpdate = true;
    if (!isMammary || !geom.attributes.normal) {
      geom.computeVertexNormals();
    }
    geom.computeBoundingBox();
    geom.computeBoundingSphere();
  }

  private mountGlbScene(file: string, sceneGroup: THREE.Group): number {
    // Guard against duplicate mounts of the same GLB file
    const existingGroup = this.fileGroups.get(file);
    if (existingGroup) {
      this.rootGroup.remove(existingGroup);
      this.disposeGroupResources(existingGroup);
      this.fileGroups.delete(file);
      this.loadedFiles.delete(file);
    }

    const group = sceneGroup;
    group.name = file;
    const xform = this.getFileTransform(file);
    const isFemaleSharedZOrKidney =
      this.sex === 'female' &&
      (!file.startsWith('female/') || file.startsWith('female/VH_F_Mammary'));

    if (isFemaleSharedZOrKidney) {
      group.position.set(0, 0, 0);
      group.scale.setScalar(1.0);
    } else {
      group.position.copy(xform.offset);
      group.scale.setScalar(xform.scale);
    }
    group.updateMatrixWorld(true);

    const bodyCentroid = new THREE.Vector3(0, 1.0, 0);
    const worldBox = new THREE.Box3();
    const meshCenter = new THREE.Vector3();
    const kidneyOffset = file.startsWith('male/VH_M_Kidney')
      ? new THREE.Vector3(0, 0.81, 0.01)
      : new THREE.Vector3(0, 0, 0);

    const meshes: THREE.Mesh[] = [];
    group.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        meshes.push(child);
      }
    });

    const seenGeometries = new Set<THREE.BufferGeometry>();
    let mountedCount = 0;

    for (const child of meshes) {
      const posAttr = child.geometry?.attributes?.position;
      if (!child.geometry || !posAttr || posAttr.count === 0) {
        child.visible = false;
        continue;
      }

      const meshNodeName = (child.name || '').trim();
      const rawName = this.resolveCanonicalNodeName(child, file, group);
      const sourceMat = Array.isArray(child.material)
        ? child.material[0]
        : child.material;
      const sourceMatName = (sourceMat?.name || '').trim();

      // Completely hide embedded 3D scene text & detached annotation planes
      if (
        !rawName ||
        /^\?+/.test(rawName) ||
        TEXT_NODE_RE.test(rawName) ||
        TEXT_NODE_RE.test(meshNodeName) ||
        sourceMatName.toLowerCase() === 'text'
      ) {
        child.visible = false;
        continue;
      }

      // 1. Remove ALL pubic / groin hair meshes on BOTH Male and Female models
      //    (by name/material AND by spatial bounding box in suprapubic/groin zone)
      worldBox.setFromObject(child);
      const boxCenterX = worldBox.isEmpty()
        ? 0
        : (worldBox.min.x + worldBox.max.x) * 0.5;
      const inGroinHairZone =
        !worldBox.isEmpty() &&
        worldBox.min.y >= 0.66 &&
        worldBox.max.y <= 0.98 &&
        Math.abs(boxCenterX) < 0.13 &&
        worldBox.max.z > 0.01;

      if (
        PUBIC_HAIR_RE.test(rawName) ||
        PUBIC_HAIR_RE.test(meshNodeName) ||
        PUBIC_HAIR_RE.test(sourceMatName) ||
        (inGroinHairZone && isDarkHairMaterial(sourceMat, rawName))
      ) {
        child.visible = false;
        child.parent?.remove(child);
        if (!seenGeometries.has(child.geometry)) {
          child.geometry.dispose();
        }
        this.disposeRawMaterialAndTextures(child.material);
        continue;
      }

      if (
        !worldBox.isEmpty() &&
        worldBox.max.x < -0.35 &&
        worldBox.max.z - worldBox.min.z < 0.025
      ) {
        child.visible = false;
        continue;
      }

      // 2. Completely hide ALL male genitalia & male reproductive meshes in Female mode
      //    using BOTH name/group hierarchy AND spatial Box3 groin/perineal zone filtering
      if (this.sex === 'female' && !file.startsWith('female/')) {
        const isNamedMaleRepro =
          MALE_ONLY_MESH_RE.test(rawName) ||
          MALE_ONLY_MESH_RE.test(meshNodeName) ||
          MALE_ONLY_MESH_RE.test(sourceMatName);

        const isSpatialExternalMaleGenital =
          !worldBox.isEmpty() &&
          file !== '01_skeletal.glb' &&
          file !== '03_joints.glb' &&
          file !== '06_lymphoid.glb' &&
          ((file === '04_muscles.glb' &&
            Math.abs(boxCenterX) < 0.032 &&
            worldBox.min.y >= 0.68 &&
            worldBox.min.y < 0.82 &&
            worldBox.max.y < 0.86 &&
            worldBox.max.z > 0.045) ||
            (file !== '04_muscles.glb' &&
              Math.abs(boxCenterX) < 0.052 &&
              worldBox.min.y >= 0.68 &&
              worldBox.min.y < 0.825 &&
              worldBox.max.y < 0.90 &&
              worldBox.max.z > 0.042));

        if (isNamedMaleRepro || isSpatialExternalMaleGenital) {
          child.visible = false;
          child.parent?.remove(child);
          if (!seenGeometries.has(child.geometry)) {
            child.geometry.dispose();
          }
          this.disposeRawMaterialAndTextures(child.material);
          continue;
        }
      }

      // Clone geometry if a GLB node shares a BufferGeometry reference so mutations/disposal stay isolated
      if (seenGeometries.has(child.geometry)) {
        child.geometry = child.geometry.clone();
      }
      seenGeometries.add(child.geometry);

      if (isFemaleSharedZOrKidney) {
        this.deformFemaleMeshGeometry(child, file, rawName, kidneyOffset);
      } else if (!child.geometry.attributes.normal) {
        child.geometry.computeVertexNormals();
      }

      if (this.lightweightMobile) {
        child.geometry.deleteAttribute('uv');
        child.geometry.deleteAttribute('color');
      }

      const matched = this.catalogByFileAndRaw.get(`${file}::${rawName}`);

      let resolvedLayer: DissectionLayerId =
        matched?.layer ?? this.inferFallbackLayer(file, rawName);

      // Ensure true skeletal muscles (Platysma, Tensor fasciae latae) stay in superficial-muscles,
      // while outer white fascia/aponeurosis wrapper sheets stay in deep-fascia (hidden by default)
      if (file === '04_muscles.glb') {
        if (/^(platysma|tensor fasciae latae)\b/i.test(rawName)) {
          resolvedLayer = 'superficial-muscles';
        } else if (OUTER_FASCIA_WRAPPER_RE.test(rawName) || sourceMatName.toLowerCase() === 'fascia') {
          resolvedLayer = 'deep-fascia';
        }
      }

      const normalized = normalizeAnatomicalName(matched?.name || rawName);
      const catEntry: AnatomicalCatalogEntry = matched
        ? { ...matched, name: normalized.displayName, layer: resolvedLayer }
        : {
            id: `${this.sex}_${file.replace(/[^a-z0-9]/gi, '').slice(0, 10)}_${rawName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
            raw: rawName,
            name: normalized.displayName,
            file,
            src: file.startsWith('female/') || file.startsWith('male/') ? 'NIH-HRA' : 'Z-Anatomy',
            layer: resolvedLayer,
            sys: this.inferFallbackSys(file, rawName),
            sub: 'General',
            focus: null,
            side: normalized.side,
            reg: 'Full Body',
            pos: [child.position.x, child.position.y, child.position.z],
            mm: 20,
          };

      const { material, baseColor } = this.materialPool.getSharedMaterial(
        catEntry.layer,
        file,
        rawName,
        sourceMat
      );

      this.disposeRawMaterialAndTextures(child.material);

      child.material = material;
      child.castShadow = false;
      child.receiveShadow = false;
      child.userData.structureId = catEntry.id;
      child.userData.layer = catEntry.layer;
      child.userData.sys = catEntry.sys;
      child.userData.sub = catEntry.sub;

      const existingRec = this.recordsById.get(catEntry.id);
      if (existingRec) {
        existingRec.extraPrimitives.push({
          mesh: child,
          sharedMaterial: material,
          overrideMaterial: null,
          baseColor: baseColor.clone(),
          basePos: child.position.clone(),
          originalPos: child.position.clone(),
          originalRotation: child.rotation.clone(),
          originalScale: child.scale.clone(),
          gridTargetPos: child.position.clone(),
        });
        child.updateMatrixWorld(true);
        worldBox.setFromObject(child);
        if (!worldBox.isEmpty()) {
          const prevBox = new THREE.Box3().setFromCenterAndSize(
            existingRec.restWorldCenter,
            existingRec.restWorldSize
          );
          prevBox.union(worldBox);
          prevBox.getCenter(existingRec.restWorldCenter);
          prevBox.getSize(existingRec.restWorldSize);
          existingRec.boundingVolume = Math.max(
            1e-7,
            existingRec.restWorldSize.x *
              existingRec.restWorldSize.y *
              existingRec.restWorldSize.z
          );
          existingRec.boundingDiagonal = Math.max(0.015, existingRec.restWorldSize.length());
          existingRec.boundingRadius = Math.max(0.012, existingRec.boundingDiagonal * 0.5);
        }
        this.clickableMeshes.push(child);
        mountedCount += 1;
        continue;
      }

      child.updateMatrixWorld(true);
      worldBox.setFromObject(child);
      const meshSize = new THREE.Vector3(0.03, 0.03, 0.03);
      if (!worldBox.isEmpty()) {
        worldBox.getCenter(meshCenter);
        worldBox.getSize(meshSize);
      } else {
        meshCenter.copy(child.position);
      }
      const meshDiag = Math.max(0.015, meshSize.length());

      const axisAtY = new THREE.Vector3(
        0,
        THREE.MathUtils.clamp(meshCenter.y, 0.2, 1.65),
        0
      );
      const dir = meshCenter.clone().sub(axisAtY);
      if (dir.lengthSq() < 0.0004) {
        dir.set(0, 0.1, 0.25);
      } else {
        dir.normalize();
      }

      const layerBoost =
        catEntry.layer === 'skin'
          ? 0.42
          : catEntry.layer === 'superficial-fascia' || catEntry.layer === 'deep-fascia'
            ? 0.32
            : catEntry.layer === 'superficial-muscles'
              ? 0.26
              : catEntry.layer === 'deep-muscles'
                ? 0.18
                : catEntry.layer === 'arteries' ||
                    catEntry.layer === 'veins' ||
                    catEntry.layer === 'nerves'
                  ? 0.14
                  : catEntry.layer === 'viscera' || catEntry.layer === 'lymphoid'
                    ? 0.12
                    : 0.08;

      if (Math.abs(dir.x) < 0.05 && Math.abs(dir.z) < 0.05) {
        dir.set(0, (meshCenter.y - bodyCentroid.y) * 0.2, 0.2);
      }

      const effectiveScale = isFemaleSharedZOrKidney ? 1.0 : xform.scale;
      const explodeVec = dir.multiplyScalar(layerBoost / effectiveScale);

      const rec: LoadedMeshRecord = {
        id: catEntry.id,
        mesh: child,
        sharedMaterial: material,
        overrideMaterial: null,
        baseColor: baseColor.clone(),
        basePos: child.position.clone(),
        originalPos: child.position.clone(),
        originalRotation: child.rotation.clone(),
        originalScale: child.scale.clone(),
        explodeDir: explodeVec,
        restWorldCenter: meshCenter.clone(),
        restWorldSize: meshSize.clone(),
        boundingVolume: Math.max(1e-7, meshSize.x * meshSize.y * meshSize.z),
        boundingDiagonal: meshDiag,
        boundingRadius: Math.max(0.012, meshDiag * 0.5),
        gridTargetPos: child.position.clone(),
        hasGridTarget: false,
        entry: catEntry,
        extraPrimitives: [],
      };

      this.recordsById.set(catEntry.id, rec);
      this.clickableMeshes.push(child);
      mountedCount += 1;
    }

    if (this.sex === 'female' && file === '09_regions.glb') {
      this.createFemaleNapeHairContour(group);
      this.createFemalePelvicSurfacePatch(group);
      mountedCount += 2;
    }

    this.fileGroups.set(file, group);
    this.rootGroup.add(group);
    this.loadedFiles.add(file);
    return mountedCount;
  }

  public hasMeshesForLayers(layerIds: DissectionLayerId[]): boolean {
    const targetSet = new Set(layerIds);
    for (const rec of this.recordsById.values()) {
      if (targetSet.has(rec.entry.layer)) {
        return true;
      }
    }
    return false;
  }

  public async ensureFilesLoaded(
    files: string[],
    onProgress?: (info: { loaded: number; total: number; currentFile: string }) => void,
    isCancelled?: () => boolean
  ): Promise<{ failed: { file: string; reason: string }[]; mountedMeshes: number }> {
    const uniqueFiles = Array.from(new Set(files));
    const needed = uniqueFiles.filter(
      (f) => !this.loadedFiles.has(f) && !this.loadingFiles.has(f)
    );
    if (needed.length === 0) return { failed: [], mountedMeshes: 0 };

    const activeGen = this.generation;
    let completed = 0;
    let mountedMeshes = 0;
    const total = needed.length;
    const failedList: { file: string; reason: string }[] = [];

    const concurrency = 1;
    let cursor = 0;

    const worker = async () => {
      while (cursor < needed.length) {
        if (this.generation !== activeGen || isCancelled?.()) return;
        const file = needed[cursor++];
        if (this.loadedFiles.has(file) || this.loadingFiles.has(file)) continue;
        this.loadingFiles.add(file);
        this.failedFiles.delete(file);
        onProgress?.({ loaded: completed, total, currentFile: file });

        try {
          const gltf = await this.loadGlbAsset(file);
          if (this.generation !== activeGen || isCancelled?.()) {
            this.disposeGroupResources(gltf.scene);
            return;
          }
          mountedMeshes += this.mountGlbScene(file, gltf.scene);
        } catch (err) {
          if (this.generation !== activeGen || isCancelled?.()) return;
          const msg = err instanceof Error ? err.message : 'Network or GLB decode failure';
          this.failedFiles.set(file, msg);
          failedList.push({ file, reason: msg });
          console.error(`Failed loading anatomy GLB pack ${file}:`, err);
        } finally {
          this.loadingFiles.delete(file);
          if (this.generation === activeGen && !isCancelled?.()) {
            completed += 1;
            onProgress?.({ loaded: completed, total, currentFile: file });
          }
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, needed.length) }, () => worker()));
    return { failed: failedList, mountedMeshes };
  }

  public async ensureSystemBatchesLoaded(
    batches: SystemLoadBatch[],
    batchDelayMs: number,
    onProgress?: (info: {
      loaded: number;
      total: number;
      currentFile: string;
      systemLabel: string;
    }) => void,
    onBatchMounted?: (batch: SystemLoadBatch) => void,
    isCancelled?: () => boolean
  ): Promise<{ failed: { file: string; reason: string }[] }> {
    const activeGen = this.generation;
    const allFailed: { file: string; reason: string }[] = [];
    const totalBatches = batches.length;

    for (let i = 0; i < totalBatches; i++) {
      if (this.generation !== activeGen || isCancelled?.()) break;
      const batch = batches[i];

      onProgress?.({
        loaded: i,
        total: totalBatches,
        currentFile: batch.files[0] ?? batch.systemLabel,
        systemLabel: batch.systemLabel,
      });

      const res = await this.ensureFilesLoaded(batch.files, undefined, isCancelled);
      if (this.generation !== activeGen || isCancelled?.()) break;

      if (res.failed.length > 0) {
        allFailed.push(...res.failed);
      }

      onProgress?.({
        loaded: i + 1,
        total: totalBatches,
        currentFile: batch.systemLabel,
        systemLabel: batch.systemLabel,
      });
      onBatchMounted?.(batch);

      if (i + 1 < totalBatches && batchDelayMs > 0) {
        await sleepMs(batchDelayMs);
      }
    }

    return { failed: allFailed };
  }

  public async importCustomGlb(file: File): Promise<AnatomicalCatalogEntry[]> {
    const objectUrl = URL.createObjectURL(file);
    try {
      const gltf = await this.loader.loadAsync(objectUrl);
      const group = gltf.scene;
      group.name = `custom_${file.name}`;

      const box = new THREE.Box3().setFromObject(group);
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z);
      if (maxDim > 8) {
        group.scale.setScalar(0.001);
        group.updateMatrixWorld(true);
      }

      const addedEntries: AnatomicalCatalogEntry[] = [];
      let index = 0;
      const worldBox = new THREE.Box3();
      const center = new THREE.Vector3();
      const meshSize = new THREE.Vector3();

      group.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const pos = child.geometry?.attributes?.position;
        if (!child.geometry || !pos || pos.count === 0) return;
        if (!child.geometry.attributes.normal) {
          child.geometry.computeVertexNormals();
        }
        index += 1;
        const raw = (child.name || `${file.name.replace(/\.(glb|gltf)$/i, '')} Part ${index}`).trim();
        const id = `custom_${Date.now()}_${index}_${raw.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;

        const sourceMat = Array.isArray(child.material) ? child.material[0] : child.material;
        const { material, baseColor } = this.materialPool.getSharedMaterial(
          'viscera',
          '08_visceral.glb',
          raw,
          sourceMat
        );
        this.disposeRawMaterialAndTextures(child.material);

        child.material = material;
        child.castShadow = false;
        child.receiveShadow = false;
        child.userData.structureId = id;
        child.userData.layer = 'viscera';
        child.userData.sys = 'custom';
        child.userData.sub = 'Custom Uploaded GLB';

        worldBox.setFromObject(child);
        if (!worldBox.isEmpty()) {
          worldBox.getCenter(center);
          worldBox.getSize(meshSize);
        } else {
          center.set(0, 1.0, 0);
          meshSize.set(0.02, 0.02, 0.02);
        }

        const entry: AnatomicalCatalogEntry = {
          id,
          raw,
          name: `${raw} (Custom GLB)`,
          file: file.name,
          src: 'Custom Upload',
          layer: 'viscera',
          sys: 'custom',
          sub: 'Custom Uploaded GLB',
          focus: null as OrganExplorationId | null,
          side: 'midline',
          reg: 'Custom Imported Asset',
          pos: [
            Math.round(center.x * 1000) / 1000,
            Math.round(center.y * 1000) / 1000,
            Math.round(center.z * 1000) / 1000,
          ],
          mm: Math.round(meshSize.length() * 10000) / 10,
        };

        const customDiag = Math.max(0.015, meshSize.length());
        const rec: LoadedMeshRecord = {
          id,
          mesh: child,
          sharedMaterial: material,
          overrideMaterial: null,
          baseColor: baseColor.clone(),
          basePos: child.position.clone(),
          originalPos: child.position.clone(),
          originalRotation: child.rotation.clone(),
          originalScale: child.scale.clone(),
          explodeDir: new THREE.Vector3(0, 0.08, 0.25),
          restWorldCenter: center.clone(),
          restWorldSize: meshSize.clone(),
          boundingVolume: Math.max(1e-7, meshSize.x * meshSize.y * meshSize.z),
          boundingDiagonal: customDiag,
          boundingRadius: Math.max(0.012, customDiag * 0.5),
          gridTargetPos: child.position.clone(),
          hasGridTarget: false,
          entry,
          extraPrimitives: [],
        };
        this.recordsById.set(id, rec);
        this.clickableMeshes.push(child);
        addedEntries.push(entry);
      });

      this.fileGroups.set(group.name, group);
      this.rootGroup.add(group);
      return addedEntries;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  public disposeUnneededFiles(keepFiles: Set<string>): number {
    let disposedCount = 0;
    this.fileGroups.forEach((group, file) => {
      if (file.startsWith('custom_') || keepFiles.has(file)) return;
      this.rootGroup.remove(group);
      this.disposeGroupResources(group);
      this.fileGroups.delete(file);
      this.loadedFiles.delete(file);
      disposedCount += 1;
    });
    return disposedCount;
  }

  private disposeRawMaterialAndTextures(mat: THREE.Material | THREE.Material[] | undefined): void {
    if (!mat) return;
    const list = Array.isArray(mat) ? mat : [mat];
    const sharedTex = new Set<THREE.Texture | null>([
      this.textures.boneBump,
      this.textures.muscleBump,
      this.textures.visceralBump,
    ]);
    for (const m of list) {
      const rec = m as unknown as Record<string, unknown>;
      for (const texKey of ['map', 'bumpMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
        const tex = rec[texKey];
        if (tex instanceof THREE.Texture && !sharedTex.has(tex)) {
          tex.dispose();
        }
      }
      m.dispose();
    }
  }

  private disposeGroupResources(group: THREE.Group): void {
    const removedMeshes = new Set<THREE.Mesh>();
    group.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry?.dispose();
        removedMeshes.add(child);
        const id = child.userData.structureId as string | undefined;
        if (id) {
          const rec = this.recordsById.get(id);
          if (rec) {
            if (rec.overrideMaterial) {
              rec.overrideMaterial.dispose();
              rec.overrideMaterial = null;
            }
            for (const sub of rec.extraPrimitives) {
              if (sub.overrideMaterial) {
                sub.overrideMaterial.dispose();
                sub.overrideMaterial = null;
              }
            }
            this.recordsById.delete(id);
          }
        }
        child.userData = {};
      }
    });
    if (removedMeshes.size > 0) {
      let writeIdx = 0;
      for (let i = 0; i < this.clickableMeshes.length; i++) {
        const m = this.clickableMeshes[i];
        if (!removedMeshes.has(m)) {
          this.clickableMeshes[writeIdx++] = m;
        }
      }
      this.clickableMeshes.length = writeIdx;
    }
    group.clear();
  }

  private inferFallbackLayer(file: string, rawName: string): DissectionLayerId {
    if (file.startsWith('01') || file.startsWith('03') || file.includes('Pelvis') || file.includes('Vertebrae')) {
      return 'bones-joints';
    }
    if (file.startsWith('02')) return 'muscle-insertions';
    if (file.startsWith('04')) {
      if (/^(platysma|tensor fasciae latae)\b/i.test(rawName)) return 'superficial-muscles';
      if (OUTER_FASCIA_WRAPPER_RE.test(rawName)) return 'deep-fascia';
      return 'deep-muscles';
    }
    if (file.startsWith('05') || file.includes('Heart') || file.includes('Vasculature')) {
      return /vein|vena cava|sinus|jugular|saphenous/i.test(rawName) ? 'veins' : 'arteries';
    }
    if (file.startsWith('06') || file.includes('Spleen') || file.includes('Thymus') || file.includes('Tonsil')) {
      return 'lymphoid';
    }
    if (file.startsWith('07') || file.includes('Brain') || file.includes('Spinal_Cord')) return 'nerves';
    if (file.startsWith('09') || file.includes('Skin')) return 'skin';
    return 'viscera';
  }

  private inferFallbackSys(file: string, rawName: string): AnatomicalCatalogEntry['sys'] {
    if (file.startsWith('01') || file.startsWith('03') || file.includes('Pelvis') || file.includes('Vertebrae')) {
      return 'skeletal';
    }
    if (file.startsWith('02') || file.startsWith('04')) return 'muscular';
    if (file.startsWith('05') || file.includes('Heart') || file.includes('Vasculature')) {
      return 'cardiovascular';
    }
    if (file.startsWith('06') || file.includes('Spleen') || file.includes('Thymus') || file.includes('Tonsil')) {
      return 'lymphatic';
    }
    if (file.startsWith('07') || file.includes('Brain') || file.includes('Spinal_Cord')) return 'nervous';
    if (file.startsWith('09') || file.includes('Skin')) return 'integumentary';
    if (/lung|trachea|bronch|larynx/i.test(rawName)) return 'respiratory';
    if (/kidney|ureter|bladder/i.test(rawName)) return 'urinary';
    if (/uterus|ovary|vagina|prostate|mammary|fallopian/i.test(rawName)) return 'reproductive';
    return 'digestive';
  }

  public dispose(): void {
    this.generation += 1;
    this.fileGroups.forEach((group) => {
      this.disposeGroupResources(group);
    });
    this.fileGroups.clear();
    this.recordsById.clear();
    this.clickableMeshes.length = 0;
    this.loadedFiles.clear();
    this.loadingFiles.clear();
    this.failedFiles.clear();
    this.materialPool.dispose();
    this.dracoLoader.dispose();
  }
}
