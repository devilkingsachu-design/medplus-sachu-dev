import * as THREE from 'three';
import { AnatomicalSex, MBBSSystemKey } from '../types/medical';
import {
  buildCardiovascularStage,
  buildDigestiveStage,
  buildMuscularStage,
  buildNervousStage,
  buildRespiratoryStage,
  buildSkeletalStage,
  buildUrinaryStage,
  StageBuildContext,
  StageBuildResult,
} from './systemStageBuilders';
import {
  buildEndocrineStage,
  buildIntegumentaryStage,
  buildLymphaticStage,
  buildReproductiveStage,
  buildSensoryStage,
} from './systemStageBuildersPart2';
import {
  attachDedicatedStudioLights,
  createStageOrganicTextures,
  StageResourceTracker,
} from './systemStageTextures';

export interface SystemLegendInfo {
  title: string;
  subtitle: string;
  items: Array<{ label: string; color: string }>;
}

export interface DedicatedStageSyncInfo {
  active: boolean;
  sysId: MBBSSystemKey | null;
  changed: boolean;
  supportsCutaway: boolean;
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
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
        subtitle: '4-Chamber Heart • Tricuspid, Mitral, Aortic & Pulmonary Valves',
        items: [
          { label: 'Oxygenated Arterial', color: '#ef4444' },
          { label: 'Deoxygenated Venous', color: '#3b82f6' },
        ],
      };
    case 'respiratory':
      return {
        title: `15 BPM Tidal Breathing${subSuffix}`,
        subtitle: 'Cohesive Lungs • Translucent Ribcage & Moving Diaphragm',
        items: [{ label: 'Bronchial Airflow', color: '#22d3ee' }],
      };
    case 'nervous':
      return {
        title: `Gyri-Sulci Brain & Cord${subSuffix}`,
        subtitle: 'Action-Potential Impulses along Corticospinal & Peripheral Tracts',
        items: [
          { label: 'Central Tract', color: '#facc15' },
          { label: 'Spinal Nerve Root', color: '#22d3ee' },
        ],
      };
    case 'digestive':
      return {
        title: `GI Peristaltic Motility${subSuffix}`,
        subtitle: 'Esophagus, Stomach Rugae, Haustrated Colon & Bolus Transit',
        items: [{ label: 'Chyme / Bolus Flow', color: '#fb923c' }],
      };
    case 'urinary':
      return {
        title: `Renal Nephron & Ureters${subSuffix}`,
        subtitle: 'Medullary Pyramids, Loop of Henle & Ureteral Peristalsis',
        items: [{ label: 'Filtrate / Urine', color: '#facc15' }],
      };
    case 'muscular':
      return {
        title: `Sliding-Filament Sarcomere${subSuffix}`,
        subtitle: 'Striated Belly Contraction • Actin-Myosin Cross-Bridge Slide',
        items: [
          { label: 'Thin Actin', color: '#facc15' },
          { label: 'Thick Myosin', color: '#dc2626' },
        ],
      };
    case 'skeletal':
      return {
        title: `Synovial Joint & Osteon${subSuffix}`,
        subtitle: 'Hyaline Condyle Articulation • Haversian Canal Vessels',
        items: [
          { label: 'Nutrient Artery', color: '#ef4444' },
          { label: 'Nutrient Vein', color: '#3b82f6' },
        ],
      };
    case 'lymphatic':
      return {
        title: `Lymph Node & Flap Valves${subSuffix}`,
        subtitle: 'Germinal Follicles • One-Way Lymphangion Valve Pumping',
        items: [{ label: 'Lymph & Immune Flow', color: '#22c55e' }],
      };
    case 'endocrine':
      return {
        title: `Vascularized Endocrine Axis${subSuffix}`,
        subtitle: 'Pituitary, Butterfly Thyroid & Adrenal Hormone Exocytosis',
        items: [{ label: 'Hormone Release', color: '#f59e0b' }],
      };
    case 'reproductive':
      return {
        title: `Pelvic Gamete Anatomy${subSuffix}`,
        subtitle: 'Cutaway Parenchyma • Directional Reproductive Transport',
        items: [{ label: 'Transport Stream', color: '#ec4899' }],
      };
    case 'integumentary':
      return {
        title: `Multi-Layer Skin Block${subSuffix}`,
        subtitle: 'Epidermis, Dermis, Adipose Hypodermis, Hair & Sweat Gland',
        items: [
          { label: 'Eccrine Sweat Duct', color: '#38bdf8' },
          { label: 'Capillary Loop', color: '#ef4444' },
        ],
      };
    case 'sensory':
      return {
        title: `Cutaway Eye & Cochlea${subSuffix}`,
        subtitle: 'Lens Refraction & Optic Impulse • Spiral Acoustic Wave',
        items: [
          { label: 'Light / Optic Ray', color: '#facc15' },
          { label: 'Acoustic Wave', color: '#22d3ee' },
        ],
      };
    default:
      return null;
  }
}

export class SystemPhysiologyController {
  private readonly hostGroup: THREE.Group;
  private tracker: StageResourceTracker | null = null;
  private currentBuild: StageBuildResult | null = null;
  private activeKey = '';
  private activeSysId: MBBSSystemKey | null = null;
  private currentCutaway = true;

  constructor(scene: THREE.Scene) {
    this.hostGroup = new THREE.Group();
    this.hostGroup.name = 'dedicated_4k_system_stage';
    this.hostGroup.userData.isStageHelper = true;
    this.hostGroup.visible = false;
    scene.add(this.hostGroup);
  }

  public get hasActiveAnimation(): boolean {
    return this.currentBuild !== null && this.hostGroup.visible;
  }

  public get supportsCutaway(): boolean {
    return Boolean(this.currentBuild && this.currentBuild.cutawayWalls.length > 0);
  }

  public sync(opts: {
    isolatedSystemId: MBBSSystemKey | null;
    isolatedId: string | null;
    sex: AnatomicalSex;
    cutawayEnabled: boolean;
    isLightweight: boolean;
  }): DedicatedStageSyncInfo {
    const { isolatedSystemId, isolatedId, sex, cutawayEnabled, isLightweight } = opts;
    this.currentCutaway = cutawayEnabled;

    // Dedicated stage is active ONLY when a 12-System mode is selected and no single-structure Isolate is active
    if (!isolatedSystemId || isolatedId !== null) {
      const hadActive = this.currentBuild !== null;
      if (hadActive) {
        this.clear();
      }
      return {
        active: false,
        sysId: null,
        changed: hadActive,
        supportsCutaway: false,
        cameraPos: [0.35, 1.15, 2.25],
        cameraTarget: [0, 0.94, 0],
      };
    }

    const nextKey = `${isolatedSystemId}|${sex}|${isLightweight ? 'lite' : 'hd'}`;
    if (this.currentBuild && this.activeKey === nextKey) {
      this.hostGroup.visible = true;
      for (const w of this.currentBuild.cutawayWalls) {
        w.visible = !cutawayEnabled;
      }
      return {
        active: true,
        sysId: isolatedSystemId,
        changed: false,
        supportsCutaway: this.currentBuild.cutawayWalls.length > 0,
        cameraPos: this.currentBuild.cameraPos,
        cameraTarget: this.currentBuild.cameraTarget,
      };
    }

    // Dispose any prior dedicated scene cleanly before building the new one
    this.clear();

    const tracker = new StageResourceTracker();
    const textures = createStageOrganicTextures(tracker, isLightweight);
    const ctx: StageBuildContext = {
      tracker,
      textures,
      sex,
      lightweight: isLightweight,
    };

    const build = this.buildForSystem(isolatedSystemId, ctx);
    attachDedicatedStudioLights(build.root, tracker, isLightweight);
    build.root.traverse((obj) => {
      obj.userData.isStageHelper = true;
      if (obj instanceof THREE.Mesh && !(obj instanceof THREE.InstancedMesh)) {
        // Keep the contact-shadow pedestal disc as receiveShadow-only
        if (obj.castShadow === false && obj.receiveShadow === true) {
          return;
        }
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        const opacity = (mat as THREE.Material & { opacity?: number })?.opacity;
        const isTransparent = Boolean(
          mat && mat.transparent && opacity !== undefined && opacity < 0.95
        );
        obj.castShadow = !isTransparent && !isLightweight;
        obj.receiveShadow = !isLightweight;
      }
    });

    for (const w of build.cutawayWalls) {
      w.visible = !cutawayEnabled;
    }

    this.tracker = tracker;
    this.currentBuild = build;
    this.activeKey = nextKey;
    this.activeSysId = isolatedSystemId;
    this.hostGroup.add(build.root);
    this.hostGroup.visible = true;

    return {
      active: true,
      sysId: isolatedSystemId,
      changed: true,
      supportsCutaway: build.cutawayWalls.length > 0,
      cameraPos: build.cameraPos,
      cameraTarget: build.cameraTarget,
    };
  }

  private buildForSystem(sysId: MBBSSystemKey, ctx: StageBuildContext): StageBuildResult {
    switch (sysId) {
      case 'cardiovascular':
        return buildCardiovascularStage(ctx);
      case 'respiratory':
        return buildRespiratoryStage(ctx);
      case 'nervous':
        return buildNervousStage(ctx);
      case 'digestive':
        return buildDigestiveStage(ctx);
      case 'urinary':
        return buildUrinaryStage(ctx);
      case 'muscular':
        return buildMuscularStage(ctx);
      case 'skeletal':
        return buildSkeletalStage(ctx);
      case 'lymphatic':
        return buildLymphaticStage(ctx);
      case 'endocrine':
        return buildEndocrineStage(ctx);
      case 'reproductive':
        return buildReproductiveStage(ctx);
      case 'integumentary':
        return buildIntegumentaryStage(ctx);
      case 'sensory':
      default:
        return buildSensoryStage(ctx);
    }
  }

  public update(elapsedSec: number): void {
    if (!this.currentBuild || !this.hostGroup.visible) return;
    this.currentBuild.update(elapsedSec, this.currentCutaway);
  }

  public clear(): void {
    if (this.currentBuild) {
      this.hostGroup.remove(this.currentBuild.root);
      this.currentBuild.root.clear();
      this.currentBuild = null;
    }
    this.hostGroup.clear();
    this.hostGroup.visible = false;
    if (this.tracker) {
      this.tracker.disposeAll();
      this.tracker = null;
    }
    this.activeKey = '';
    this.activeSysId = null;
  }

  public getCurrentSystemId(): MBBSSystemKey | null {
    return this.activeSysId;
  }

  public dispose(): void {
    this.clear();
    this.hostGroup.parent?.remove(this.hostGroup);
  }
}
