import * as THREE from 'three';
import { DissectionLayerId, MBBSSystemKey } from '../types/medical';
import {
  computeWorldShiftToLocalPos,
  LoadedMeshRecord,
} from './anatomyLoader';

export interface SystemLegendInfo {
  title: string;
  subtitle: string;
  items: Array<{ label: string; color: string }>;
}

type SurfaceKind =
  | 'heart'
  | 'valve'
  | 'artery'
  | 'vein'
  | 'lung'
  | 'airway'
  | 'viscera_wet'
  | 'muscle_belly'
  | 'tendon_fascia'
  | 'bone_ivory'
  | 'cartilage'
  | 'nerve_tissue'
  | 'ocular_cornea'
  | 'skin_surface';

type PulseKind = 'none' | 'cardiac' | 'valve' | 'neural' | 'muscle' | 'endocrine' | 'lymph';

interface PooledPhysicalEntry {
  material: THREE.MeshPhysicalMaterial;
  baseEmissiveHex: number;
  baseEmissiveIntensity: number;
  pulseKind: PulseKind;
}

interface PrimitiveHost {
  mesh: THREE.Mesh;
  sharedMaterial: THREE.MeshStandardMaterial;
  overrideMaterial: THREE.MeshStandardMaterial | null;
  originalPos: THREE.Vector3;
  originalScale: THREE.Vector3;
}

interface UpgradedPrimitiveBinding {
  prim: PrimitiveHost;
  rec: LoadedMeshRecord;
  pooledEntry: PooledPhysicalEntry;
}

type OrganRole =
  | 'heart_atrium'
  | 'heart_ventricle'
  | 'great_vessel'
  | 'valve_tricuspid'
  | 'valve_mitral'
  | 'valve_aortic'
  | 'valve_pulmonary'
  | 'lung_thoracic'
  | 'diaphragm'
  | 'gi_tract'
  | 'ureter'
  | 'muscle';

interface AnimatedOrganTarget {
  prim: PrimitiveHost;
  rec: LoadedMeshRecord;
  role: OrganRole;
  phaseOffset: number;
  pivotWorld: THREE.Vector3;
  originWorld: THREE.Vector3;
  radialOutDir: THREE.Vector3;
  flowAxisDir: THREE.Vector3;
}

interface FlowMarkerInstance {
  group: THREE.Group;
  phaseOffset: number;
  baseScale: number;
}

interface FlowPathTrack {
  curve: THREE.CatmullRomCurve3;
  speed: number;
  pulseMode: 'steady' | 'systolic' | 'diastolic_av' | 'inspiratory' | 'peristaltic';
  colorHex: number;
  markers: FlowMarkerInstance[];
  lineObj: THREE.Line | null;
}

interface RadialPulseNode {
  center: THREE.Vector3;
  ring: THREE.Mesh;
  core: THREE.Mesh;
  phaseOffset: number;
  maxRadius: number;
}

interface OrganicTexturePair {
  bumpMap: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  dispose: () => void;
}

const VALVE_LEAFLET_RE =
  /\b(atrioventricular valve|tricuspid|bicuspid|mitral|semilunar leaflet|coronary leaflet|non-coronary leaflet|pulmonary valve|aortic valve)\b/i;
const TRICUSPID_RE = /\b(right atrioventricular|tricuspid)\b/i;
const MITRAL_RE = /\b(left atrioventricular|mitral|bicuspid)\b/i;
const AORTIC_LEAFLET_RE = /\b(left coronary leaflet|right coronary leaflet|non-coronary leaflet|aortic valve)\b/i;
const PULMONARY_LEAFLET_RE = /\bpulmonary valve\b/i;

const ATRIUM_RE = /\b(atrium|auricle)\b/i;
const VENTRICLE_RE = /\b(ventricle|papillary|chordae|septum|myocard|heart)\b/i;
const HEART_MESH_RE =
  /\b(heart|myocardium|ventricle|ventricular|atrium|atrial|auricle|septum|papillary|chordae|mitral|tricuspid|bicuspid|atrioventricular valve|semilunar leaflet|coronary leaflet|non-coronary leaflet|aortic valve|pulmonary valve|coronary sinus|endocard|epicard|pericard)\b/i;
const ARTERY_MESH_RE =
  /\b(artery|arterial|arteries|aorta|aortic|carotid|subclavian|brachial|radial|ulnar|iliac|femoral|popliteal|tibial|coronary|celiac|mesenteric|renal artery|pulmonary vein)\b/i;
const VEIN_MESH_RE =
  /\b(vein|venous|veins|vena cava|jugular|basilic|cephalic|saphenous|azygos|portal|sinus|pulmonary trunk|pulmonary artery)\b/i;
const LUNG_THORACIC_RE =
  /\b(lung|lobe|pleura|pulmonary parenchyma|apex of lung|base of lung|bronchus|bronchial)\b/i;
const DIAPHRAGM_RE = /\bdiaphragm\b/i;
const GI_TRACT_RE =
  /\b(esophagus|oesophagus|stomach|duodenum|jejunum|ileum|colon|cecum|caecum|rectum|sigmoid|intestin)\b/i;
const URETER_RE = /\bureter\b/i;
const TENDON_RE =
  /\b(tendon|aponeurosis|fascia|retinaculum|ligament|iliotibial|linea alba|capsule|sheath)\b/i;
const CARTILAGE_RE = /\b(cartilage|meniscus|disc|labrum|costal|xiphoid)\b/i;
const EYE_CORNEA_RE = /\b(cornea|lens|eye|eyeball|sclera|iris|vitreous)\b/i;

function createProceduralOrganicTexturePair(
  kind: 'lobular_serosa' | 'striated_fiber',
  size = 128
): OrganicTexturePair {
  const height = new Float32Array(size * size);
  const twoPi = Math.PI * 2;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let h = 0.5;
      if (kind === 'striated_fiber') {
        // Muscle / myocardial striated fascicles + micro-vascular capillaries
        const fiber = Math.sin(v * twoPi * 18 + Math.sin(u * twoPi * 3) * 0.8) * 0.24;
        const fine = Math.sin(v * twoPi * 42 + u * twoPi * 4) * 0.1;
        const cross = Math.cos(u * twoPi * 6 + Math.sin(v * twoPi * 5) * 0.6) * 0.08;
        h = 0.5 + fiber + fine + cross;
      } else {
        // Alveolar / lobular serosal grain + fine vessel ripples
        const lob1 = Math.sin(u * twoPi * 7) * Math.cos(v * twoPi * 7) * 0.2;
        const lob2 = Math.sin((u + v) * twoPi * 13) * Math.sin((u - v) * twoPi * 11) * 0.14;
        const micro = Math.cos(u * twoPi * 29 + Math.sin(v * twoPi * 17)) * 0.08;
        h = 0.5 + lob1 + lob2 + micro;
      }
      height[y * size + x] = THREE.MathUtils.clamp(h, 0, 1);
    }
  }

  const bumpData = new Uint8Array(size * size * 4);
  const normalData = new Uint8Array(size * size * 4);
  const strength = kind === 'striated_fiber' ? 2.4 : 2.1;

  for (let y = 0; y < size; y++) {
    const ym1 = (y - 1 + size) % size;
    const yp1 = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm1 = (x - 1 + size) % size;
      const xp1 = (x + 1) % size;

      const idx = (y * size + x) * 4;
      const hv = Math.round(height[y * size + x] * 255);
      bumpData[idx] = hv;
      bumpData[idx + 1] = hv;
      bumpData[idx + 2] = hv;
      bumpData[idx + 3] = 255;

      const dX = (height[y * size + xp1] - height[y * size + xm1]) * strength;
      const dY = (height[yp1 * size + x] - height[ym1 * size + x]) * strength;
      const invLen = 1 / Math.sqrt(dX * dX + dY * dY + 1);
      const nx = -dX * invLen;
      const ny = -dY * invLen;
      const nz = invLen;

      normalData[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      normalData[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalData[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalData[idx + 3] = 255;
    }
  }

  const bumpMap = new THREE.DataTexture(bumpData, size, size, THREE.RGBAFormat);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(6, 6);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.needsUpdate = true;

  const normalMap = new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(6, 6);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.needsUpdate = true;

  return {
    bumpMap,
    normalMap,
    dispose: () => {
      bumpMap.dispose();
      normalMap.dispose();
    },
  };
}

function classifySurfaceKind(sysId: MBBSSystemKey, layer: DissectionLayerId, rawName: string): SurfaceKind {
  const nl = rawName.toLowerCase();
  if (sysId === 'cardiovascular') {
    if (VALVE_LEAFLET_RE.test(nl)) return 'valve';
    if (HEART_MESH_RE.test(nl)) return 'heart';
    if (layer === 'veins' || (VEIN_MESH_RE.test(nl) && !ARTERY_MESH_RE.test(nl))) return 'vein';
    return 'artery';
  }
  if (sysId === 'respiratory') {
    if (LUNG_THORACIC_RE.test(nl) && /lung|lobe|pleura/i.test(nl)) return 'lung';
    return 'airway';
  }
  if (sysId === 'muscular') {
    if (TENDON_RE.test(nl) || layer === 'deep-fascia' || layer === 'superficial-fascia') {
      return 'tendon_fascia';
    }
    return 'muscle_belly';
  }
  if (sysId === 'skeletal') {
    if (CARTILAGE_RE.test(nl)) return 'cartilage';
    return 'bone_ivory';
  }
  if (sysId === 'nervous') return 'nerve_tissue';
  if (sysId === 'sensory') {
    if (EYE_CORNEA_RE.test(nl)) return 'ocular_cornea';
    return 'nerve_tissue';
  }
  if (sysId === 'integumentary') return 'skin_surface';
  return 'viscera_wet';
}

function getPhysicalParamsForSurface(
  sysId: MBBSSystemKey,
  kind: SurfaceKind
): {
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  ior: number;
  sheen: number;
  sheenRoughness: number;
  sheenColorHex: number;
  baseEmissiveHex: number;
  baseEmissiveIntensity: number;
  envMapIntensity: number;
  normalScale: number;
  textureType: 'lobular_serosa' | 'striated_fiber' | 'none';
  pulseKind: PulseKind;
} {
  switch (kind) {
    case 'heart':
      return {
        roughness: 0.26,
        clearcoat: 0.78,
        clearcoatRoughness: 0.16,
        ior: 1.44,
        sheen: 0.44,
        sheenRoughness: 0.36,
        sheenColorHex: 0xffb3b3,
        baseEmissiveHex: 0x450a0a,
        baseEmissiveIntensity: 0.11,
        envMapIntensity: 1.42,
        normalScale: 0.32,
        textureType: 'striated_fiber',
        pulseKind: 'cardiac',
      };
    case 'valve':
      return {
        roughness: 0.22,
        clearcoat: 0.82,
        clearcoatRoughness: 0.14,
        ior: 1.45,
        sheen: 0.55,
        sheenRoughness: 0.32,
        sheenColorHex: 0xfef2f2,
        baseEmissiveHex: 0x521820,
        baseEmissiveIntensity: 0.14,
        envMapIntensity: 1.48,
        normalScale: 0.22,
        textureType: 'lobular_serosa',
        pulseKind: 'valve',
      };
    case 'artery':
      return {
        roughness: 0.28,
        clearcoat: 0.75,
        clearcoatRoughness: 0.18,
        ior: 1.43,
        sheen: 0.32,
        sheenRoughness: 0.4,
        sheenColorHex: 0xff9e9e,
        baseEmissiveHex: 0x3f0b0b,
        baseEmissiveIntensity: 0.09,
        envMapIntensity: 1.36,
        normalScale: 0.26,
        textureType: 'striated_fiber',
        pulseKind: 'none',
      };
    case 'vein':
      return {
        roughness: 0.3,
        clearcoat: 0.72,
        clearcoatRoughness: 0.19,
        ior: 1.42,
        sheen: 0.32,
        sheenRoughness: 0.42,
        sheenColorHex: 0x93c5fd,
        baseEmissiveHex: 0x0c1b3a,
        baseEmissiveIntensity: 0.09,
        envMapIntensity: 1.32,
        normalScale: 0.24,
        textureType: 'striated_fiber',
        pulseKind: 'none',
      };
    case 'lung':
      return {
        roughness: 0.3,
        clearcoat: 0.76,
        clearcoatRoughness: 0.18,
        ior: 1.42,
        sheen: 0.38,
        sheenRoughness: 0.38,
        sheenColorHex: 0xfbcfe8,
        baseEmissiveHex: 0x3b1220,
        baseEmissiveIntensity: 0.09,
        envMapIntensity: 1.36,
        normalScale: 0.34,
        textureType: 'lobular_serosa',
        pulseKind: 'none',
      };
    case 'airway':
      return {
        roughness: 0.32,
        clearcoat: 0.7,
        clearcoatRoughness: 0.2,
        ior: 1.43,
        sheen: 0.3,
        sheenRoughness: 0.42,
        sheenColorHex: 0xe0f2fe,
        baseEmissiveHex: 0x162436,
        baseEmissiveIntensity: 0.07,
        envMapIntensity: 1.28,
        normalScale: 0.24,
        textureType: 'lobular_serosa',
        pulseKind: 'none',
      };
    case 'tendon_fascia':
      return {
        roughness: 0.34,
        clearcoat: 0.45,
        clearcoatRoughness: 0.24,
        ior: 1.44,
        sheen: 0.7,
        sheenRoughness: 0.38,
        sheenColorHex: 0xf8fafc,
        baseEmissiveHex: 0x1e293b,
        baseEmissiveIntensity: 0.05,
        envMapIntensity: 1.24,
        normalScale: 0.26,
        textureType: 'striated_fiber',
        pulseKind: 'none',
      };
    case 'muscle_belly':
      return {
        roughness: 0.36,
        clearcoat: 0.46,
        clearcoatRoughness: 0.25,
        ior: 1.43,
        sheen: 0.62,
        sheenRoughness: 0.46,
        sheenColorHex: 0xffb4a8,
        baseEmissiveHex: 0x3b0b0c,
        baseEmissiveIntensity: 0.08,
        envMapIntensity: 1.28,
        normalScale: 0.35,
        textureType: 'striated_fiber',
        pulseKind: 'muscle',
      };
    case 'cartilage':
      return {
        roughness: 0.28,
        clearcoat: 0.56,
        clearcoatRoughness: 0.18,
        ior: 1.45,
        sheen: 0.28,
        sheenRoughness: 0.38,
        sheenColorHex: 0xe0f2fe,
        baseEmissiveHex: 0x0f172a,
        baseEmissiveIntensity: 0.04,
        envMapIntensity: 1.28,
        normalScale: 0.18,
        textureType: 'lobular_serosa',
        pulseKind: 'none',
      };
    case 'bone_ivory':
      return {
        roughness: 0.44,
        clearcoat: 0.18,
        clearcoatRoughness: 0.36,
        ior: 1.48,
        sheen: 0.12,
        sheenRoughness: 0.6,
        sheenColorHex: 0xfef3c7,
        baseEmissiveHex: 0x1c1710,
        baseEmissiveIntensity: 0.04,
        envMapIntensity: 1.18,
        normalScale: 0.2,
        textureType: 'none',
        pulseKind: 'none',
      };
    case 'nerve_tissue':
      return {
        roughness: 0.28,
        clearcoat: 0.72,
        clearcoatRoughness: 0.18,
        ior: 1.43,
        sheen: 0.34,
        sheenRoughness: 0.36,
        sheenColorHex: 0xfef08a,
        baseEmissiveHex: 0x2b2206,
        baseEmissiveIntensity: 0.09,
        envMapIntensity: 1.34,
        normalScale: 0.22,
        textureType: 'striated_fiber',
        pulseKind: 'neural',
      };
    case 'ocular_cornea':
      return {
        roughness: 0.14,
        clearcoat: 0.88,
        clearcoatRoughness: 0.08,
        ior: 1.46,
        sheen: 0.16,
        sheenRoughness: 0.26,
        sheenColorHex: 0xe0f2fe,
        baseEmissiveHex: 0x082f49,
        baseEmissiveIntensity: 0.08,
        envMapIntensity: 1.45,
        normalScale: 0.12,
        textureType: 'none',
        pulseKind: 'neural',
      };
    case 'skin_surface':
      return {
        roughness: 0.44,
        clearcoat: 0.24,
        clearcoatRoughness: 0.38,
        ior: 1.4,
        sheen: 0.36,
        sheenRoughness: 0.6,
        sheenColorHex: 0xfde2d6,
        baseEmissiveHex: 0x24120d,
        baseEmissiveIntensity: 0.04,
        envMapIntensity: 1.14,
        normalScale: 0.15,
        textureType: 'lobular_serosa',
        pulseKind: 'none',
      };
    case 'viscera_wet':
    default:
      return {
        roughness: 0.28,
        clearcoat: 0.75,
        clearcoatRoughness: 0.18,
        ior: 1.43,
        sheen: 0.35,
        sheenRoughness: 0.4,
        sheenColorHex: 0xfecdd3,
        baseEmissiveHex: 0x361116,
        baseEmissiveIntensity: 0.09,
        envMapIntensity: 1.38,
        normalScale: 0.3,
        textureType: 'lobular_serosa',
        pulseKind:
          sysId === 'endocrine'
            ? 'endocrine'
            : sysId === 'lymphatic'
              ? 'lymph'
              : 'none',
      };
  }
}

export function getSystemPhysiologyLegend(
  sysId: MBBSSystemKey | null,
  subName: string | null
): SystemLegendInfo | null {
  if (!sysId) return null;
  const subSuffix = subName ? ` (${subName})` : '';
  switch (sysId) {
    case 'cardiovascular':
      return {
        title: `72 BPM Lub-Dub Cycle${subSuffix}`,
        subtitle: 'Atrial & Ventricular Systole • Tricuspid / Mitral Valves',
        items: [
          { label: 'Oxygenated Arterial', color: '#ef4444' },
          { label: 'Deoxygenated Venous', color: '#3b82f6' },
        ],
      };
    case 'respiratory':
      return {
        title: `15 BPM Tidal Breathing${subSuffix}`,
        subtitle: 'Cohesive Thoracic Expansion • Tracheobronchial Airflow',
        items: [{ label: 'Inspired Airflow', color: '#22d3ee' }],
      };
    case 'nervous':
      return {
        title: `Action-Potential Conduction${subSuffix}`,
        subtitle: 'Corticospinal & Peripheral Nerve Signaling',
        items: [
          { label: 'Central Impulse', color: '#eab308' },
          { label: 'Peripheral Tract', color: '#22d3ee' },
        ],
      };
    case 'digestive':
      return {
        title: `GI Peristaltic Motility${subSuffix}`,
        subtitle: 'Segmental Wave • Alimentary Bolus Transit',
        items: [{ label: 'Chyme / Bolus Flow', color: '#fb923c' }],
      };
    case 'urinary':
      return {
        title: `Renal-Ureteric Filtration${subSuffix}`,
        subtitle: 'Ureteral Peristalsis • Bladder Drainage',
        items: [{ label: 'Urine Flow', color: '#facc15' }],
      };
    case 'lymphatic':
      return {
        title: `Lymphatic Return${subSuffix}`,
        subtitle: 'Node-to-Thoracic Duct Ascending Drainage',
        items: [{ label: 'Lymph Flow', color: '#22c55e' }],
      };
    case 'endocrine':
      return {
        title: `Endocrine Hormone Release${subSuffix}`,
        subtitle: 'Neuroendocrine & Glandular Secretion Pulse',
        items: [{ label: 'Hormone Release', color: '#f59e0b' }],
      };
    case 'muscular':
      return {
        title: `Myofascial Contraction${subSuffix}`,
        subtitle: 'Striated Sheen • Isometric Tension Wave',
        items: [{ label: 'Contraction Wave', color: '#f87171' }],
      };
    case 'skeletal':
      return {
        title: `Axial Biomechanical Axis${subSuffix}`,
        subtitle: 'Ivory Mineral Finish • Cranio-Pelvic Load Line',
        items: [{ label: 'Axial Load Axis', color: '#38bdf8' }],
      };
    case 'reproductive':
      return {
        title: `Pelvic Visceral Focus${subSuffix}`,
        subtitle: 'Wet Serosal Finish • Reproductive Tract Flow',
        items: [{ label: 'Reproductive Tract', color: '#ec4899' }],
      };
    case 'integumentary':
      return {
        title: `Cutaneous Surface Sheen${subSuffix}`,
        subtitle: 'Epidermal Hydration • Topographic Sweep',
        items: [{ label: 'Surface Sweep', color: '#fb7185' }],
      };
    case 'sensory':
      return {
        title: `Special Sensory Pathways${subSuffix}`,
        subtitle: 'Ocular Corneal Gloss • Optic & Auditory Relay',
        items: [{ label: 'Sensory Relay', color: '#38bdf8' }],
      };
    default:
      return null;
  }
}

export class SystemPhysiologyController {
  private readonly markerGroup: THREE.Group;
  private readonly studioLightRig: THREE.Group;
  private readonly physicalPool = new Map<string, PooledPhysicalEntry>();
  private upgradedPrims: UpgradedPrimitiveBinding[] = [];
  private animatedOrgans: AnimatedOrganTarget[] = [];
  private tracks: FlowPathTrack[] = [];
  private radialPulses: RadialPulseNode[] = [];
  private sharedResources: Array<{ dispose: () => void }> = [];
  private lobularTextures: OrganicTexturePair | null = null;
  private striatedTextures: OrganicTexturePair | null = null;
  private activeKey = '';
  private isActive = false;
  private lastExplodeCurrent = 0;

  private readonly _tmpVecA = new THREE.Vector3();
  private readonly _tmpVecB = new THREE.Vector3();
  private readonly _tmpTangent = new THREE.Vector3();
  private readonly _tmpShift = new THREE.Vector3();
  private readonly _upVec = new THREE.Vector3(0, 1, 0);
  private readonly _quatTmp = new THREE.Quaternion();

  constructor(scene: THREE.Scene) {
    this.markerGroup = new THREE.Group();
    this.markerGroup.name = 'system_physiology_fx_markers';
    this.markerGroup.userData.isStageHelper = true;
    this.markerGroup.visible = false;
    scene.add(this.markerGroup);

    this.studioLightRig = new THREE.Group();
    this.studioLightRig.name = 'system_physiology_studio_lights';
    this.studioLightRig.userData.isStageHelper = true;
    this.studioLightRig.visible = false;
    scene.add(this.studioLightRig);
  }

  public get hasActiveAnimation(): boolean {
    return this.isActive;
  }

  public sync(
    recordsById: Map<string, LoadedMeshRecord>,
    opts: {
      isolatedSystemId: MBBSSystemKey | null;
      isolatedSubCategory: string | null;
      isolatedId: string | null;
      selectedId: string | null;
      hiddenIds: Set<string>;
      clipPlane: string;
      renderBump: number;
      isLightweight: boolean;
    }
  ): void {
    const {
      isolatedSystemId,
      isolatedSubCategory,
      isolatedId,
      selectedId,
      hiddenIds,
      clipPlane,
      renderBump,
      isLightweight,
    } = opts;

    // Activate ONLY when one of the 12 Systems is isolated (not in single-structure isolate or normal mode)
    if (!isolatedSystemId || isolatedId !== null) {
      if (this.isActive || this.upgradedPrims.length > 0 || this.tracks.length > 0) {
        this.clear();
      }
      return;
    }

    const visibleSystemRecords: LoadedMeshRecord[] = [];
    recordsById.forEach((rec, id) => {
      if (rec.entry.sys !== isolatedSystemId) return;
      if (isolatedSubCategory !== null && (rec.entry.sub || 'General') !== isolatedSubCategory) {
        return;
      }
      if (hiddenIds.has(id) || !rec.mesh.visible) return;
      visibleSystemRecords.push(rec);
    });

    if (visibleSystemRecords.length === 0) {
      this.clear();
      return;
    }

    const nextKey = `${isolatedSystemId}|${isolatedSubCategory ?? 'ALL'}|${visibleSystemRecords.length}|${selectedId ?? ''}|${clipPlane}|${renderBump}`;
    if (this.isActive && this.activeKey === nextKey) {
      return;
    }

    this.clear();
    this.activeKey = nextKey;
    this.isActive = true;

    // Generate procedural organic normal & micro-bump CanvasTextures/DataTextures only while isolated
    const texSize = isLightweight ? 96 : 128;
    this.lobularTextures = createProceduralOrganicTexturePair('lobular_serosa', texSize);
    this.striatedTextures = createProceduralOrganicTexturePair('striated_fiber', texSize);

    // 1. Setup dedicated studio Key/Rim/Fill lighting rig around isolated system bounds
    this.setupStudioLightRig(isolatedSystemId, visibleSystemRecords);

    // 2. Upgrade isolated system's visible meshes to pooled MeshPhysicalMaterial + organic textures
    this.upgradeMaterialsAndCollectTargets(isolatedSystemId, visibleSystemRecords, selectedId);

    // 3. Build dynamic anatomical pathways & glowing directional markers
    this.buildSystemFlowPaths(isolatedSystemId, visibleSystemRecords, isLightweight);
    this.markerGroup.visible = true;
  }

  private setupStudioLightRig(sysId: MBBSSystemKey, records: LoadedMeshRecord[]): void {
    const sysBox = new THREE.Box3();
    const recBox = new THREE.Box3();
    for (const r of records) {
      recBox.setFromCenterAndSize(r.restWorldCenter, r.restWorldSize);
      sysBox.union(recBox);
    }
    const center = new THREE.Vector3(0, 1.0, 0);
    const size = new THREE.Vector3(0.5, 0.8, 0.4);
    if (!sysBox.isEmpty()) {
      sysBox.getCenter(center);
      sysBox.getSize(size);
    }
    const span = Math.max(0.35, size.length());

    // Specular Key Light (front-right-superior to ignite wet serosal clearcoat highlights)
    const keyLight = new THREE.DirectionalLight(0xfffaf2, 1.65);
    keyLight.position.set(center.x + span * 1.1, center.y + span * 1.25, center.z + span * 1.35);
    keyLight.target.position.copy(center);
    keyLight.userData.isStageHelper = true;
    keyLight.target.userData.isStageHelper = true;
    this.studioLightRig.add(keyLight);
    this.studioLightRig.add(keyLight.target);

    // Cool Rim Light (back-left to carve crisp translucent-feeling wet edges on #000000 backdrop)
    const rimColor =
      sysId === 'cardiovascular' || sysId === 'muscular'
        ? 0x7dd3fc
        : sysId === 'respiratory'
          ? 0xa5f3fc
          : 0xbae6fd;
    const rimLight = new THREE.DirectionalLight(rimColor, 1.45);
    rimLight.position.set(center.x - span * 1.2, center.y + span * 0.8, center.z - span * 1.4);
    rimLight.target.position.copy(center);
    rimLight.userData.isStageHelper = true;
    rimLight.target.userData.isStageHelper = true;
    this.studioLightRig.add(rimLight);
    this.studioLightRig.add(rimLight.target);

    // Subsurface-style Warm Fill Light (front-left-inferior to illuminate heart valves & visceral folds)
    const fillColor =
      sysId === 'skeletal'
        ? 0xfef3c7
        : sysId === 'nervous'
          ? 0xfde68a
          : 0xffc7bd;
    const fillLight = new THREE.DirectionalLight(fillColor, 0.92);
    fillLight.position.set(center.x - span * 1.0, center.y - span * 0.55, center.z + span * 1.15);
    fillLight.target.position.copy(center);
    fillLight.userData.isStageHelper = true;
    fillLight.target.userData.isStageHelper = true;
    this.studioLightRig.add(fillLight);
    this.studioLightRig.add(fillLight.target);

    this.studioLightRig.visible = true;
    this.sharedResources.push(keyLight, rimLight, fillLight);
  }

  private getOrCreatePhysicalMaterial(
    sharedMat: THREE.MeshStandardMaterial,
    sysId: MBBSSystemKey,
    surfaceKind: SurfaceKind,
    hasUv: boolean
  ): PooledPhysicalEntry {
    const key = `${sharedMat.uuid}|${sysId}|${surfaceKind}|${hasUv ? 'uv' : 'nouv'}`;
    const existing = this.physicalPool.get(key);
    if (existing) return existing;

    const params = getPhysicalParamsForSurface(sysId, surfaceKind);
    const procTex =
      hasUv && params.textureType === 'striated_fiber'
        ? this.striatedTextures
        : hasUv && params.textureType === 'lobular_serosa'
          ? this.lobularTextures
          : null;

    const phys = new THREE.MeshPhysicalMaterial({
      color: sharedMat.color.clone(),
      map: sharedMat.map,
      bumpMap: procTex ? procTex.bumpMap : sharedMat.bumpMap,
      bumpScale: procTex ? 0.0028 : sharedMat.bumpScale,
      normalMap: procTex ? procTex.normalMap : sharedMat.normalMap,
      normalScale: new THREE.Vector2(params.normalScale, params.normalScale),
      roughness: params.roughness,
      metalness: Math.min(sharedMat.metalness ?? 0.02, 0.05),
      clearcoat: params.clearcoat,
      clearcoatRoughness: params.clearcoatRoughness,
      ior: params.ior,
      sheen: params.sheen,
      sheenRoughness: params.sheenRoughness,
      sheenColor: new THREE.Color(params.sheenColorHex),
      emissive: new THREE.Color(params.baseEmissiveHex),
      emissiveIntensity: params.baseEmissiveIntensity,
      envMapIntensity: params.envMapIntensity,
      side: sharedMat.side,
      transparent: sharedMat.transparent,
      opacity: sharedMat.opacity,
      depthWrite: sharedMat.depthWrite,
      clippingPlanes: sharedMat.clippingPlanes,
      clipShadows: sharedMat.clipShadows,
    });

    const entry: PooledPhysicalEntry = {
      material: phys,
      baseEmissiveHex: params.baseEmissiveHex,
      baseEmissiveIntensity: params.baseEmissiveIntensity,
      pulseKind: params.pulseKind,
    };
    this.physicalPool.set(key, entry);
    return entry;
  }

  private computeGroupBoundingCenter(
    records: LoadedMeshRecord[],
    predicate: (r: LoadedMeshRecord) => boolean
  ): THREE.Vector3 {
    const unionBox = new THREE.Box3();
    const recBox = new THREE.Box3();
    for (const r of records) {
      if (!predicate(r)) continue;
      recBox.setFromCenterAndSize(r.restWorldCenter, r.restWorldSize);
      unionBox.union(recBox);
    }
    if (!unionBox.isEmpty()) {
      return unionBox.getCenter(new THREE.Vector3());
    }
    for (const r of records) {
      recBox.setFromCenterAndSize(r.restWorldCenter, r.restWorldSize);
      unionBox.union(recBox);
    }
    return unionBox.isEmpty()
      ? new THREE.Vector3(0, 1.25, 0)
      : unionBox.getCenter(new THREE.Vector3());
  }

  private upgradeMaterialsAndCollectTargets(
    sysId: MBBSSystemKey,
    records: LoadedMeshRecord[],
    selectedId: string | null
  ): void {
    // Shared Bounding-Box Centers computed ONCE on selection (never world origin 0,0,0)
    const heartCenter = this.computeGroupBoundingCenter(records, (r) =>
      HEART_MESH_RE.test(r.entry.raw)
    );
    const thoracicCenter = this.computeGroupBoundingCenter(
      records,
      (r) => LUNG_THORACIC_RE.test(r.entry.raw) || DIAPHRAGM_RE.test(r.entry.raw)
    );

    const atriumCenter = this.computeGroupBoundingCenter(records, (r) => ATRIUM_RE.test(r.entry.raw));
    const ventricleCenter = this.computeGroupBoundingCenter(records, (r) =>
      /\b(left ventricle|right ventricle)\b/i.test(r.entry.raw)
    );
    const avFlowAxis = new THREE.Vector3()
      .subVectors(ventricleCenter, atriumCenter);
    if (avFlowAxis.lengthSq() < 1e-6) {
      avFlowAxis.set(0.02, -0.95, 0.25);
    }
    avFlowAxis.normalize();

    const tricuspidCenter = this.computeGroupBoundingCenter(records, (r) =>
      TRICUSPID_RE.test(r.entry.raw)
    );
    const mitralCenter = this.computeGroupBoundingCenter(records, (r) =>
      MITRAL_RE.test(r.entry.raw)
    );
    const aorticValveCenter = this.computeGroupBoundingCenter(records, (r) =>
      AORTIC_LEAFLET_RE.test(r.entry.raw)
    );
    const pulmonaryValveCenter = this.computeGroupBoundingCenter(records, (r) =>
      PULMONARY_LEAFLET_RE.test(r.entry.raw)
    );

    const bindPrimitive = (rec: LoadedMeshRecord, prim: PrimitiveHost, surfaceKind: SurfaceKind) => {
      const hasUv = Boolean(prim.mesh.geometry?.attributes?.uv);
      const pooledEntry = this.getOrCreatePhysicalMaterial(
        prim.sharedMaterial,
        sysId,
        surfaceKind,
        hasUv
      );
      if (rec.id !== selectedId && !prim.overrideMaterial) {
        prim.mesh.material = pooledEntry.material;
      }
      this.upgradedPrims.push({ prim, rec, pooledEntry });

      const nl = rec.entry.raw.toLowerCase();

      if (sysId === 'cardiovascular') {
        if (VALVE_LEAFLET_RE.test(nl)) {
          let role: OrganRole = 'valve_tricuspid';
          let valveCenter = tricuspidCenter;
          let flowDir = avFlowAxis.clone();
          if (MITRAL_RE.test(nl)) {
            role = 'valve_mitral';
            valveCenter = mitralCenter;
          } else if (AORTIC_LEAFLET_RE.test(nl)) {
            role = 'valve_aortic';
            valveCenter = aorticValveCenter;
            flowDir = avFlowAxis.clone().negate(); // ventricular ejection upward into aorta
          } else if (PULMONARY_LEAFLET_RE.test(nl)) {
            role = 'valve_pulmonary';
            valveCenter = pulmonaryValveCenter;
            flowDir = avFlowAxis.clone().negate();
          }

          const radial = new THREE.Vector3().subVectors(rec.restWorldCenter, valveCenter);
          if (radial.lengthSq() < 1e-7) {
            radial.set(0.5, 0, 0.5);
          }
          radial.normalize();

          this.animatedOrgans.push({
            prim,
            rec,
            role,
            phaseOffset: 0,
            pivotWorld: heartCenter.clone(),
            originWorld: this.getMeshLocalOriginWorld(prim),
            radialOutDir: radial,
            flowAxisDir: flowDir,
          });
        } else if (ATRIUM_RE.test(nl)) {
          this.animatedOrgans.push({
            prim,
            rec,
            role: 'heart_atrium',
            phaseOffset: 0,
            pivotWorld: heartCenter.clone(),
            originWorld: this.getMeshLocalOriginWorld(prim),
            radialOutDir: new THREE.Vector3(),
            flowAxisDir: avFlowAxis.clone(),
          });
        } else if (VENTRICLE_RE.test(nl)) {
          this.animatedOrgans.push({
            prim,
            rec,
            role: 'heart_ventricle',
            phaseOffset: 0,
            pivotWorld: heartCenter.clone(),
            originWorld: this.getMeshLocalOriginWorld(prim),
            radialOutDir: new THREE.Vector3(),
            flowAxisDir: avFlowAxis.clone(),
          });
        } else if (/\b(ascending aorta|arch of aorta|aortic arch|pulmonary trunk)\b/i.test(nl)) {
          this.animatedOrgans.push({
            prim,
            rec,
            role: 'great_vessel',
            phaseOffset: 0.06,
            pivotWorld: heartCenter.clone(),
            originWorld: this.getMeshLocalOriginWorld(prim),
            radialOutDir: new THREE.Vector3(),
            flowAxisDir: new THREE.Vector3(0, 1, 0),
          });
        }
      } else if (sysId === 'respiratory') {
        if (DIAPHRAGM_RE.test(nl)) {
          this.animatedOrgans.push({
            prim,
            rec,
            role: 'diaphragm',
            phaseOffset: 0,
            pivotWorld: thoracicCenter.clone(),
            originWorld: this.getMeshLocalOriginWorld(prim),
            radialOutDir: new THREE.Vector3(),
            flowAxisDir: new THREE.Vector3(0, -1, 0),
          });
        } else if (LUNG_THORACIC_RE.test(nl)) {
          // ALL lung lobes, pleura & intrapulmonary bronchi expand uniformly around the SINGLE shared thoracicCenter
          this.animatedOrgans.push({
            prim,
            rec,
            role: 'lung_thoracic',
            phaseOffset: 0,
            pivotWorld: thoracicCenter.clone(),
            originWorld: this.getMeshLocalOriginWorld(prim),
            radialOutDir: new THREE.Vector3(),
            flowAxisDir: new THREE.Vector3(0, 1, 0),
          });
        }
      } else if (sysId === 'digestive' && GI_TRACT_RE.test(nl)) {
        const yNorm = THREE.MathUtils.clamp((1.42 - rec.restWorldCenter.y) / 0.65, 0, 1);
        this.animatedOrgans.push({
          prim,
          rec,
          role: 'gi_tract',
          phaseOffset: yNorm * Math.PI * 2,
          pivotWorld: rec.restWorldCenter.clone(),
          originWorld: this.getMeshLocalOriginWorld(prim),
          radialOutDir: new THREE.Vector3(),
          flowAxisDir: new THREE.Vector3(0, -1, 0),
        });
      } else if (sysId === 'urinary' && URETER_RE.test(nl)) {
        this.animatedOrgans.push({
          prim,
          rec,
          role: 'ureter',
          phaseOffset: rec.entry.side === 'left' ? 0 : 0.45,
          pivotWorld: rec.restWorldCenter.clone(),
          originWorld: this.getMeshLocalOriginWorld(prim),
          radialOutDir: new THREE.Vector3(),
          flowAxisDir: new THREE.Vector3(0, -1, 0),
        });
      } else if (sysId === 'muscular' && surfaceKind === 'muscle_belly') {
        const yNorm = THREE.MathUtils.clamp((1.6 - rec.restWorldCenter.y) / 1.5, 0, 1);
        this.animatedOrgans.push({
          prim,
          rec,
          role: 'muscle',
          phaseOffset: yNorm * Math.PI * 1.5 + (rec.restWorldCenter.x >= 0 ? 0 : 0.5),
          pivotWorld: rec.restWorldCenter.clone(),
          originWorld: this.getMeshLocalOriginWorld(prim),
          radialOutDir: new THREE.Vector3(),
          flowAxisDir: new THREE.Vector3(0, 1, 0),
        });
      }
    };

    for (const rec of records) {
      const surfaceKind = classifySurfaceKind(sysId, rec.entry.layer, rec.entry.raw);
      bindPrimitive(rec, rec, surfaceKind);
      for (const sub of rec.extraPrimitives) {
        bindPrimitive(rec, sub, surfaceKind);
      }
    }
  }

  private getMeshLocalOriginWorld(prim: PrimitiveHost): THREE.Vector3 {
    const out = new THREE.Vector3().copy(prim.originalPos);
    if (prim.mesh.parent) {
      prim.mesh.parent.updateWorldMatrix(true, false);
      out.applyMatrix4(prim.mesh.parent.matrixWorld);
    }
    return out;
  }

  private computeCentroid(
    records: LoadedMeshRecord[],
    predicate: (r: LoadedMeshRecord) => boolean
  ): THREE.Vector3 {
    const sum = new THREE.Vector3();
    let count = 0;
    for (const r of records) {
      if (predicate(r)) {
        sum.add(r.restWorldCenter);
        count += 1;
      }
    }
    if (count > 0) return sum.divideScalar(count);
    for (const r of records) {
      sum.add(r.restWorldCenter);
      count += 1;
    }
    return count > 0 ? sum.divideScalar(count) : new THREE.Vector3(0, 1.15, 0);
  }

  private pickPoint(
    records: LoadedMeshRecord[],
    patterns: RegExp[],
    opts: { side?: 'left' | 'right' | 'midline'; yOrder?: 'max' | 'min' | 'mean' } = {}
  ): THREE.Vector3 | null {
    const matches: LoadedMeshRecord[] = [];
    for (const pat of patterns) {
      for (const r of records) {
        if (!pat.test(r.entry.raw) && !pat.test(r.entry.name)) continue;
        if (opts.side && r.entry.side !== opts.side) {
          if (opts.side === 'left' && r.restWorldCenter.x <= 0.01) continue;
          if (opts.side === 'right' && r.restWorldCenter.x >= -0.01) continue;
        }
        matches.push(r);
      }
      if (matches.length > 0) break;
    }
    if (matches.length === 0) return null;

    if (opts.yOrder === 'max') {
      matches.sort((a, b) => b.restWorldCenter.y - a.restWorldCenter.y);
      return matches[0].restWorldCenter.clone();
    }
    if (opts.yOrder === 'min') {
      matches.sort((a, b) => a.restWorldCenter.y - b.restWorldCenter.y);
      return matches[0].restWorldCenter.clone();
    }
    const avg = new THREE.Vector3();
    for (const m of matches) avg.add(m.restWorldCenter);
    return avg.divideScalar(matches.length);
  }

  private buildOrderedWaypoints(
    records: LoadedMeshRecord[],
    matcher: RegExp,
    direction: 'descY' | 'ascY' | 'distalOut',
    sideFilter?: 'left' | 'right'
  ): THREE.Vector3[] {
    const matched = records.filter((r) => {
      if (!matcher.test(r.entry.raw) && !matcher.test(r.entry.name)) return false;
      if (sideFilter === 'left') return r.entry.side === 'left' || r.restWorldCenter.x > 0.012;
      if (sideFilter === 'right') return r.entry.side === 'right' || r.restWorldCenter.x < -0.012;
      return true;
    });
    if (matched.length === 0) return [];

    if (direction === 'descY') {
      matched.sort((a, b) => b.restWorldCenter.y - a.restWorldCenter.y);
    } else if (direction === 'ascY') {
      matched.sort((a, b) => a.restWorldCenter.y - b.restWorldCenter.y);
    } else {
      matched.sort((a, b) => Math.abs(a.restWorldCenter.x) - Math.abs(b.restWorldCenter.x));
    }

    const pts: THREE.Vector3[] = [];
    for (const r of matched) {
      const last = pts[pts.length - 1];
      if (!last || last.distanceTo(r.restWorldCenter) > 0.032) {
        pts.push(r.restWorldCenter.clone());
      }
    }
    return pts;
  }

  private createArrowMarkerMesh(
    sphereGeo: THREE.SphereGeometry,
    coneGeo: THREE.ConeGeometry,
    haloGeo: THREE.SphereGeometry,
    coreMat: THREE.MeshBasicMaterial,
    haloMat: THREE.MeshBasicMaterial
  ): THREE.Group {
    const g = new THREE.Group();
    g.userData.isStageHelper = true;

    const core = new THREE.Mesh(sphereGeo, coreMat);
    core.userData.isStageHelper = true;
    g.add(core);

    const arrow = new THREE.Mesh(coneGeo, coreMat);
    arrow.position.y = 0.012;
    arrow.userData.isStageHelper = true;
    g.add(arrow);

    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.userData.isStageHelper = true;
    g.add(halo);

    this.markerGroup.add(g);
    return g;
  }

  private addFlowTrack(
    rawPoints: Array<THREE.Vector3 | null>,
    opts: {
      colorHex: number;
      speed: number;
      pulseMode: FlowPathTrack['pulseMode'];
      markerCount: number;
      markerScale?: number;
      showRibbon?: boolean;
      sphereGeo: THREE.SphereGeometry;
      coneGeo: THREE.ConeGeometry;
      haloGeo: THREE.SphereGeometry;
      coreMat: THREE.MeshBasicMaterial;
      haloMat: THREE.MeshBasicMaterial;
    }
  ): void {
    const cleanPts: THREE.Vector3[] = [];
    for (const p of rawPoints) {
      if (!p) continue;
      const prev = cleanPts[cleanPts.length - 1];
      if (!prev || prev.distanceTo(p) > 0.014) {
        cleanPts.push(p.clone());
      }
    }
    if (cleanPts.length < 2) return;

    const curve = new THREE.CatmullRomCurve3(cleanPts, false, 'catmullrom', 0.45);
    const totalLen = curve.getLength();
    if (totalLen < 0.02) return;

    let lineObj: THREE.Line | null = null;
    if (opts.showRibbon !== false) {
      const sampleCount = Math.min(48, Math.max(14, Math.round(totalLen * 45)));
      const lineGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(sampleCount));
      const lineMat = new THREE.LineBasicMaterial({
        color: opts.colorHex,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      });
      lineObj = new THREE.Line(lineGeo, lineMat);
      lineObj.userData.isStageHelper = true;
      this.markerGroup.add(lineObj);
      this.sharedResources.push(lineGeo, lineMat);
    }

    const baseScale = opts.markerScale ?? 1.0;
    const markers: FlowMarkerInstance[] = [];
    for (let i = 0; i < opts.markerCount; i++) {
      const group = this.createArrowMarkerMesh(
        opts.sphereGeo,
        opts.coneGeo,
        opts.haloGeo,
        opts.coreMat,
        opts.haloMat
      );
      group.scale.setScalar(baseScale);
      markers.push({
        group,
        phaseOffset: i / opts.markerCount,
        baseScale,
      });
    }

    this.tracks.push({
      curve,
      speed: opts.speed,
      pulseMode: opts.pulseMode,
      colorHex: opts.colorHex,
      markers,
      lineObj,
    });
  }

  private addRadialPulse(
    center: THREE.Vector3 | null,
    colorHex: number,
    maxRadius = 0.038,
    phaseOffset = 0
  ): void {
    if (!center) return;
    const ringGeo = new THREE.RingGeometry(0.011, 0.016, 28);
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const coreGeo = new THREE.SphereGeometry(0.007, 12, 12);
    const coreMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });

    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.copy(center);
    ring.userData.isStageHelper = true;
    this.markerGroup.add(ring);

    const core = new THREE.Mesh(coreGeo, coreMat);
    core.position.copy(center);
    core.userData.isStageHelper = true;
    this.markerGroup.add(core);

    this.sharedResources.push(ringGeo, ringMat, coreGeo, coreMat);
    this.radialPulses.push({
      center: center.clone(),
      ring,
      core,
      phaseOffset,
      maxRadius,
    });
  }

  private createMarkerResources(colorHex: number, isLightweight: boolean) {
    const segs = isLightweight ? 8 : 12;
    const sphereGeo = new THREE.SphereGeometry(0.0072, segs, segs);
    const coneGeo = new THREE.ConeGeometry(0.0064, 0.0145, segs);
    const haloGeo = new THREE.SphereGeometry(0.014, segs, segs);
    const coreMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    const haloMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sharedResources.push(sphereGeo, coneGeo, haloGeo, coreMat, haloMat);
    return { sphereGeo, coneGeo, haloGeo, coreMat, haloMat };
  }

  private buildSystemFlowPaths(
    sysId: MBBSSystemKey,
    records: LoadedMeshRecord[],
    isLightweight: boolean
  ): void {
    if (sysId === 'cardiovascular') {
      const redRes = this.createMarkerResources(0xef4444, isLightweight);
      const blueRes = this.createMarkerResources(0x3b82f6, isLightweight);

      const leftAtrium = this.pickPoint(records, [/left atrium/i]);
      const rightAtrium = this.pickPoint(records, [/right atrium/i, /right auricle/i]);
      const leftVentricle = this.pickPoint(records, [/left ventricle/i]);
      const rightVentricle = this.pickPoint(records, [/right ventricle/i]);
      const tricuspidPos = this.pickPoint(records, [/right atrioventricular|tricuspid/i]);
      const mitralPos = this.pickPoint(records, [/left atrioventricular|mitral|bicuspid/i]);
      const aorticValvePos = this.pickPoint(records, [/left coronary leaflet|non-coronary leaflet/i]);
      const pulmValvePos = this.pickPoint(records, [/semilunar leaflet of pulmonary valve/i]);

      const heartCenter = leftVentricle ?? rightVentricle ?? this.pickPoint(records, [/heart/i]);
      const ascAorta = this.pickPoint(records, [/ascending aorta/i, /aortic arch|arch of aorta/i]);
      const archAorta = this.pickPoint(records, [/arch of aorta|aortic arch/i]);
      const descAorta = this.pickPoint(records, [/thoracic aorta|descending.*aorta/i]);
      const abdAorta = this.pickPoint(records, [/abdominal aorta/i]);

      // Intracardiac Oxygenated Flow: LA -> Bicuspid/Mitral Valve -> LV -> Aortic Valve -> Ascending Aorta
      if (leftAtrium && leftVentricle) {
        this.addFlowTrack([leftAtrium, mitralPos, leftVentricle, aorticValvePos, ascAorta], {
          colorHex: 0xef4444,
          speed: 0.48,
          pulseMode: 'diastolic_av',
          markerCount: 3,
          markerScale: 0.62,
          ...redRes,
        });
      }

      // Intracardiac Deoxygenated Flow: RA -> Tricuspid Valve -> RV -> Pulmonary Valve -> Pulmonary Trunk
      const pulmTrunk = this.pickPoint(records, [/pulmonary trunk/i]);
      if (rightAtrium && rightVentricle) {
        this.addFlowTrack([rightAtrium, tricuspidPos, rightVentricle, pulmValvePos, pulmTrunk], {
          colorHex: 0x3b82f6,
          speed: 0.48,
          pulseMode: 'diastolic_av',
          markerCount: 3,
          markerScale: 0.62,
          ...blueRes,
        });
      }

      for (const side of ['left', 'right'] as const) {
        const comIliac = this.pickPoint(records, [/common iliac artery/i], { side });
        const femoralArt = this.pickPoint(records, [/femoral artery/i], { side, yOrder: 'max' });
        const poplitealArt = this.pickPoint(records, [/popliteal artery|anterior tibial artery/i], {
          side,
          yOrder: 'min',
        });
        this.addFlowTrack(
          [ascAorta ?? heartCenter, archAorta, descAorta, abdAorta, comIliac, femoralArt, poplitealArt],
          {
            colorHex: 0xef4444,
            speed: 0.24,
            pulseMode: 'systolic',
            markerCount: isLightweight ? 3 : 4,
            ...redRes,
          }
        );

        const carotid = this.pickPoint(records, [/common carotid artery|internal carotid/i], {
          side,
          yOrder: 'min',
        });
        const cerebral = this.pickPoint(records, [/cerebral artery|internal carotid/i], {
          side,
          yOrder: 'max',
        });
        this.addFlowTrack([archAorta ?? ascAorta, carotid, cerebral], {
          colorHex: 0xef4444,
          speed: 0.32,
          pulseMode: 'systolic',
          markerCount: 2,
          markerScale: 0.85,
          ...redRes,
        });

        const subclavianA = this.pickPoint(records, [/subclavian artery|axillary artery/i], { side });
        const brachialA = this.pickPoint(records, [/brachial artery/i], { side });
        const radialA = this.pickPoint(records, [/radial artery|ulnar artery/i], {
          side,
          yOrder: 'min',
        });
        this.addFlowTrack([archAorta ?? ascAorta, subclavianA, brachialA, radialA], {
          colorHex: 0xef4444,
          speed: 0.26,
          pulseMode: 'systolic',
          markerCount: 3,
          markerScale: 0.82,
          ...redRes,
        });
      }

      const coronaryPts = this.buildOrderedWaypoints(
        records,
        /coronary artery|interventricular branch/i,
        'descY'
      );
      if (coronaryPts.length >= 2) {
        this.addFlowTrack([ascAorta ?? heartCenter, ...coronaryPts.slice(0, 4)], {
          colorHex: 0xef4444,
          speed: 0.35,
          pulseMode: 'systolic',
          markerCount: 2,
          markerScale: 0.62,
          ...redRes,
        });
      }

      const ivc = this.pickPoint(records, [/inferior vena cava/i]);
      const svc = this.pickPoint(records, [/superior vena cava/i]);

      for (const side of ['left', 'right'] as const) {
        const tibialV = this.pickPoint(records, [/great saphenous|popliteal vein|femoral vein/i], {
          side,
          yOrder: 'min',
        });
        const femoralV = this.pickPoint(records, [/femoral vein/i], { side, yOrder: 'max' });
        const iliacV = this.pickPoint(records, [/common iliac vein|external iliac vein/i], { side });
        this.addFlowTrack([tibialV, femoralV, iliacV, ivc, rightAtrium ?? heartCenter], {
          colorHex: 0x3b82f6,
          speed: 0.2,
          pulseMode: 'steady',
          markerCount: isLightweight ? 3 : 4,
          ...blueRes,
        });

        const forearmV = this.pickPoint(records, [/cephalic vein|basilic vein|brachial vein/i], {
          side,
          yOrder: 'min',
        });
        const subclavianV = this.pickPoint(records, [/subclavian vein|brachiocephalic vein/i], { side });
        const jugularV = this.pickPoint(records, [/internal jugular vein/i], { side, yOrder: 'max' });
        this.addFlowTrack([forearmV, subclavianV, svc, rightAtrium ?? heartCenter], {
          colorHex: 0x3b82f6,
          speed: 0.22,
          pulseMode: 'steady',
          markerCount: 2,
          markerScale: 0.8,
          ...blueRes,
        });
        this.addFlowTrack([jugularV, subclavianV, svc, rightAtrium ?? heartCenter], {
          colorHex: 0x3b82f6,
          speed: 0.24,
          pulseMode: 'steady',
          markerCount: 2,
          markerScale: 0.8,
          ...blueRes,
        });
      }

      for (const side of ['left', 'right'] as const) {
        const pulmArt = this.pickPoint(records, [/pulmonary artery/i], { side });
        const pulmVein = this.pickPoint(records, [/pulmonary vein/i], { side });
        this.addFlowTrack([rightVentricle ?? heartCenter, pulmTrunk, pulmArt], {
          colorHex: 0x3b82f6,
          speed: 0.34,
          pulseMode: 'systolic',
          markerCount: 2,
          markerScale: 0.72,
          ...blueRes,
        });
        this.addFlowTrack([pulmVein, leftAtrium ?? heartCenter], {
          colorHex: 0xef4444,
          speed: 0.34,
          pulseMode: 'steady',
          markerCount: 2,
          markerScale: 0.7,
          ...redRes,
        });
      }
      return;
    }

    if (sysId === 'respiratory') {
      const airRes = this.createMarkerResources(0x22d3ee, isLightweight);
      const larynx = this.pickPoint(records, [/thyroid cartilage|larynx|cricoid/i], { yOrder: 'max' });
      const trachea = this.pickPoint(records, [/trachea/i], { yOrder: 'mean' });
      const carina = this.pickPoint(records, [/trachea|carina/i], { yOrder: 'min' });

      for (const side of ['left', 'right'] as const) {
        const mainBronchus = this.pickPoint(records, [/main bronchus|principal bronchus/i], { side });
        const upperLobe = this.pickPoint(records, [/superior lobe.*lung|upper lobe/i], { side });
        const lowerLobe = this.pickPoint(records, [/inferior lobe.*lung|lower lobe|lung/i], {
          side,
          yOrder: 'min',
        });
        this.addFlowTrack([larynx, trachea, carina, mainBronchus, upperLobe ?? lowerLobe], {
          colorHex: 0x22d3ee,
          speed: 0.25,
          pulseMode: 'inspiratory',
          markerCount: 3,
          markerScale: 0.9,
          ...airRes,
        });
        if (upperLobe && lowerLobe && upperLobe.distanceTo(lowerLobe) > 0.03) {
          this.addFlowTrack([mainBronchus ?? carina, lowerLobe], {
            colorHex: 0x22d3ee,
            speed: 0.24,
            pulseMode: 'inspiratory',
            markerCount: 2,
            markerScale: 0.85,
            ...airRes,
          });
        }
      }
      return;
    }

    if (sysId === 'nervous') {
      const goldRes = this.createMarkerResources(0xeab308, isLightweight);
      const cyanRes = this.createMarkerResources(0x22d3ee, isLightweight);

      const brainTop = this.pickPoint(records, [/cerebr|frontal|parietal|gyrus|hemisphere/i], {
        yOrder: 'max',
      });
      const brainstem = this.pickPoint(records, [/pons|medulla|midbrain|brainstem/i]);
      const spinalPts = this.buildOrderedWaypoints(
        records,
        /spinal cord|cervical.*cord|thoracic.*cord|lumbar.*cord|cauda equina/i,
        'descY'
      );

      if (spinalPts.length >= 2 || (brainTop && brainstem)) {
        this.addFlowTrack([brainTop, brainstem, ...spinalPts.slice(0, 6)], {
          colorHex: 0xeab308,
          speed: 0.38,
          pulseMode: 'steady',
          markerCount: isLightweight ? 3 : 5,
          markerScale: 0.9,
          ...goldRes,
        });
      }

      for (const side of ['left', 'right'] as const) {
        const brachial = this.pickPoint(records, [/brachial plexus|c5|c6|median nerve/i], {
          side,
          yOrder: 'max',
        });
        const median = this.pickPoint(records, [/median nerve|ulnar nerve|radial nerve/i], {
          side,
          yOrder: 'min',
        });
        this.addFlowTrack([brainstem ?? spinalPts[0] ?? null, brachial, median], {
          colorHex: 0x22d3ee,
          speed: 0.34,
          pulseMode: 'steady',
          markerCount: 3,
          markerScale: 0.8,
          ...cyanRes,
        });

        const sciaticTop = this.pickPoint(records, [/sciatic nerve|lumbosacral/i], {
          side,
          yOrder: 'max',
        });
        const tibial = this.pickPoint(records, [/tibial nerve|fibular nerve|peroneal/i], {
          side,
          yOrder: 'min',
        });
        this.addFlowTrack([spinalPts[spinalPts.length - 1] ?? null, sciaticTop, tibial], {
          colorHex: 0x22d3ee,
          speed: 0.32,
          pulseMode: 'steady',
          markerCount: 3,
          markerScale: 0.82,
          ...cyanRes,
        });
      }
      return;
    }

    if (sysId === 'digestive') {
      const bolusRes = this.createMarkerResources(0xfb923c, isLightweight);
      const pharynx = this.pickPoint(records, [/pharynx|oral/i], { yOrder: 'max' });
      const esophagus = this.pickPoint(records, [/esophagus|oesophagus/i]);
      const stomach = this.pickPoint(records, [/stomach|fundus|body of stomach/i]);
      const duodenum = this.pickPoint(records, [/duodenum/i]);
      const smallInt = this.pickPoint(records, [/jejunum|ileum/i]);
      const ascColon = this.pickPoint(records, [/ascending colon|cecum|caecum/i]);
      const transColon = this.pickPoint(records, [/transverse colon/i]);
      const descColon = this.pickPoint(records, [/descending colon/i]);
      const rectum = this.pickPoint(records, [/sigmoid colon|rectum/i], { yOrder: 'min' });

      this.addFlowTrack([pharynx, esophagus, stomach, duodenum, smallInt], {
        colorHex: 0xfb923c,
        speed: 0.19,
        pulseMode: 'peristaltic',
        markerCount: 3,
        markerScale: 0.92,
        ...bolusRes,
      });
      this.addFlowTrack([smallInt ?? duodenum, ascColon, transColon, descColon, rectum], {
        colorHex: 0xfacc15,
        speed: 0.16,
        pulseMode: 'peristaltic',
        markerCount: 3,
        markerScale: 0.88,
        ...bolusRes,
      });
      return;
    }

    if (sysId === 'urinary') {
      const urineRes = this.createMarkerResources(0xfacc15, isLightweight);
      const bladder = this.pickPoint(records, [/urinary bladder|bladder/i]);
      const urethra = this.pickPoint(records, [/urethra/i], { yOrder: 'min' });

      for (const side of ['left', 'right'] as const) {
        const kidney = this.pickPoint(records, [/kidney|renal pelvis|cortex/i], { side });
        const ureter = this.pickPoint(records, [/ureter/i], { side });
        this.addFlowTrack([kidney, ureter, bladder, urethra], {
          colorHex: 0xfacc15,
          speed: 0.24,
          pulseMode: 'peristaltic',
          markerCount: 3,
          markerScale: 0.88,
          ...urineRes,
        });
      }
      return;
    }

    if (sysId === 'lymphatic') {
      const lymphRes = this.createMarkerResources(0x22c55e, isLightweight);
      const inguinalL = this.pickPoint(records, [/inguinal.*node/i], { side: 'left' });
      const inguinalR = this.pickPoint(records, [/inguinal.*node/i], { side: 'right' });
      const lumbar = this.pickPoint(records, [/lumbar.*node|cisterna chyli|iliac.*node/i]);
      const thoracicDuct = this.pickPoint(records, [/thoracic duct|mediastinal/i]);
      const cervical = this.pickPoint(records, [/cervical.*node|supraclavicular|jugular trunk/i], {
        yOrder: 'max',
      });
      const axillaryL = this.pickPoint(records, [/axillary.*node/i], { side: 'left' });
      const axillaryR = this.pickPoint(records, [/axillary.*node/i], { side: 'right' });

      this.addFlowTrack([inguinalL ?? inguinalR, lumbar, thoracicDuct, cervical], {
        colorHex: 0x22c55e,
        speed: 0.22,
        pulseMode: 'steady',
        markerCount: 4,
        markerScale: 0.88,
        ...lymphRes,
      });
      this.addFlowTrack([axillaryL, thoracicDuct, cervical], {
        colorHex: 0x22c55e,
        speed: 0.24,
        pulseMode: 'steady',
        markerCount: 2,
        markerScale: 0.8,
        ...lymphRes,
      });
      this.addFlowTrack([axillaryR, thoracicDuct, cervical], {
        colorHex: 0x22c55e,
        speed: 0.24,
        pulseMode: 'steady',
        markerCount: 2,
        markerScale: 0.8,
        ...lymphRes,
      });
      return;
    }

    if (sysId === 'endocrine') {
      const pituitary = this.pickPoint(records, [/pituitary|hypophysis|pineal/i]);
      const thyroid = this.pickPoint(records, [/thyroid gland|thyroid/i]);
      const adrenalL = this.pickPoint(records, [/suprarenal|adrenal/i], { side: 'left' });
      const adrenalR = this.pickPoint(records, [/suprarenal|adrenal/i], { side: 'right' });
      const pancreas = this.pickPoint(records, [/pancreas/i]);

      this.addRadialPulse(pituitary, 0xf59e0b, 0.032, 0.0);
      this.addRadialPulse(thyroid, 0xf59e0b, 0.044, 0.25);
      this.addRadialPulse(adrenalL, 0xf59e0b, 0.034, 0.5);
      this.addRadialPulse(adrenalR, 0xf59e0b, 0.034, 0.58);
      this.addRadialPulse(pancreas, 0xf59e0b, 0.042, 0.78);
      return;
    }

    if (sysId === 'sensory') {
      const senseRes = this.createMarkerResources(0x38bdf8, isLightweight);
      for (const side of ['left', 'right'] as const) {
        const eye = this.pickPoint(records, [/cornea|eye|lens|retina/i], { side });
        const optic = this.pickPoint(records, [/optic|chiasm/i], { side });
        const ear = this.pickPoint(records, [/cochlea|tympanic|vestibul|ear/i], { side });
        if (eye && optic) {
          this.addFlowTrack([eye, optic], {
            colorHex: 0x38bdf8,
            speed: 0.4,
            pulseMode: 'steady',
            markerCount: 2,
            markerScale: 0.65,
            ...senseRes,
          });
        } else {
          this.addRadialPulse(eye, 0x38bdf8, 0.025, side === 'left' ? 0 : 0.4);
        }
        this.addRadialPulse(ear, 0xeab308, 0.025, side === 'left' ? 0.2 : 0.6);
      }
      return;
    }

    if (sysId === 'skeletal') {
      const skelRes = this.createMarkerResources(0x38bdf8, isLightweight);
      const spinePts = this.buildOrderedWaypoints(
        records,
        /vertebra|sacrum|cranium|skull|axis|atlas/i,
        'descY'
      );
      if (spinePts.length >= 2) {
        const step = Math.max(1, Math.floor(spinePts.length / 6));
        const sampled = spinePts.filter((_, idx) => idx % step === 0);
        this.addFlowTrack(sampled, {
          colorHex: 0x38bdf8,
          speed: 0.18,
          pulseMode: 'steady',
          markerCount: 3,
          markerScale: 0.85,
          ...skelRes,
        });
      }
      return;
    }

    if (sysId === 'reproductive') {
      const uterus = this.pickPoint(records, [/uterus|prostate/i]);
      const ovaryL = this.pickPoint(records, [/ovary|testis|seminal/i], { side: 'left' });
      const ovaryR = this.pickPoint(records, [/ovary|testis|seminal/i], { side: 'right' });
      this.addRadialPulse(uterus, 0xec4899, 0.044, 0.0);
      this.addRadialPulse(ovaryL, 0xec4899, 0.032, 0.35);
      this.addRadialPulse(ovaryR, 0xec4899, 0.032, 0.7);
      return;
    }

    if (sysId === 'integumentary') {
      const head = this.computeCentroid(records, (r) => r.restWorldCenter.y > 1.45);
      const torso = this.computeCentroid(
        records,
        (r) => r.restWorldCenter.y > 0.85 && r.restWorldCenter.y <= 1.45
      );
      const lower = this.computeCentroid(records, (r) => r.restWorldCenter.y <= 0.85);
      const skinRes = this.createMarkerResources(0xfb7185, isLightweight);
      this.addFlowTrack([head, torso, lower], {
        colorHex: 0xfb7185,
        speed: 0.16,
        pulseMode: 'steady',
        markerCount: 3,
        markerScale: 0.9,
        ...skinRes,
      });
    }
  }

  /**
   * Uniform isotropic scaling strictly around a shared world pivot (invariant to mesh/parent rotation).
   * Guarantees adjacent lung lobes and heart chambers stay tightly joined without tearing or splitting.
   */
  private applyUniformPivotScale(
    target: AnimatedOrganTarget,
    uniformScale: number,
    extraWorldOffset?: THREE.Vector3
  ): void {
    const { prim, pivotWorld, originWorld } = target;
    prim.mesh.scale.copy(prim.originalScale).multiplyScalar(uniformScale);
    this._tmpVecA
      .copy(originWorld)
      .sub(pivotWorld)
      .multiplyScalar(uniformScale - 1);
    if (extraWorldOffset) {
      this._tmpVecA.add(extraWorldOffset);
    }
    computeWorldShiftToLocalPos(prim.mesh, prim.originalPos, this._tmpVecA, this._tmpShift);
    prim.mesh.position.copy(this._tmpShift);
  }

  public update(elapsedSec: number, explodeCurrent: number, cameraPos?: THREE.Vector3): void {
    if (!this.isActive) return;

    this.lastExplodeCurrent = explodeCurrent;
    const animFade = 1 - THREE.MathUtils.smoothstep(explodeCurrent, 0.015, 0.18);
    this.markerGroup.visible = explodeCurrent < 0.14;

    // 72 BPM double-phase Lub-Dub Cardiac Cycle (1.2 Hz -> 0.8333s cycle)
    const cardiacPhase = (elapsedSec * 1.2) % 1;
    // Atrial kick: p in [0.80, 1.00] or [0.00, 0.12]
    const atrialKick =
      cardiacPhase >= 0.8
        ? Math.sin(((cardiacPhase - 0.8) / 0.2) * Math.PI)
        : cardiacPhase < 0.12
          ? Math.sin((1 - cardiacPhase / 0.12) * (Math.PI * 0.5)) * 0.45
          : 0;
    // Ventricular systole ("Lub"): p in [0.14, 0.46]
    const ventSystole =
      cardiacPhase >= 0.14 && cardiacPhase <= 0.46
        ? Math.sin(((cardiacPhase - 0.14) / 0.32) * Math.PI)
        : 0;
    // Ventricular diastole filling ("Dub" -> next atrial kick): p in [0.48, 0.96]
    const diastoleFill =
      cardiacPhase >= 0.48 && cardiacPhase <= 0.96
        ? Math.sin(((cardiacPhase - 0.48) / 0.48) * Math.PI)
        : 0;

    // Tricuspid & Bicuspid (Mitral) AV valve openness: OPEN in diastole, SNAPPED SHUT in systole
    let avValveOpen = 0;
    if (cardiacPhase >= 0.48 && cardiacPhase <= 0.96) {
      const t = (cardiacPhase - 0.48) / 0.48;
      // Fast opening E-wave + atrial A-wave boost, then snap shut before systole
      avValveOpen = Math.min(1, Math.sin(t * Math.PI) * 1.25 + atrialKick * 0.35);
    } else if (cardiacPhase > 0.96 || cardiacPhase < 0.14) {
      // Closing ramp snapping shut at S1 ("Lub")
      const closeT = cardiacPhase >= 0.96 ? (cardiacPhase - 0.96) / 0.18 : (cardiacPhase + 0.04) / 0.18;
      avValveOpen = Math.max(0, 1 - THREE.MathUtils.smoothstep(closeT, 0, 1));
    } else {
      avValveOpen = 0;
    }

    // Aortic & Pulmonary Semilunar valve openness: OPEN during ventricular ejection [0.17..0.44]
    const semilunarOpen =
      cardiacPhase >= 0.17 && cardiacPhase <= 0.44
        ? Math.sin(((cardiacPhase - 0.17) / 0.27) * Math.PI)
        : 0;

    // 15 breaths/min Respiratory Tidal Cycle (0.25 Hz -> 4.0s cycle)
    const respPhase = (elapsedSec * 0.25) % 1;
    const respWave =
      respPhase < 0.42
        ? Math.sin((respPhase / 0.42) * (Math.PI * 0.5))
        : Math.cos(((respPhase - 0.42) / 0.58) * (Math.PI * 0.5));

    // Update wet-tissue subsurface emissive pulses
    this.physicalPool.forEach((entry) => {
      if (entry.pulseKind === 'cardiac') {
        entry.material.emissive.setHex(entry.baseEmissiveHex);
        entry.material.emissiveIntensity =
          entry.baseEmissiveIntensity + ventSystole * 0.18 * animFade;
      } else if (entry.pulseKind === 'valve') {
        const valveActivity = Math.max(avValveOpen, semilunarOpen);
        entry.material.emissive.setHex(entry.baseEmissiveHex);
        entry.material.emissiveIntensity =
          entry.baseEmissiveIntensity + valveActivity * 0.16 * animFade;
      } else if (entry.pulseKind === 'neural') {
        const wave = 0.5 + 0.5 * Math.sin(elapsedSec * 4.2);
        entry.material.emissive.setHex(0xca8a04);
        entry.material.emissiveIntensity = (0.04 + wave * 0.12) * animFade;
      } else if (entry.pulseKind === 'endocrine') {
        const wave = 0.5 + 0.5 * Math.sin(elapsedSec * 2.4);
        entry.material.emissive.setHex(0xd97706);
        entry.material.emissiveIntensity = (0.06 + wave * 0.15) * animFade;
      } else if (entry.pulseKind === 'lymph') {
        const wave = 0.5 + 0.5 * Math.sin(elapsedSec * 2.1);
        entry.material.emissive.setHex(0x15803d);
        entry.material.emissiveIntensity = (0.05 + wave * 0.13) * animFade;
      } else if (entry.pulseKind === 'muscle') {
        const wave = 0.5 + 0.5 * Math.sin(elapsedSec * 2.2);
        entry.material.emissive.setHex(entry.baseEmissiveHex);
        entry.material.emissiveIntensity =
          entry.baseEmissiveIntensity + wave * 0.09 * animFade;
      }
    });

    // Update anatomical organ & valve kinematics
    for (const target of this.animatedOrgans) {
      if (animFade <= 0.001) {
        target.prim.mesh.scale.copy(target.prim.originalScale);
        continue;
      }

      if (target.role === 'heart_atrium') {
        const s = 1 + (-0.055 * atrialKick + 0.02 * ventSystole) * animFade;
        this.applyUniformPivotScale(target, s);
      } else if (target.role === 'heart_ventricle') {
        const s = 1 + (-0.072 * ventSystole + 0.022 * diastoleFill) * animFade;
        this.applyUniformPivotScale(target, s);
      } else if (target.role === 'valve_tricuspid' || target.role === 'valve_mitral') {
        // Follow heart contraction around heartCenter PLUS explicit leaflet swing outward/downward when OPEN
        const heartFollowS = 1 + (-0.05 * ventSystole + 0.015 * diastoleFill) * animFade;
        const openSwing = avValveOpen * animFade;
        const leafletShrink = 1 - 0.1 * openSwing;
        this._tmpVecB
          .copy(target.radialOutDir)
          .multiplyScalar(0.0046 * openSwing)
          .addScaledVector(target.flowAxisDir, 0.0048 * openSwing);
        this.applyUniformPivotScale(target, heartFollowS * leafletShrink, this._tmpVecB);
      } else if (target.role === 'valve_aortic' || target.role === 'valve_pulmonary') {
        const heartFollowS = 1 + (-0.04 * ventSystole) * animFade;
        const openSwing = semilunarOpen * animFade;
        const leafletShrink = 1 - 0.1 * openSwing;
        this._tmpVecB
          .copy(target.radialOutDir)
          .multiplyScalar(0.0044 * openSwing)
          .addScaledVector(target.flowAxisDir, 0.0042 * openSwing);
        this.applyUniformPivotScale(target, heartFollowS * leafletShrink, this._tmpVecB);
      } else if (target.role === 'great_vessel') {
        const pulse = Math.max(0, Math.sin((Math.max(0, cardiacPhase - 0.16) / 0.3) * Math.PI));
        const s = 1 + 0.032 * pulse * animFade;
        this.applyUniformPivotScale(target, s);
      } else if (target.role === 'lung_thoracic') {
        // Cohesive uniform thoracic expansion strictly around ONE shared thoracicCenter
        const s = 1 + 0.046 * respWave * animFade;
        this.applyUniformPivotScale(target, s);
      } else if (target.role === 'diaphragm') {
        const s = 1 + 0.028 * respWave * animFade;
        this._tmpVecB.set(0, -0.012 * respWave * animFade, 0);
        this.applyUniformPivotScale(target, s, this._tmpVecB);
      } else if (target.role === 'gi_tract') {
        const wave = Math.sin(elapsedSec * 2.1 - target.phaseOffset) * 0.025 * animFade;
        this.applyUniformPivotScale(target, 1 + wave);
      } else if (target.role === 'ureter') {
        const wave = Math.sin(elapsedSec * 2.8 - target.phaseOffset * Math.PI) * 0.024 * animFade;
        this.applyUniformPivotScale(target, 1 + wave);
      } else if (target.role === 'muscle') {
        const wave = Math.max(0, Math.sin(elapsedSec * 2.0 - target.phaseOffset)) * 0.015 * animFade;
        this.applyUniformPivotScale(target, 1 + wave);
      }
    }

    // Advance glowing directional flow markers along CatmullRomCurves
    if (this.markerGroup.visible) {
      for (const track of this.tracks) {
        let speedBoost = 1.0;
        if (track.pulseMode === 'systolic') {
          speedBoost = 0.65 + ventSystole * 1.2;
        } else if (track.pulseMode === 'diastolic_av') {
          speedBoost = 0.5 + avValveOpen * 1.35;
        } else if (track.pulseMode === 'inspiratory') {
          speedBoost = 0.55 + respWave * 1.05;
        } else if (track.pulseMode === 'peristaltic') {
          speedBoost = 0.7 + 0.45 * (0.5 + 0.5 * Math.sin(elapsedSec * 2.2));
        }

        const baseProgress = elapsedSec * track.speed;
        for (const marker of track.markers) {
          const u = (baseProgress + marker.phaseOffset) % 1;
          track.curve.getPointAt(u, this._tmpVecB);
          track.curve.getTangentAt(u, this._tmpTangent).normalize();

          marker.group.position.copy(this._tmpVecB);
          if (this._tmpTangent.lengthSq() > 0.001) {
            this._quatTmp.setFromUnitVectors(this._upVec, this._tmpTangent);
            marker.group.quaternion.copy(this._quatTmp);
          }

          const edgeFade = Math.min(1, u * 6) * Math.min(1, (1 - u) * 6);
          const pulseScale =
            marker.baseScale * (0.85 + 0.25 * speedBoost) * (0.35 + 0.65 * edgeFade);
          marker.group.scale.setScalar(pulseScale);
        }
      }

      for (const pulse of this.radialPulses) {
        const p = (elapsedSec * 0.65 + pulse.phaseOffset) % 1;
        const s = 0.5 + p * (pulse.maxRadius / 0.016);
        pulse.ring.scale.setScalar(s);
        if (cameraPos) {
          pulse.ring.lookAt(cameraPos);
        } else {
          pulse.ring.lookAt(pulse.center.x, pulse.center.y + 0.25, pulse.center.z + 1.0);
        }
        const mat = pulse.ring.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - p) * 0.78;
        pulse.core.scale.setScalar(
          0.85 + 0.25 * Math.sin(elapsedSec * 4.5 + pulse.phaseOffset * 6)
        );
      }
    }
  }

  public clear(): void {
    // Restore original MeshStandardMaterial, rest scale & rest position (if not exploded)
    for (const binding of this.upgradedPrims) {
      const { prim, pooledEntry } = binding;
      if (prim.mesh.material === pooledEntry.material) {
        prim.mesh.material = prim.overrideMaterial ?? prim.sharedMaterial;
      }
      prim.mesh.scale.copy(prim.originalScale);
      if (this.lastExplodeCurrent < 0.01) {
        prim.mesh.position.copy(prim.originalPos);
      }
    }
    this.upgradedPrims = [];
    this.animatedOrgans = [];

    this.physicalPool.forEach((entry) => {
      entry.material.dispose();
    });
    this.physicalPool.clear();

    if (this.lobularTextures) {
      this.lobularTextures.dispose();
      this.lobularTextures = null;
    }
    if (this.striatedTextures) {
      this.striatedTextures.dispose();
      this.striatedTextures = null;
    }

    for (const track of this.tracks) {
      for (const m of track.markers) {
        this.markerGroup.remove(m.group);
      }
      if (track.lineObj) {
        this.markerGroup.remove(track.lineObj);
      }
    }
    this.tracks = [];

    for (const p of this.radialPulses) {
      this.markerGroup.remove(p.ring);
      this.markerGroup.remove(p.core);
    }
    this.radialPulses = [];

    for (const res of this.sharedResources) {
      res.dispose();
    }
    this.sharedResources = [];

    this.markerGroup.clear();
    this.markerGroup.visible = false;
    this.studioLightRig.clear();
    this.studioLightRig.visible = false;
    this.activeKey = '';
    this.isActive = false;
  }

  public dispose(): void {
    this.clear();
    this.markerGroup.parent?.remove(this.markerGroup);
    this.studioLightRig.parent?.remove(this.studioLightRig);
  }
}
