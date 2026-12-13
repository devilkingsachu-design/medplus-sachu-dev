import * as THREE from 'three';
import { DissectionLayerId } from '../types/medical';

export interface ProceduralMicroTextures {
  boneBump: THREE.CanvasTexture | null;
  muscleBump: THREE.CanvasTexture | null;
  visceralBump: THREE.CanvasTexture | null;
  dispose: () => void;
}

function createNoiseCanvas(
  size: number,
  drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    drawFn(ctx, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralMicroTextures(lightweightMobile = false): ProceduralMicroTextures {
  // On mobile WebViews, skip allocating procedural CanvasTexture GPU memory
  if (lightweightMobile) {
    return {
      boneBump: null,
      muscleBump: null,
      visceralBump: null,
      dispose: () => {},
    };
  }

  const boneBump = createNoiseCanvas(256, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1800; i++) {
      const x = (i * 73) % w;
      const y = (i * 137 + Math.floor(i / 40) * 19) % h;
      const shade = 105 + (i % 50);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(x, y, 2, 1 + (i % 3));
    }
  });

  const muscleBump = createNoiseCanvas(256, (ctx, w, h) => {
    ctx.fillStyle = '#7c7c7c';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) {
      const v = 110 + Math.round(Math.sin(y * 0.45) * 18);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, w, 1);
    }
    for (let i = 0; i < 600; i++) {
      const x = (i * 53) % w;
      const y = (i * 97) % h;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x, y, 14, 1);
    }
  });

  const visceralBump = createNoiseCanvas(256, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const x = (i * 89) % w;
      const y = (i * 149) % h;
      const r = 1 + (i % 3);
      const shade = i % 2 === 0 ? 142 : 114;
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.45)`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  return {
    boneBump,
    muscleBump,
    visceralBump,
    dispose: () => {
      boneBump.dispose();
      muscleBump.dispose();
      visceralBump.dispose();
    },
  };
}

export interface CalibratedMaterialSpec {
  hex: number;
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  sheen: number;
  bumpMap: THREE.Texture | null;
  bumpScale: number;
}

export interface CalibratedMaterialResult {
  material: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  baseRoughness: number;
  baseClearcoat: number;
}

export function resolveAnatomicalMaterialSpec(
  glbFile: string,
  nodeName: string,
  sourceMat: THREE.Material | undefined,
  textures: ProceduralMicroTextures
): CalibratedMaterialSpec {
  const matName = (sourceMat?.name || '').toLowerCase();
  const nl = nodeName.toLowerCase();
  const f = glbFile.toLowerCase();

  let hex = 0xc9b8a8;
  let roughness = 0.52;
  let metalness = 0.02;
  let clearcoat = 0.15;
  const clearcoatRoughness = 0.35;
  let sheen = 0;
  let bumpMap: THREE.Texture | null = null;
  let bumpScale = 0.0015;

  let existingHex: number | null = null;
  if (sourceMat && 'color' in sourceMat && (sourceMat as THREE.MeshStandardMaterial).color) {
    const c = (sourceMat as THREE.MeshStandardMaterial).color;
    if (c.r < 0.96 || c.g < 0.96 || c.b < 0.96) {
      existingHex = c.getHex();
    }
  }

  // 1. Kidneys (Male & Female NIH HuBMAP)
  if (f.includes('kidney')) {
    if (/pyramid|papilla/i.test(nl)) {
      hex = 0x722026;
      roughness = 0.34;
      clearcoat = 0.48;
      bumpMap = textures.visceralBump;
      bumpScale = 0.0015;
    } else if (/cortex|column/i.test(nl)) {
      hex = 0x9e3a33;
      roughness = 0.36;
      clearcoat = 0.45;
      bumpMap = textures.visceralBump;
      bumpScale = 0.0016;
    } else if (/capsule|hilum/i.test(nl)) {
      hex = 0xb56558;
      roughness = 0.3;
      clearcoat = 0.52;
    } else {
      hex = 0x8f332e;
      roughness = 0.35;
      clearcoat = 0.45;
    }
  }
  // 2. Female Pelvis & Vertebrae (NIH HuBMAP)
  else if (f.includes('vh_f_pelvis') || f.includes('vh_f_vertebrae')) {
    if (/spongy/i.test(nl)) {
      hex = 0xc9a888;
      roughness = 0.65;
      bumpMap = textures.boneBump;
      bumpScale = 0.0028;
    } else {
      hex = 0xe7dec9;
      roughness = 0.56;
      clearcoat = 0.08;
      bumpMap = textures.boneBump;
      bumpScale = 0.0022;
    }
  }
  // 3. Female Skin Envelope
  else if (f.includes('vh_f_skin')) {
    hex = 0xd9a88f;
    roughness = 0.58;
    clearcoat = 0.1;
    sheen = 0.15;
  }
  // 4. Female Mammary Glands
  else if (f.includes('vh_f_mammary')) {
    if (/adipose|fat/i.test(nl)) {
      hex = 0xd4a48a;
      roughness = 0.6;
      clearcoat = 0.08;
      bumpMap = null;
    } else if (/lactiferous|duct|sinus/i.test(nl)) {
      hex = 0xe3849c;
      roughness = 0.28;
      clearcoat = 0.52;
    } else if (/cooper|suspensory|ligament/i.test(nl)) {
      hex = 0xe5dfd3;
      roughness = 0.42;
      sheen = 0.25;
    } else if (/areola|nipple/i.test(nl)) {
      hex = 0xbe7e74;
      roughness = 0.5;
      clearcoat = 0.14;
    } else {
      hex = 0xd98a9a;
      roughness = 0.36;
      clearcoat = 0.38;
      bumpMap = textures.visceralBump;
      bumpScale = 0.0024;
    }
  }
  // 5. Female Reproductive Organs & Ligaments
  else if (
    f.includes('vh_f_uterus') ||
    f.includes('vh_f_ovary') ||
    f.includes('vh_f_fallopian') ||
    f.includes('vh_f_vagina') ||
    f.includes('vh_f_ligaments_uterus')
  ) {
    if (f.includes('vh_f_ovary')) {
      hex = 0xe6cfa8;
      roughness = 0.42;
      clearcoat = 0.36;
      bumpMap = textures.visceralBump;
      bumpScale = 0.0022;
    } else if (f.includes('vh_f_ligaments')) {
      hex = 0xdad2c4;
      roughness = 0.42;
      sheen = 0.28;
      clearcoat = 0.18;
    } else if (/endometri/i.test(nl)) {
      hex = 0xb83748;
      roughness = 0.32;
      clearcoat = 0.5;
    } else if (/cervix|os/i.test(nl)) {
      hex = 0xc96975;
      roughness = 0.36;
      clearcoat = 0.44;
    } else if (f.includes('vh_f_vagina')) {
      hex = 0xbe616d;
      roughness = 0.38;
      clearcoat = 0.42;
    } else {
      hex = 0xcf6a76;
      roughness = 0.38;
      clearcoat = 0.44;
      bumpMap = textures.muscleBump;
      bumpScale = 0.0018;
    }
  }
  // 6. NIH Female Heart, Vasculature, Uterus Vasculature & Z-Anatomy Cardiovascular
  else if (
    f.includes('vh_f_heart') ||
    f.includes('vh_f_blood_vasculature') ||
    glbFile === '05_cardiovascular.glb'
  ) {
    const isPulmArtery =
      /pulmonary trunk|pulmonary artery|segmental artery of.*lung|lobar artery/i.test(nl) ||
      matName === 'pulmonary artery';
    const isPulmVein = /pulmonary vein/i.test(nl) || matName === 'pulmonary vein';
    const isValve =
      /leaflet|valve|chordae|mitral|tricuspid/i.test(nl) ||
      matName === 'cartilage' ||
      matName === 'ligament';
    const isVein =
      /vein|venous|vena cava|sinus|azygos|jugular|saphenous|basilic|cephalic|tributar/i.test(nl) ||
      matName === 'vein';

    if (isValve) {
      hex = 0xede7db;
      roughness = 0.28;
      clearcoat = 0.55;
    } else if (isPulmArtery) {
      hex = 0x4553c4;
      roughness = 0.36;
      clearcoat = 0.42;
      bumpMap = textures.visceralBump;
      bumpScale = 0.0012;
    } else if (isPulmVein) {
      hex = 0xc9262e;
      roughness = 0.36;
      clearcoat = 0.42;
    } else if (isVein) {
      hex = 0x1e4fd1;
      roughness = 0.36;
      clearcoat = 0.42;
      bumpMap = textures.visceralBump;
      bumpScale = 0.0012;
    } else if (/ventricle|atrium|papillary muscle|septum/i.test(nl)) {
      hex = /right (ventricle|atrium)/i.test(nl) ? 0x9b2c3b : 0xb32028;
      roughness = 0.42;
      clearcoat = 0.38;
      bumpMap = textures.muscleBump;
      bumpScale = 0.0022;
    } else {
      hex = 0xc61f26;
      roughness = 0.34;
      clearcoat = 0.44;
      bumpMap = textures.visceralBump;
      bumpScale = 0.0012;
    }
  }
  // 7. NIH Female Allen Brain & Spinal Cord
  else if (f.includes('allen_f_brain') || f.includes('vh_f_spinal_cord')) {
    if (/ventricle|aqueduct/i.test(nl)) {
      hex = 0x5eb8d9;
      roughness = 0.18;
      clearcoat = 0.72;
    } else if (/cerebell/i.test(nl)) {
      hex = 0xc4928c;
      roughness = 0.38;
      clearcoat = 0.36;
      bumpMap = textures.visceralBump;
      bumpScale = 0.0024;
    } else if (f.includes('vh_f_spinal_cord')) {
      hex = 0xeab949;
      roughness = 0.35;
      clearcoat = 0.32;
    } else {
      hex = 0xd6a6a0;
      roughness = 0.34;
      clearcoat = 0.4;
      bumpMap = textures.visceralBump;
      bumpScale = 0.0018;
    }
  }
  // 8. NIH Female Spleen / Thymus / Tonsils
  else if (f.includes('vh_f_spleen') || f.includes('vh_f_thymus') || f.includes('vh_f_tonsil')) {
    if (f.includes('vh_f_spleen')) {
      hex = 0x6b1d2e;
      roughness = 0.32;
      clearcoat = 0.54;
      bumpMap = textures.visceralBump;
      bumpScale = 0.0018;
    } else {
      hex = 0xd4a498;
      roughness = 0.38;
      clearcoat = 0.42;
    }
  }
  // 9. NIH Female Lung / Trachea / Bronchus / Larynx / Liver / GI / Bladder / Ureter
  else if (
    f.includes('vh_f_lung') ||
    f.includes('vh_f_trachea') ||
    f.includes('vh_f_main_bronchus') ||
    f.includes('vh_f_larynx')
  ) {
    if (f.includes('vh_f_lung')) {
      hex = 0xd4878d;
      roughness = 0.42;
      clearcoat = 0.34;
      bumpMap = textures.visceralBump;
      bumpScale = 0.002;
    } else {
      hex = 0x99bfd1;
      roughness = 0.34;
      clearcoat = 0.4;
    }
  } else if (f.includes('vh_f_liver')) {
    hex = 0x6f2620;
    roughness = 0.3;
    clearcoat = 0.56;
    bumpMap = textures.visceralBump;
    bumpScale = 0.0016;
  } else if (f.includes('vh_f_gallbladder') || f.includes('vh_f_biliary')) {
    hex = 0x3b6e3c;
    roughness = 0.26;
    clearcoat = 0.62;
  } else if (f.includes('vh_f_pancreas')) {
    hex = 0xd9a857;
    roughness = 0.42;
    clearcoat = 0.38;
    bumpMap = textures.visceralBump;
    bumpScale = 0.0024;
  } else if (f.includes('vh_f_small_intestine') || f.includes('vh_f_large_intestine')) {
    hex = 0xc78971;
    roughness = 0.38;
    clearcoat = 0.44;
    bumpMap = textures.visceralBump;
    bumpScale = 0.0022;
  } else if (f.includes('vh_f_ureter') || f.includes('vh_f_urinary_bladder')) {
    hex = 0xc98b6b;
    roughness = 0.36;
    clearcoat = 0.46;
  }
  // 10. Z-Anatomy Standard Packs
  else if (glbFile === '01_skeletal.glb') {
    if (matName.includes('cartilage') || /cartilage/i.test(nl)) {
      hex = 0xa2c6d8;
      roughness = 0.28;
      clearcoat = 0.48;
      bumpMap = textures.visceralBump;
      bumpScale = 0.0008;
    } else if (matName.includes('teeth') || matName.includes('dentine')) {
      hex = 0xf4efe4;
      roughness = 0.2;
      clearcoat = 0.65;
    } else if (matName.includes('suture')) {
      hex = 0xc5b8a1;
      roughness = 0.72;
      clearcoat = 0.05;
    } else {
      hex = 0xe5dcc8;
      roughness = 0.58;
      clearcoat = 0.08;
      bumpMap = textures.boneBump;
      bumpScale = 0.0022;
    }
  } else if (glbFile === '02_muscle_insertions.glb') {
    if (nl.endsWith('.ol') || nl.endsWith('.or') || matName.includes('origin')) {
      hex = 0xd93838;
      roughness = 0.48;
      clearcoat = 0.22;
    } else {
      hex = 0x2b6cb0;
      roughness = 0.48;
      clearcoat = 0.22;
    }
  } else if (glbFile === '03_joints.glb') {
    if (matName.includes('cartilage') || /meniscus|labrum|disc/i.test(nl)) {
      hex = 0x9ec5d8;
      roughness = 0.28;
      clearcoat = 0.45;
    } else if (matName.includes('fat')) {
      hex = 0xd8a84e;
      roughness = 0.42;
      clearcoat = 0.35;
    } else if (matName.includes('capsule')) {
      hex = 0xd4ccbe;
      roughness = 0.48;
      clearcoat = 0.18;
    } else {
      hex = 0xe3dac9;
      roughness = 0.44;
      sheen = 0.25;
    }
  } else if (glbFile === '04_muscles.glb') {
    const isTensorMuscle = /tensor fasciae latae/i.test(nl) && matName !== 'tendon' && matName !== 'fascia';
    if (matName.includes('bursa') || /\bbursa\b/i.test(nl)) {
      hex = 0x5ba3b8;
      roughness = 0.24;
      clearcoat = 0.55;
    } else if (
      !isTensorMuscle &&
      (matName === 'tendon' ||
        matName === 'fascia' ||
        /\b(tendon|aponeurosis|retinaculum|sheath|linea alba)\b|\bfascia(\s|\.|$)|fascia lata/i.test(nl))
    ) {
      hex = matName === 'fascia' ? 0xd2d6dc : 0xe3ddd3;
      roughness = 0.38;
      clearcoat = 0.25;
      sheen = 0.35;
    } else if (matName === 'ligament' || matName === 'articular capsule' || matName.includes('capsule')) {
      hex = 0xdcd4c6;
      roughness = 0.44;
    } else {
      hex = 0xa42d2f;
      roughness = 0.55;
      clearcoat = 0.16;
      sheen = 0.25;
      bumpMap = textures.muscleBump;
      bumpScale = 0.0028;
    }
  } else if (glbFile === '06_lymphoid.glb') {
    hex = matName.includes('gland') || matName.includes('organ') ? 0x3b8c58 : 0x4fb370;
    roughness = 0.34;
    clearcoat = 0.45;
    bumpMap = textures.visceralBump;
    bumpScale = 0.0015;
  } else if (glbFile === '07_nervous_sense.glb') {
    if (matName.includes('cornea') || /cornea|lens|anterior chamber/i.test(nl)) {
      hex = 0xdbeafe;
      roughness = 0.1;
      clearcoat = 0.85;
    } else if (matName.includes('iris') || matName.includes('eye')) {
      hex = existingHex ?? 0x4b749f;
      roughness = 0.25;
      clearcoat = 0.7;
    } else if (matName.includes('lcr') || /ventricle|aqueduct/i.test(nl)) {
      hex = 0x5eb8d9;
      roughness = 0.18;
      clearcoat = 0.75;
    } else if (/cerebell/i.test(nl) || matName === 'cerebellum') {
      hex = 0xc4928c;
      roughness = 0.38;
      clearcoat = 0.36;
      bumpMap = textures.visceralBump;
      bumpScale = 0.0025;
    } else if (
      /gyrus|sulcus|lobe|cortex|brain|hippocampus|thalamus|pons|medulla oblongata|corpus callosum|insula/i.test(
        nl
      ) &&
      !/nerve/i.test(nl)
    ) {
      hex = 0xd6a6a0;
      roughness = 0.34;
      clearcoat = 0.42;
      bumpMap = textures.visceralBump;
      bumpScale = 0.0018;
    } else {
      hex = 0xeab949;
      roughness = 0.36;
      clearcoat = 0.3;
    }
  } else if (glbFile === '08_visceral.glb') {
    if (/liver|segment of liver/i.test(nl)) {
      hex = 0x6f2620;
      roughness = 0.3;
      clearcoat = 0.56;
      bumpMap = textures.visceralBump;
      bumpScale = 0.0016;
    } else if (/gallbladder|bile duct/i.test(nl)) {
      hex = 0x3b6e3c;
      roughness = 0.26;
      clearcoat = 0.62;
    } else if (/trachea|bronch/i.test(nl)) {
      hex = 0x99bfd1;
      roughness = 0.34;
      clearcoat = 0.4;
    } else if (/lung|pleura/i.test(nl)) {
      hex = 0xd4878d;
      roughness = 0.42;
      clearcoat = 0.34;
      bumpMap = textures.visceralBump;
      bumpScale = 0.002;
    } else if (/stomach|oesophagus|pharynx|tongue|palate/i.test(nl)) {
      hex = 0xc97362;
      roughness = 0.36;
      clearcoat = 0.48;
      bumpMap = textures.visceralBump;
      bumpScale = 0.002;
    } else if (/colon|duodenum|jejunum|appendix|intestin/i.test(nl)) {
      hex = 0xc78971;
      roughness = 0.38;
      clearcoat = 0.44;
      bumpMap = textures.visceralBump;
      bumpScale = 0.0022;
    } else if (/pancreas/i.test(nl)) {
      hex = 0xd9a857;
      roughness = 0.42;
      clearcoat = 0.38;
      bumpMap = textures.visceralBump;
      bumpScale = 0.0024;
    } else if (/thyroid|parathyroid|suprarenal|hypophysis|pineal/i.test(nl)) {
      hex = /suprarenal/i.test(nl) ? 0xc89538 : 0xa64642;
      roughness = 0.36;
      clearcoat = 0.45;
    } else if (/ureter|bladder|urethra/i.test(nl)) {
      hex = 0xc98b6b;
      roughness = 0.38;
      clearcoat = 0.45;
    } else if (/prostate|testis|epididymis|ductus|seminal|penis/i.test(nl)) {
      hex = 0xb97468;
      roughness = 0.4;
      clearcoat = 0.42;
    } else if (/omentum|mesocolon|meso-appendix/i.test(nl)) {
      hex = 0xdec273;
      roughness = 0.44;
      clearcoat = 0.32;
    } else {
      hex = existingHex ?? 0xc87a68;
      roughness = 0.38;
      clearcoat = 0.4;
    }
  } else if (glbFile === '09_regions.glb') {
    if (matName.includes('nail')) {
      hex = 0xead4cc;
      roughness = 0.25;
      clearcoat = 0.55;
    } else if (matName.includes('black') || /hairs of head|eyebrow|eyelashes|\bhair\b/i.test(nl)) {
      hex = 0x261a14;
      roughness = 0.72;
      clearcoat = 0.06;
    } else {
      hex = 0xd4a48a;
      roughness = 0.62;
      clearcoat = 0.08;
    }
  } else if (existingHex !== null) {
    hex = existingHex;
  }

  return {
    hex,
    roughness,
    metalness,
    clearcoat,
    clearcoatRoughness,
    sheen,
    bumpMap,
    bumpScale,
  };
}

export function calibrateAnatomicalMaterial(
  glbFile: string,
  nodeName: string,
  sourceMat: THREE.Material | undefined,
  textures: ProceduralMicroTextures,
  clipPlanes: THREE.Plane[],
  lightweightMobile = false
): CalibratedMaterialResult {
  const spec = resolveAnatomicalMaterialSpec(glbFile, nodeName, sourceMat, textures);
  const baseColor = new THREE.Color(spec.hex);
  const isMineral = glbFile === '01_skeletal.glb' || glbFile.includes('Pelvis') || glbFile.includes('Vertebrae');
  const sssIntensity = isMineral ? 0.025 : 0.055;

  const material = new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness: spec.roughness,
    metalness: spec.metalness,
    emissive: baseColor,
    emissiveIntensity: sssIntensity,
    bumpMap: lightweightMobile ? null : spec.bumpMap,
    bumpScale: !lightweightMobile && spec.bumpMap ? spec.bumpScale : 0,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    clippingPlanes: clipPlanes,
    clipShadows: false,
    side: THREE.DoubleSide,
  });

  return {
    material,
    baseColor,
    baseRoughness: spec.roughness,
    baseClearcoat: 0,
  };
}

/**
 * Shared solid PBR MeshStandardMaterial pool (~30-45 materials across 3,900+ anatomical meshes)
 * ensuring smooth shading, subtle subsurface warmth, zero alpha-sorting artifacts, and low mobile RAM.
 */
export class SharedAnatomicalMaterialPool {
  private readonly pool = new Map<string, THREE.MeshStandardMaterial>();
  private readonly textures: ProceduralMicroTextures;
  private readonly clipPlanes: THREE.Plane[];
  private readonly lightweightMobile: boolean;

  constructor(
    textures: ProceduralMicroTextures,
    clipPlanes: THREE.Plane[],
    lightweightMobile: boolean
  ) {
    this.textures = textures;
    this.clipPlanes = clipPlanes;
    this.lightweightMobile = lightweightMobile;
  }

  public getMaterialCount(): number {
    return this.pool.size;
  }

  public getSharedMaterial(
    layerId: DissectionLayerId,
    glbFile: string,
    nodeName: string,
    sourceMat: THREE.Material | undefined
  ): { material: THREE.MeshStandardMaterial; baseColor: THREE.Color } {
    const spec = resolveAnatomicalMaterialSpec(glbFile, nodeName, sourceMat, this.textures);
    const bumpCode =
      !this.lightweightMobile && spec.bumpMap === this.textures.boneBump
        ? 'b'
        : !this.lightweightMobile && spec.bumpMap === this.textures.muscleBump
          ? 'm'
          : !this.lightweightMobile && spec.bumpMap === this.textures.visceralBump
            ? 'v'
            : 'n';

    const key = `${layerId}:${spec.hex.toString(16)}:${Math.round(spec.roughness * 20)}:${bumpCode}`;

    let mat = this.pool.get(key);
    if (!mat) {
      const color = new THREE.Color(spec.hex);
      const isMineral =
        layerId === 'bones-joints' ||
        glbFile === '01_skeletal.glb' ||
        glbFile.includes('Pelvis') ||
        glbFile.includes('Vertebrae');
      const sssIntensity = isMineral ? 0.025 : 0.055;

      mat = new THREE.MeshStandardMaterial({
        color,
        roughness: spec.roughness,
        metalness: spec.metalness,
        emissive: color,
        emissiveIntensity: sssIntensity,
        bumpMap: this.lightweightMobile ? null : spec.bumpMap,
        bumpScale: !this.lightweightMobile && spec.bumpMap ? spec.bumpScale : 0,
        transparent: false,
        opacity: 1.0,
        depthWrite: true,
        clippingPlanes: this.clipPlanes,
        clipShadows: false,
        side: THREE.DoubleSide,
      });
      this.pool.set(key, mat);
    }

    return {
      material: mat,
      baseColor: mat.color,
    };
  }

  public dispose(): void {
    this.pool.forEach((mat) => mat.dispose());
    this.pool.clear();
  }
}
