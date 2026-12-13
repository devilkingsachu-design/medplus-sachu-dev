import {
  AnatomicalCatalogEntry,
  AnatomicalLayerId,
  AnatomicalSex,
  CameraViewPreset,
  DissectionLayerId,
  MBBSInspectorCategory,
  MBBSInspectorField,
  MBBSSystemKey,
  OrganExplorationId,
  RichStructureInfo,
  VisceralSubSystem,
} from '../types/medical';
import { normalizeAnatomicalName } from '../utils/anatomyNameNormalizer';
import { ANATOMICAL_STRUCTURES } from './anatomy3dData';
import {
  buildMbbsFieldsFromDictionary,
  matchMbbsDictionary,
} from './mbbsAnatomyDictionary';

export interface MBBSSystemDefinition {
  id: MBBSSystemKey;
  label: string;
  shortLabel: string;
  color: string;
  defaultFocus: OrganExplorationId;
  description: string;
}

export const MBBS_SYSTEM_DEFINITIONS: MBBSSystemDefinition[] = [
  {
    id: 'skeletal',
    label: 'Skeletal System & Joints',
    shortLabel: 'Skeletal',
    color: '#e5dcc8',
    defaultFocus: 'none',
    description: 'Skull, vertebral column, ribs, sternum, girdles, limbs & ligaments.',
  },
  {
    id: 'muscular',
    label: 'Muscular System & Fascia',
    shortLabel: 'Muscular',
    color: '#b83b3e',
    defaultFocus: 'none',
    description: 'Superficial & deep muscles by region, pelvic floor, origins/insertions & fascia.',
  },
  {
    id: 'cardiovascular',
    label: 'Cardiovascular System',
    shortLabel: 'Cardiovascular',
    color: '#dc2626',
    defaultFocus: 'heart',
    description: 'Heart chambers, valves, coronaries, aorta, systemic & pulmonary vessels.',
  },
  {
    id: 'nervous',
    label: 'Nervous System',
    shortLabel: 'Nervous',
    color: '#eab308',
    defaultFocus: 'brain',
    description: 'Brain regions, spinal cord, cranial nerves I–XII, peripheral & autonomic nerves.',
  },
  {
    id: 'respiratory',
    label: 'Respiratory System',
    shortLabel: 'Respiratory',
    color: '#f472b6',
    defaultFocus: 'lungs',
    description: 'Larynx, trachea, main/segmental bronchi, lung lobes & diaphragm.',
  },
  {
    id: 'digestive',
    label: 'Digestive System',
    shortLabel: 'Digestive',
    color: '#d97757',
    defaultFocus: 'stomach-gi',
    description: 'Oral cavity, pharynx, esophagus, stomach, liver, biliary tract, pancreas & bowel.',
  },
  {
    id: 'urinary',
    label: 'Urinary System',
    shortLabel: 'Urinary',
    color: '#a855f7',
    defaultFocus: 'urinary',
    description: 'Kidneys (cortex, pyramids, papillae, hilum), ureters, bladder & urethra.',
  },
  {
    id: 'reproductive',
    label: 'Reproductive System',
    shortLabel: 'Reproductive',
    color: '#ec4899',
    defaultFocus: 'female-pelvis',
    description: 'Sex-specific female pelvis (uterus, ovaries, tubes, mammary glands) or male pelvis.',
  },
  {
    id: 'lymphatic',
    label: 'Lymphatic & Immune System',
    shortLabel: 'Lymphatic',
    color: '#22c55e',
    defaultFocus: 'lymphatic',
    description: 'Spleen, thymus, tonsils & cervical, axillary, mediastinal, pelvic & inguinal nodes.',
  },
  {
    id: 'endocrine',
    label: 'Endocrine System',
    shortLabel: 'Endocrine',
    color: '#f59e0b',
    defaultFocus: 'endocrine',
    description: 'Pituitary, pineal, thyroid, parathyroids, suprarenal glands & endocrine pancreas.',
  },
  {
    id: 'integumentary',
    label: 'Integumentary & Surface',
    shortLabel: 'Integumentary',
    color: '#d6a58b',
    defaultFocus: 'none',
    description: 'Female body skin envelope & topographic cutaneous regions / nails.',
  },
  {
    id: 'sensory',
    label: 'Special Sensory Organs',
    shortLabel: 'Sensory',
    color: '#38bdf8',
    defaultFocus: 'skull',
    description: 'Eyeball, cornea, iris, lens, optic apparatus, auricle & auditory ossicles.',
  },
];

export interface DissectionLayerConfig {
  id: DissectionLayerId;
  order: number;
  label: string;
  shortLabel: string;
  color: string;
  requiredFiles: string[];
  femaleRequiredFiles: string[];
  defaultVisible: boolean;
  defaultOpacity: number;
  description: string;
}

export type SystemBarGroupId =
  | 'bones'
  | 'muscles'
  | 'organs'
  | 'vessels'
  | 'nerves'
  | 'lymphatics'
  | 'skin';

export interface SystemLayerGroupConfig {
  id: SystemBarGroupId;
  label: string;
  shortLabel: string;
  color: string;
  layerIds: DissectionLayerId[];
  alsoHideOnDisable?: DissectionLayerId[];
}

export const SYSTEM_LAYER_GROUPS: SystemLayerGroupConfig[] = [
  {
    id: 'bones',
    label: 'Bones',
    shortLabel: 'Bones',
    color: '#e5dcc8',
    layerIds: ['bones-joints'],
  },
  {
    id: 'muscles',
    label: 'Muscles',
    shortLabel: 'Muscles',
    color: '#b83b3e',
    layerIds: ['superficial-muscles', 'deep-muscles'],
    alsoHideOnDisable: ['muscle-insertions', 'deep-fascia', 'superficial-fascia'],
  },
  {
    id: 'organs',
    label: 'Organs',
    shortLabel: 'Organs',
    color: '#d97757',
    layerIds: ['viscera'],
  },
  {
    id: 'vessels',
    label: 'Blood Vessels',
    shortLabel: 'Vessels',
    color: '#dc2626',
    layerIds: ['arteries', 'veins'],
  },
  {
    id: 'nerves',
    label: 'Nerves',
    shortLabel: 'Nerves',
    color: '#eab308',
    layerIds: ['nerves'],
  },
  {
    id: 'lymphatics',
    label: 'Lymphatics',
    shortLabel: 'Lymph',
    color: '#22c55e',
    layerIds: ['lymphoid'],
  },
  {
    id: 'skin',
    label: 'Skin',
    shortLabel: 'Skin',
    color: '#d6a58b',
    layerIds: ['skin'],
  },
];

export const DISSECTION_LAYERS: DissectionLayerConfig[] = [
  {
    id: 'skin',
    order: 1,
    label: '1. Skin & Surface Regions',
    shortLabel: 'Skin',
    color: '#d6a58b',
    requiredFiles: ['09_regions.glb'],
    femaleRequiredFiles: ['09_regions.glb'],
    defaultVisible: false,
    defaultOpacity: 1.0,
    description: 'Surface cutaneous envelope and anatomical topographic regions.',
  },
  {
    id: 'superficial-fascia',
    order: 2,
    label: '2. Superficial Fascia & Subcutis',
    shortLabel: 'Sup. Fascia',
    color: '#e5c99f',
    requiredFiles: ['04_muscles.glb'],
    femaleRequiredFiles: ['04_muscles.glb'],
    defaultVisible: false,
    defaultOpacity: 1.0,
    description: 'Subcutaneous bursae and superficial investing fascia (hidden by default to expose red muscle).',
  },
  {
    id: 'deep-fascia',
    order: 3,
    label: '3. Deep Fascia, Tendons & Septa',
    shortLabel: 'Deep Fascia',
    color: '#cbd5e1',
    requiredFiles: ['04_muscles.glb'],
    femaleRequiredFiles: ['04_muscles.glb'],
    defaultVisible: false,
    defaultOpacity: 1.0,
    description: 'Fascia lata, crural/antebrachial/thoracolumbar fascia, retinacula & aponeuroses (hidden by default).',
  },
  {
    id: 'superficial-muscles',
    order: 4,
    label: '4. Superficial Muscles',
    shortLabel: 'Sup. Muscles',
    color: '#a93b3b',
    requiredFiles: ['04_muscles.glb'],
    femaleRequiredFiles: ['04_muscles.glb'],
    defaultVisible: true,
    defaultOpacity: 1.0,
    description: '114 superficial prime movers across head, trunk, and limbs.',
  },
  {
    id: 'deep-muscles',
    order: 5,
    label: '5. Deep Muscles & Rotators',
    shortLabel: 'Deep Muscles',
    color: '#882929',
    requiredFiles: ['04_muscles.glb'],
    femaleRequiredFiles: ['04_muscles.glb'],
    defaultVisible: true,
    defaultOpacity: 1.0,
    description: 'Deep muscles, intercostals, rotator cuff, iliopsoas & pelvic floor.',
  },
  {
    id: 'muscle-insertions',
    order: 5.5,
    label: '5b. Muscle Origins & Insertions',
    shortLabel: 'Attachments',
    color: '#fb923c',
    requiredFiles: ['02_muscle_insertions.glb'],
    femaleRequiredFiles: ['02_muscle_insertions.glb'],
    defaultVisible: false,
    defaultOpacity: 1.0,
    description: '705 osteofibrous origin (.ol/.or) and insertion (.el/.er) footprint patches.',
  },
  {
    id: 'arteries',
    order: 6,
    label: '6a. Arteries & Heart Chambers',
    shortLabel: 'Arteries',
    color: '#dc2626',
    requiredFiles: ['05_cardiovascular.glb'],
    femaleRequiredFiles: [
      '05_cardiovascular.glb',
      'female/VH_F_Blood_Vasculature_Uterus.glb',
    ],
    defaultVisible: true,
    defaultOpacity: 1.0,
    description: 'Oxygenated arterial tree, aorta, coronaries, uterine arteries & heart chambers.',
  },
  {
    id: 'veins',
    order: 6.5,
    label: '6b. Veins & Dural Sinuses',
    shortLabel: 'Veins',
    color: '#2563eb',
    requiredFiles: ['05_cardiovascular.glb'],
    femaleRequiredFiles: [
      '05_cardiovascular.glb',
      'female/VH_F_Blood_Vasculature_Uterus.glb',
    ],
    defaultVisible: true,
    defaultOpacity: 1.0,
    description: 'Systemic, portal, pulmonary venous trees, venae cavae & uterine plexus.',
  },
  {
    id: 'nerves',
    order: 7,
    label: '7. Brain, Spinal Cord & Nerves',
    shortLabel: 'Nerves',
    color: '#eab308',
    requiredFiles: ['07_nervous_sense.glb'],
    femaleRequiredFiles: ['07_nervous_sense.glb'],
    defaultVisible: true,
    defaultOpacity: 1.0,
    description: 'Brain gyri/nuclei, C1–S5 spinal cord, cranial nerves I–XII & peripheral plexuses.',
  },
  {
    id: 'bones-joints',
    order: 8,
    label: '8. Bones, Cartilages & Joints',
    shortLabel: 'Bones & Joints',
    color: '#e7dfd1',
    requiredFiles: ['01_skeletal.glb', '03_joints.glb'],
    femaleRequiredFiles: ['01_skeletal.glb', '03_joints.glb'],
    defaultVisible: true,
    defaultOpacity: 1.0,
    description: 'Individual cranial/axial/appendicular bones, pelvis & joint ligaments.',
  },
  {
    id: 'viscera',
    order: 9,
    label: '9. Internal Organs (Viscera)',
    shortLabel: 'Organs',
    color: '#d97757',
    requiredFiles: ['08_visceral.glb', 'male/VH_M_Kidney_L.glb', 'male/VH_M_Kidney_R.glb'],
    femaleRequiredFiles: [
      '08_visceral.glb',
      'male/VH_M_Kidney_L.glb',
      'male/VH_M_Kidney_R.glb',
      'female/VH_F_Uterus.glb',
      'female/VH_F_Ovary_L.glb',
      'female/VH_F_Ovary_R.glb',
      'female/VH_F_Fallopian_Tube_L.glb',
      'female/VH_F_Fallopian_Tube_R.glb',
      'female/VH_F_Vagina.glb',
      'female/VH_F_Ligaments_Uterus_Ovaries.glb',
      'female/VH_F_Blood_Vasculature_Uterus.glb',
      'female/VH_F_Mammary_L.glb',
      'female/VH_F_Mammary_R.glb',
    ],
    defaultVisible: true,
    defaultOpacity: 1.0,
    description: 'Lungs, liver segments, GI, endocrine, bilateral kidneys, mammary glands & sex-specific pelvic viscera.',
  },
  {
    id: 'lymphoid',
    order: 9.5,
    label: '10. Lymphatic Nodes & Organs',
    shortLabel: 'Lymphatics',
    color: '#22c55e',
    requiredFiles: ['06_lymphoid.glb'],
    femaleRequiredFiles: ['06_lymphoid.glb'],
    defaultVisible: true,
    defaultOpacity: 1.0,
    description: 'Spleen, thymus, tonsils & regional cervical/axillary/mediastinal/pelvic/inguinal nodes.',
  },
];

export function getRequiredFilesForLayer(
  layerId: DissectionLayerId,
  sex: AnatomicalSex,
  lightweightMobile = false
): string[] {
  const cfg = DISSECTION_LAYERS.find((l) => l.id === layerId);
  if (!cfg) return [];
  if (lightweightMobile && layerId === 'bones-joints') {
    return ['01_skeletal.glb'];
  }
  return sex === 'female' ? cfg.femaleRequiredFiles : cfg.requiredFiles;
}

export interface SystemLoadBatch {
  systemId: SystemBarGroupId;
  systemLabel: string;
  layerIds: DissectionLayerId[];
  files: string[];
}

const PROGRESSIVE_BATCH_ORDER: SystemBarGroupId[] = [
  'bones',
  'organs',
  'vessels',
  'nerves',
  'muscles',
  'lymphatics',
  'skin',
];

export function getSystemLoadBatches(
  layerVis: Record<DissectionLayerId, boolean>,
  sex: AnatomicalSex,
  lightweightMobile: boolean,
  extraFile?: string | null
): SystemLoadBatch[] {
  const batches: SystemLoadBatch[] = [];

  for (const sysId of PROGRESSIVE_BATCH_ORDER) {
    const grp = SYSTEM_LAYER_GROUPS.find((g) => g.id === sysId);
    if (!grp) continue;
    const activeLayers = grp.layerIds.filter((lid) => layerVis[lid]);
    if (sysId === 'muscles' && layerVis['muscle-insertions']) {
      activeLayers.push('muscle-insertions');
    }
    if (activeLayers.length === 0) continue;

    const filesSet = new Set<string>();
    for (const lid of activeLayers) {
      for (const f of getRequiredFilesForLayer(lid, sex, lightweightMobile)) {
        filesSet.add(f);
      }
    }
    batches.push({
      systemId: sysId,
      systemLabel: grp.label,
      layerIds: activeLayers,
      files: Array.from(filesSet),
    });
  }

  if (extraFile) {
    const first = batches[0];
    if (first) {
      if (!first.files.includes(extraFile)) first.files.push(extraFile);
    } else {
      batches.push({
        systemId: 'organs',
        systemLabel: 'Selected Structure',
        layerIds: ['viscera'],
        files: [extraFile],
      });
    }
  }

  return batches;
}

export const VISCERAL_SUBSYSTEMS: { id: VisceralSubSystem; label: string; countLabel: string }[] = [
  { id: 'respiratory', label: 'Respiratory (Lungs & Bronchi)', countLabel: 'Larynx–Segments' },
  { id: 'digestive', label: 'Digestive & Hepatobiliary', countLabel: 'Liver, GI, Pancreas' },
  { id: 'endocrine', label: 'Endocrine Glands', countLabel: 'Pituitary–Adrenals' },
  { id: 'urinary', label: 'Urinary (Kidneys, Ureters, Bladder)', countLabel: 'Bilateral Kidneys' },
  { id: 'reproductive', label: 'Reproductive Pelvis & Glands', countLabel: 'Sex-Specific' },
];

export interface OrganExplorationPreset {
  id: OrganExplorationId;
  label: string;
  subtitle: string;
  sexAvailability: 'both' | 'male' | 'female';
  maleFiles: string[];
  femaleFiles: string[];
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
  notes: string;
  defaultSelectedQuery?: string;
}

export const ORGAN_EXPLORATION_PRESETS: OrganExplorationPreset[] = [
  {
    id: 'none',
    label: 'Full Body Atlas',
    subtitle: 'Complete multi-system view',
    sexAvailability: 'both',
    maleFiles: ['01_skeletal.glb', '05_cardiovascular.glb', '08_visceral.glb', 'male/VH_M_Kidney_L.glb', 'male/VH_M_Kidney_R.glb'],
    femaleFiles: [
      '01_skeletal.glb',
      '05_cardiovascular.glb',
      '08_visceral.glb',
      'male/VH_M_Kidney_L.glb',
      'male/VH_M_Kidney_R.glb',
      'female/VH_F_Uterus.glb',
      'female/VH_F_Ovary_L.glb',
      'female/VH_F_Ovary_R.glb',
      'female/VH_F_Mammary_L.glb',
      'female/VH_F_Mammary_R.glb',
    ],
    cameraPos: [0.35, 1.15, 2.25],
    cameraTarget: [0, 0.94, 0],
    notes: 'Full standing 3D anatomical atlas. Tap any bone, muscle, vessel, nerve, or organ to inspect.',
  },
  {
    id: 'heart',
    label: 'Heart & Coronaries',
    subtitle: 'Chambers · valves · papillary muscles',
    sexAvailability: 'both',
    maleFiles: ['05_cardiovascular.glb'],
    femaleFiles: ['05_cardiovascular.glb'],
    cameraPos: [0.18, 1.24, 0.34],
    cameraTarget: [0.02, 1.21, 0.04],
    notes:
      'Isolates heart chambers (RA, RV, LA, LV), AV & semilunar valves, papillary muscles, septum, and great vessels / coronaries.',
    defaultSelectedQuery: 'Left ventricle',
  },
  {
    id: 'female-pelvis',
    label: 'Female Pelvis, Uterus & Adnexa',
    subtitle: 'Uterus · ovaries · tubes · vagina · ligaments',
    sexAvailability: 'female',
    maleFiles: ['08_visceral.glb'],
    femaleFiles: [
      '01_skeletal.glb',
      '08_visceral.glb',
      'female/VH_F_Uterus.glb',
      'female/VH_F_Ovary_L.glb',
      'female/VH_F_Ovary_R.glb',
      'female/VH_F_Fallopian_Tube_L.glb',
      'female/VH_F_Fallopian_Tube_R.glb',
      'female/VH_F_Vagina.glb',
      'female/VH_F_Ligaments_Uterus_Ovaries.glb',
      'female/VH_F_Blood_Vasculature_Uterus.glb',
    ],
    cameraPos: [0.22, 0.88, 0.36],
    cameraTarget: [0, 0.82, 0.01],
    notes:
      'Authentic adult female pelvic organs: uterus (fundus, body, cervix, internal & external os), ovaries, fallopian tubes (ampulla, isthmus, infundibulum, fimbriae), vagina, broad/round/cardinal/uterosacral ligaments, and uterine vessels.',
    defaultSelectedQuery: 'Body Of Uterus',
  },
  {
    id: 'mammary',
    label: 'Female Mammary Glands',
    subtitle: 'Lobes · lactiferous ducts · Cooper ligaments · areola',
    sexAvailability: 'female',
    maleFiles: ['08_visceral.glb'],
    femaleFiles: ['female/VH_F_Mammary_L.glb', 'female/VH_F_Mammary_R.glb'],
    cameraPos: [0.22, 1.25, 0.42],
    cameraTarget: [0, 1.22, 0.12],
    notes:
      'Bilateral female mammary gland dissection showing glandular lobes, lactiferous ducts, lactiferous sinuses, suspensory ligaments of Cooper, nipple, areola, and adipose stroma.',
    defaultSelectedQuery: 'Mammary Lobes',
  },
  {
    id: 'urinary',
    label: 'Kidneys, Ureters & Bladder',
    subtitle: 'Cortex · medulla · pyramids · papillae · hilum',
    sexAvailability: 'both',
    maleFiles: ['male/VH_M_Kidney_L.glb', 'male/VH_M_Kidney_R.glb', '08_visceral.glb'],
    femaleFiles: ['male/VH_M_Kidney_L.glb', 'male/VH_M_Kidney_R.glb', '08_visceral.glb'],
    cameraPos: [0.26, 1.12, -0.45],
    cameraTarget: [0, 1.05, -0.01],
    notes:
      'Bilateral NIH HuBMAP kidneys dissected into renal capsule, outer cortex, medulla, renal pyramids, columns of Bertin, papillae, and hilum alongside ureters & bladder.',
    defaultSelectedQuery: 'Kidney',
  },
  {
    id: 'urinary-male',
    label: 'Male Pelvis & Prostate',
    subtitle: 'Prostate · seminal glands · vas · bladder',
    sexAvailability: 'male',
    maleFiles: ['08_visceral.glb'],
    femaleFiles: ['08_visceral.glb'],
    cameraPos: [0.24, 0.88, 0.38],
    cameraTarget: [0, 0.82, 0.02],
    notes: 'Prostate gland, seminal vesicles, ductus deferens, epididymis, testes, urinary bladder, and urethra.',
    defaultSelectedQuery: 'Prostate',
  },
  {
    id: 'lungs',
    label: 'Lungs & Bronchial Segments',
    subtitle: 'Trachea · lobar & segmental bronchi BI–BX',
    sexAvailability: 'both',
    maleFiles: ['08_visceral.glb'],
    femaleFiles: ['08_visceral.glb'],
    cameraPos: [0.24, 1.28, 0.52],
    cameraTarget: [0, 1.24, 0.01],
    notes: 'Explores larynx, trachea, main bronchi, right/left lobes, and individual bronchopulmonary segments.',
    defaultSelectedQuery: 'Bronch',
  },
  {
    id: 'liver',
    label: 'Liver (Couinaud Segments) & Biliary',
    subtitle: 'Segments I–VIII · gallbladder · bile duct',
    sexAvailability: 'both',
    maleFiles: ['08_visceral.glb'],
    femaleFiles: ['08_visceral.glb'],
    cameraPos: [-0.24, 1.13, 0.38],
    cameraTarget: [-0.04, 1.09, 0.03],
    notes: 'Hepatic lobes and Couinaud segments alongside the gallbladder, cystic duct, and common bile duct.',
    defaultSelectedQuery: 'Liver',
  },
  {
    id: 'brain',
    label: 'Brain Regions & Cranial Nerves',
    subtitle: 'Gyri · lobes · deep nuclei · cerebellum · brainstem',
    sexAvailability: 'both',
    maleFiles: ['07_nervous_sense.glb'],
    femaleFiles: ['07_nervous_sense.glb'],
    cameraPos: [0.26, 1.66, 0.34],
    cameraTarget: [0, 1.60, 0.02],
    notes: 'Cortical gyri, deep nuclei (hippocampus, amygdala, thalamus, basal ganglia), brainstem, and cerebellum.',
    defaultSelectedQuery: 'Hippocampus',
  },
  {
    id: 'stomach-gi',
    label: 'GI Tract & Pancreas',
    subtitle: 'Esophagus · stomach · duodenum · colon',
    sexAvailability: 'both',
    maleFiles: ['08_visceral.glb'],
    femaleFiles: ['08_visceral.glb'],
    cameraPos: [0.24, 1.03, 0.56],
    cameraTarget: [0, 0.99, 0.03],
    notes: 'Esophagus, stomach, duodenum, pancreas, jejunum, ileum, colon segments, appendix, and omenta.',
    defaultSelectedQuery: 'Stomach',
  },
  {
    id: 'lymphatic',
    label: 'Lymphatic System & Nodes',
    subtitle: 'Spleen · thymus · tonsils · regional lymph chains',
    sexAvailability: 'both',
    maleFiles: ['06_lymphoid.glb'],
    femaleFiles: ['06_lymphoid.glb'],
    cameraPos: [0.35, 1.15, 1.85],
    cameraTarget: [0, 1.05, 0],
    notes:
      'Spleen, thymus, tonsils, and regional cervical, axillary, mediastinal, abdominal, pelvic & inguinal nodes.',
    defaultSelectedQuery: 'Spleen',
  },
  {
    id: 'endocrine',
    label: 'Endocrine Glands',
    subtitle: 'Pituitary · pineal · thyroid · parathyroids · adrenals',
    sexAvailability: 'both',
    maleFiles: ['08_visceral.glb'],
    femaleFiles: ['08_visceral.glb'],
    cameraPos: [0.34, 1.34, 0.62],
    cameraTarget: [0, 1.32, 0.02],
    notes: 'Hypophysis, pineal gland, thyroid, parathyroids, bilateral suprarenal glands, and pancreas.',
    defaultSelectedQuery: 'Thyroid gland',
  },
  {
    id: 'skull',
    label: 'Skull & Sensory Apparatus',
    subtitle: 'Cranial/facial bones · eye · ossicles',
    sexAvailability: 'both',
    maleFiles: ['01_skeletal.glb', '07_nervous_sense.glb'],
    femaleFiles: ['01_skeletal.glb', '07_nervous_sense.glb'],
    cameraPos: [0.28, 1.63, 0.36],
    cameraTarget: [0, 1.58, 0.02],
    notes: 'All cranial and facial bones alongside ocular structures and auditory ossicles.',
    defaultSelectedQuery: 'Frontal bone',
  },
  {
    id: 'spine',
    label: 'Vertebral Column & Spinal Cord',
    subtitle: 'C1–Coccyx · discs · ligaments · cord segments',
    sexAvailability: 'both',
    maleFiles: ['01_skeletal.glb', '03_joints.glb', '07_nervous_sense.glb'],
    femaleFiles: ['01_skeletal.glb', '03_joints.glb', '07_nervous_sense.glb'],
    cameraPos: [0.46, 1.24, -0.58],
    cameraTarget: [0, 1.2, -0.04],
    notes: 'Individual cervical, thoracic & lumbar vertebrae, sacrum, coccyx, spinal cord segments & ligaments.',
    defaultSelectedQuery: 'vertebra',
  },
  {
    id: 'circle-of-willis',
    label: 'Circle of Willis & Neurovasculature',
    subtitle: 'ACA · MCA · PCA · Basilar · Carotids',
    sexAvailability: 'both',
    maleFiles: ['05_cardiovascular.glb', '07_nervous_sense.glb'],
    femaleFiles: ['05_cardiovascular.glb', '07_nervous_sense.glb'],
    cameraPos: [0.2, 1.63, 0.28],
    cameraTarget: [0, 1.59, 0.02],
    notes: 'Cerebrovascular arterial circle overlaid with cranial nerves and brainstem.',
    defaultSelectedQuery: 'Anterior cerebral artery',
  },
  {
    id: 'brachial-plexus',
    label: 'Brachial Plexus & Nerve Trunks',
    subtitle: 'C5–T1 cords · median · ulnar · radial nerves',
    sexAvailability: 'both',
    maleFiles: ['07_nervous_sense.glb', '05_cardiovascular.glb', '01_skeletal.glb'],
    femaleFiles: ['07_nervous_sense.glb', '05_cardiovascular.glb', '01_skeletal.glb'],
    cameraPos: [0.32, 1.38, 0.42],
    cameraTarget: [0.16, 1.32, 0.0],
    notes: 'Median, ulnar, radial, musculocutaneous, and axillary nerves alongside shoulder landmarks.',
    defaultSelectedQuery: 'Median nerve',
  },
];

export function getOrganPresetsForSex(sex: AnatomicalSex): OrganExplorationPreset[] {
  return ORGAN_EXPLORATION_PRESETS.filter(
    (p) => p.sexAvailability === 'both' || p.sexAvailability === sex
  );
}

export function getOrganPresetRequiredFiles(focus: OrganExplorationId, sex: AnatomicalSex): string[] {
  const p = ORGAN_EXPLORATION_PRESETS.find((x) => x.id === focus);
  if (!p) return [];
  return sex === 'female' ? p.femaleFiles : p.maleFiles;
}

export const CAMERA_VIEW_PRESETS: Record<
  CameraViewPreset,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  front: { label: 'Front (Anterior)', pos: [0, 0.96, 2.35], target: [0, 0.94, 0] },
  back: { label: 'Back (Posterior)', pos: [0, 0.96, -2.35], target: [0, 0.94, 0] },
  left: { label: 'Left Lateral', pos: [2.35, 0.96, 0], target: [0, 0.94, 0] },
  right: { label: 'Right Lateral', pos: [-2.35, 0.96, 0], target: [0, 0.94, 0] },
  superior: { label: 'Superior (Axial Top)', pos: [0, 2.85, 0.12], target: [0, 1.0, 0] },
};

export const DATASET_COVERAGE_REPORT = {
  license:
    'Dual Licensed Open Medical Dataset: NIH HuBMAP Human Reference Atlas (CC BY 4.0) + Z-Anatomy / BodyParts3D (CC BY-SA 4.0)',
  maleTotalStructures: 3902,
  femaleTotalStructures: 3927,
  availablePacks: [
    'Adult Female Core & Pelvis (NIH HuBMAP CC BY 4.0) — Uterus (10 sub-parts), Ovaries, Fallopian Tubes, Vagina, 16 Pelvic Ligaments, Uterine Vasculature, Bilateral Mammary Glands (16 sub-parts) & Female-Shaped Skin Envelope',
    'Unified High-Detail Shared Systems (Z-Anatomy CC BY-SA 4.0 + NIH Kidneys) — Proportioned to Female & Male Sex Dimorphism: Skull & 278 Bones, 414 Joints/Ligaments, 477 Muscles + 207 Fascia, 705 Bone Attachments, 663+ Cardiovascular Structures, 575 Brain/Spinal/Cranial Nerves & 163 Lymph Nodes',
    'Adult Male Reproductive & Pelvis — Prostate, Seminal Glands, Ductus Deferens, Epididymis, Testes & Male Pelvis/Vasculature alongside Bilateral NIH Kidneys (46 sub-meshes)',
  ],
  upstreamOmissions: [
    {
      name: 'Thoracic Duct & Right Lymphatic Duct (Separate Tubular Lymph Channels)',
      status:
        'Regional cervical, axillary, mediastinal, abdominal, pelvic, and inguinal lymph node chains PLUS spleen, thymus, and tonsils ARE present. Separate fine lymphatic collecting trunks are not present upstream; custom .glb import is supported.',
    },
    {
      name: 'Inner Ear Membranous Cochlea & Vestibular Labyrinth',
      status:
        'External auricle and middle-ear auditory ossicles (malleus, incus, stapes) ARE present; microscopic membranous inner-ear coils can be imported via custom .glb.',
    },
    {
      name: 'External Female Vulvar Sub-Meshes (Labia / Clitoris / Vestibule)',
      status:
        'Internal & pelvic female reproductive structures (uterus, ovaries, fallopian tubes, vagina, pelvic ligaments, pelvic floor muscles, mammary glands) ARE completely modeled; external vulvar meshes are not bundled upstream.',
    },
  ],
};

export const LEGACY_TARGET_MAP: Record<
  string,
  { organFocus: OrganExplorationId; query: string; preferredSex?: AnatomicalSex; fallbackNote?: string }
> = {
  'heart-chambers': { organFocus: 'heart', query: 'Left ventricle' },
  'great-vessels-aorta': { organFocus: 'heart', query: 'Aorta' },
  'brain-cerebrum': { organFocus: 'brain', query: 'Hippocampus' },
  'spinal-cord': { organFocus: 'spine', query: 'Spinal' },
  'cranium-skull': { organFocus: 'skull', query: 'Frontal bone' },
  'thoracic-cage': { organFocus: 'none', query: 'Body of sternum' },
  'lungs-tracheobronchial': { organFocus: 'lungs', query: 'Trachea' },
  diaphragm: { organFocus: 'none', query: 'Diaphragm' },
  'liver-gallbladder': { organFocus: 'liver', query: 'Liver' },
  'stomach-spleen-pancreas': { organFocus: 'stomach-gi', query: 'Stomach' },
  'intestines-colon': { organFocus: 'stomach-gi', query: 'Colon' },
  'kidneys-ureters': { organFocus: 'urinary', query: 'Kidney' },
  'pelvis-skeleton': { organFocus: 'none', query: 'Ilium' },
  'uterus-ovaries': { organFocus: 'female-pelvis', query: 'Body Of Uterus', preferredSex: 'female' },
  'prostate-bladder': { organFocus: 'urinary-male', query: 'Prostate', preferredSex: 'male' },
};

export function mapLegacyLayersToDissection(
  legacyLayers: AnatomicalLayerId[]
): Record<DissectionLayerId, boolean> {
  const set = new Set(legacyLayers);
  return {
    skin: set.has('surface'),
    'superficial-fascia': false,
    'deep-fascia': false,
    'superficial-muscles': false,
    'deep-muscles': false,
    'muscle-insertions': false,
    arteries: set.has('cardiovascular') || legacyLayers.length === 0,
    veins: set.has('cardiovascular') || legacyLayers.length === 0,
    nerves: set.has('nervous') || legacyLayers.length === 0,
    'bones-joints': set.has('skeletal') || legacyLayers.length === 0,
    viscera:
      set.has('respiratory') ||
      set.has('digestive') ||
      set.has('urogenital') ||
      legacyLayers.length === 0,
    lymphoid: false,
  };
}

function inferMuscleAction(name: string): string {
  const nl = name.toLowerCase();
  if (/pectoralis major/.test(nl)) return 'Adducts, flexes, and medially rotates arm at shoulder joint.';
  if (/pectoralis minor/.test(nl)) return 'Protracts and depresses scapula; elevates ribs 3–5 in forced inspiration.';
  if (/deltoid/.test(nl)) return 'Abducts arm (15–90°); anterior fibers flex/medially rotate, posterior fibers extend/laterally rotate.';
  if (/biceps brachii/.test(nl)) return 'Powerful supinator of forearm when flexed, elbow flexor, and weak shoulder flexor.';
  if (/brachialis/.test(nl)) return 'Primary flexor of elbow joint regardless of forearm pronation/supination.';
  if (/triceps brachii/.test(nl)) return 'Extends elbow joint; long head extends and adducts arm at shoulder.';
  if (/trapezius/.test(nl)) return 'Elevates, retracts, and rotates scapula upward during overhead abduction.';
  if (/latissimus dorsi/.test(nl)) return 'Extends, adducts, and medially rotates humerus (climbing & swimming prime mover).';
  if (/supraspinatus/.test(nl)) return 'Initiates arm abduction (0–15°) and stabilizes humeral head in glenoid fossa.';
  if (/infraspinatus|teres minor/.test(nl)) return 'Externally rotates humerus and stabilizes posterior rotator cuff.';
  if (/subscapularis/.test(nl)) return 'Internally rotates humerus and prevents anterior humeral head translation.';
  if (/sternocleidomastoid/.test(nl)) return 'Unilaterally tilts head ipsilaterally & rotates chin contralaterally; bilaterally flexes neck.';
  if (/diaphragm/.test(nl)) return 'Contracts & descends during inspiration, enlarging vertical thoracic volume (~75% tidal breathing).';
  if (/intercostal/.test(nl)) return 'External elevates ribs (inspiration); internal/innermost depress ribs (forced expiration) & stabilize chest wall.';
  if (/rectus abdominis/.test(nl)) return 'Flexes lumbar spine, compresses abdominal viscera, and stabilizes pelvic tilt.';
  if (/external oblique|internal oblique|transversus abdominis/.test(nl)) return 'Rotates/flexes trunk laterally and maintains core intra-abdominal pressure.';
  if (/erector spinae|iliocostalis|longissimus|spinalis|multifidus|rotatores/.test(nl)) return 'Extends, laterally flexes, and stabilizes vertebral column posture.';
  if (/gluteus maximus/.test(nl)) return 'Powerful hip extensor (rising from sitting/climbing) and external thigh rotator.';
  if (/gluteus medius|gluteus minimus/.test(nl)) return 'Abducts thigh and levels contralateral pelvis during single-leg stance gait.';
  if (/iliopsoas|psoas major|iliacus/.test(nl)) return 'Primary flexor of hip joint and flexes trunk against resistance.';
  if (/sartorius/.test(nl)) return 'Flexes, abducts, and externally rotates hip while flexing knee (tailor position).';
  if (/rectus femoris|vastus/.test(nl)) return 'Extends knee joint; rectus femoris also assists hip flexion.';
  if (/biceps femoris|semitendinosus|semimembranosus/.test(nl)) return 'Flexes knee joint and extends hip joint during gait propulsion.';
  if (/gastrocnemius|soleus/.test(nl)) return 'Plantarflexes ankle via calcaneal tendon (propulsion in walking/jumping).';
  if (/tibialis anterior/.test(nl)) return 'Dorsiflexes ankle and inverts foot (prevents foot drop during swing phase).';
  if (/levator ani|pubococcygeus|iliococcygeus|coccygeus|sphincter/.test(nl)) return 'Supports pelvic viscera, resists intra-abdominal pressure, and maintains urinary/fecal continence.';
  if (/masseter|temporalis/.test(nl)) return 'Elevates mandible firmly during mastication; posterior temporalis retracts jaw.';
  if (/orbicularis|buccinator|zygomaticus|frontalis/.test(nl)) return 'Modulates facial expression, lip/eyelid sphincter closure, and bolus positioning.';
  if (/flexor/.test(nl)) return 'Produces flexion torque at distal joints along the anterior compartmental axis.';
  if (/extensor/.test(nl)) return 'Produces extension torque at distal joints along the posterior compartmental axis.';
  if (/adductor/.test(nl)) return 'Draws limb segment toward anatomical midline across joint.';
  if (/abductor/.test(nl)) return 'Draws limb segment away from anatomical midline across joint.';
  if (/pronator/.test(nl)) return 'Pronates forearm by rotating radius over ulna.';
  if (/supinator/.test(nl)) return 'Supinates forearm into anatomical palms-anterior alignment.';
  return 'Generates coordinated joint torque, postural stabilization, and dynamic compartment protection.';
}

interface CuratedAtomCard {
  match: RegExp;
  latinName: string;
  location: string;
  attachments: string;
  arterialSupply: string;
  venousDrainage: string;
  innervation: string;
  lymphatics: string;
  functions: string;
  clinicalCorrelation: string;
  radiologyCorrelation?: string;
  linkedTopicId?: string;
  linkedImageId?: string;
}

const CURATED_CARDS: CuratedAtomCard[] = [
  {
    match: /uterus|fundus.*uter|cervix|endometri|myometri|external os|internal os/i,
    latinName: 'Uterus (Corpus, Fundus et Cervix Uteri)',
    location: 'True female pelvis between urinary bladder anteriorly and rectum posteriorly; normally anteverted & anteflexed over superior bladder wall.',
    attachments: 'Suspended by broad ligament, round ligament (→ labia majora), cardinal/transverse cervical ligament (Mackenrodt), and uterosacral ligaments.',
    arterialSupply: 'Uterine artery (anterior division of internal iliac — crosses superior to ureter "water under the bridge" 2 cm lateral to cervix) anastomosing with ovarian artery.',
    venousDrainage: 'Uterine venous plexus along broad ligament → internal iliac veins.',
    innervation: 'Uterovaginal plexus: fundus/body pain via T10–L1 sympathetic afferents; cervix via S2–S4 pelvic splanchnics.',
    lymphatics: 'Fundus → para-aortic nodes; body/isthmus → external iliac nodes; cervix → internal iliac & obturator nodes.',
    functions: 'Gestation, cyclic endometrial decidualization/menstruation, and myometrial contractions for parturition.',
    clinicalCorrelation: 'Ureteral injury during hysterectomy when clamping uterine artery; uterine leiomyomas (fibroids), carcinoma endometrium/cervix (HPV 16/18), and prolapse on cardinal ligament laxity.',
    radiologyCorrelation: 'Transvaginal ultrasound measures endometrial thickness; pelvic MRI stages cervical stromal invasion.',
    linkedTopicId: 'obg-pelvis-labor',
    linkedImageId: 'img-pelvis-xray',
  },
  {
    match: /ovary|ovaries/i,
    latinName: 'Ovarium',
    location: 'Ovarian fossa (Waldeyer) on lateral pelvic wall in angle between external and internal iliac vessels.',
    attachments: 'Attached to posterior leaf of broad ligament via mesovarium, to uterine cornu via ovarian ligament, and to pelvic brim via suspensory ligament (infundibulopelvic ligament carrying ovarian vessels).',
    arterialSupply: 'Ovarian artery arising directly from abdominal aorta at L2 level (descending inside suspensory ligament).',
    venousDrainage: 'Pampiniform-like ovarian plexus: Right ovarian vein → IVC; Left ovarian vein → Left renal vein.',
    innervation: 'Ovarian plexus (T10–T11 sympathetic/visceral afferents — referred periumbilical pain).',
    lymphatics: 'Follows gonadal vessels directly superiorly to para-aortic (lateral aortic) lymph nodes at L2.',
    functions: 'Oogenesis (folliculogenesis) and steroidogenesis (estrogen from granulosa cells, progesterone from corpus luteum).',
    clinicalCorrelation: 'Adnexal torsion compromises suspensory ligament pedicle; ovarian malignancy spreads transcoelomically to omentum & para-aortic nodes.',
    linkedTopicId: 'obg-pelvis-labor',
  },
  {
    match: /fallopian|uterine tube|ampulla|isthmus|fimbria|infundibulum/i,
    latinName: 'Tuba Uterina (Salpinx)',
    location: 'Upper free border of broad ligament (mesosalpinx) spanning laterally from uterine cornu to ovary.',
    attachments: 'Anchored by mesosalpinx; fimbriated ostium opens directly into female peritoneal cavity (communicating portal to outside).',
    arterialSupply: 'Tubal branches of both uterine artery (medial 2/3) and ovarian artery (lateral 1/3) in mesosalpinx.',
    venousDrainage: 'Tubal venous arcade → uterine and ovarian veins.',
    innervation: 'Autonomic uterovaginal & ovarian plexuses (T11–L1 sympathetic + S2–S4 parasympathetic).',
    lymphatics: 'Drains alongside ovarian vessels to para-aortic and internal iliac nodes.',
    functions: 'Captures ovulated oocyte via fimbriae; ampulla is the normal physiological site of fertilization; cilia propel morula into uterine cavity.',
    clinicalCorrelation: 'Ampulla is the commonest site of ectopic pregnancy (95% overall; isthmus ruptures earliest); pelvic inflammatory disease (salpingitis) causes hydrosalpinx & tubal infertility.',
    linkedTopicId: 'obg-pelvis-labor',
  },
  {
    match: /vagina|fornix.*vag/i,
    latinName: 'Vagina',
    location: 'Musculomembranous canal extending superoposteriorly from vestibule between bladder/urethra anteriorly and rectum/Pouch of Douglas posteriorly.',
    attachments: 'Superiorly clasps cervix (anterior, lateral & especially deep posterior fornix abutting rectouterine Pouch of Douglas); supported below by levator ani & perineal body.',
    arterialSupply: 'Vaginal artery + descending cervicovaginal branch of uterine artery forming longitudinal azygos arteries.',
    venousDrainage: 'Vaginal venous plexus → internal iliac veins.',
    innervation: 'Upper 2/3: autonomic uterovaginal plexus (pain-insensitive to touch); lower 1/3: somatic pudendal nerve (S2–S4, sharp somatic sensation).',
    lymphatics: 'Upper → external/internal iliac; middle → internal iliac; lower below hymen → superficial inguinal nodes.',
    functions: 'Copulatory organ, outflow tract for menstrual flow, and distal birth canal.',
    clinicalCorrelation: 'Posterior vaginal fornix touches rectouterine Pouch of Douglas (culdocentesis site for hemoperitoneum); episiotomy protects perineal body during delivery.',
  },
  {
    match: /broad ligament|round ligament|uterosacral|cardinal|suspensory ligament|pouch of douglas|vesico-uterine|mesovarium|mesosalpinx/i,
    latinName: 'Ligamenta et Plicae Peritoneales Pelvis Femininae',
    location: 'Subperitoneal fibromuscular condensations and double-layered peritoneal folds supporting female pelvic viscera.',
    attachments: 'Attach uterus/cervix/ovaries radially to sacrum (uterosacral), pelvic sidewall (cardinal), inguinal canal (round), and iliac fossa (broad/suspensory).',
    arterialSupply: 'Branches of uterine, ovarian, and internal iliac vessels (Sampson artery accompanies round ligament).',
    venousDrainage: 'Pelvic subperitoneal venous plexuses into internal iliac veins.',
    innervation: 'Frankenhauser uterovaginal plexus (T10–L1 & S2–S4).',
    lymphatics: 'Internal iliac, external iliac, and sacral lymph nodes.',
    functions: 'Maintains uterine anteversion (round ligament) and prevents uterovaginal prolapse (cardinal & uterosacral ligaments of DeLancey Level I).',
    clinicalCorrelation: 'Uterine prolapse results from cardinal/uterosacral ligament & pelvic floor attenuation; Rectouterine Pouch of Douglas is the lowest peritoneal recess in upright/supine posture.',
  },
  {
    match: /mammary|lactiferous|cooper|nipple|areola|breast/i,
    latinName: 'Glandula Mammaria',
    location: 'Superficial fascia of anterior chest wall extending from 2nd–6th ribs vertically and sternal border to mid-axillary line horizontally (+ axillary tail of Spence).',
    attachments: 'Separated from pectoralis major/serratus anterior by retromammary space of Chassaignac; skin & fascia supported by fibrous suspensory ligaments of Cooper.',
    arterialSupply: 'Internal thoracic (internal mammary) perforators (medially, 60%), lateral thoracic & thoracoacromial arteries (laterally), posterior intercostals.',
    venousDrainage: 'Axillary, internal thoracic, and posterior intercostal veins (Batson vertebral route).',
    innervation: 'Anterior and lateral cutaneous branches of 2nd–6th intercostal nerves (nipple chiefly T4 dermatome).',
    lymphatics: '75%+ drains via axillary nodes (anterior/pectoral → central → apical); medial quadrants via internal mammary (parasternal) nodes.',
    functions: 'Lactation: prolactin-driven milk synthesis in 15–20 glandular lobes emptying via lactiferous sinuses/ducts to nipple.',
    clinicalCorrelation: 'Infiltration of Cooper ligaments causes skin dimpling; lymphatic obstruction causes peau d orange appearance in breast carcinoma; mastitis spreads along lactiferous ducts.',
  },
  {
    match: /kidney|renal cortex|renal pyramid|renal papilla|renal column|hilum.*kidney|medulla.*kidney|calyx|pelvis.*kidney/i,
    latinName: 'Ren (Cortex, Medulla, Pyramides et Hilum Renale)',
    location: 'Paired retroperitoneal organs at T12–L3 vertebral levels against posterior abdominal wall (right kidney slightly lower under liver; hilum at L1 transpyloric plane).',
    attachments: 'Anchored inside Gerota renal fascia and perirenal fat pad over psoas major & quadratus lumborum; right/left hilum ordered anterior→posterior as Vein–Artery–Pelvis (VAP).',
    arterialSupply: 'Left & right renal arteries arising laterally from abdominal aorta at L1–L2 → segmental (end-arteries) → interlobar → arcuate → cortical radiate → afferent arterioles.',
    venousDrainage: 'Renal veins anterior to arteries draining to IVC (left renal vein crosses anterior to aorta beneath SMA).',
    innervation: 'Renal autonomic plexus (T10–L1 sympathetic & vagal afferents; colic radiates loin to groin).',
    lymphatics: 'Lateral aortic (para-aortic) and paracaval lymph nodes.',
    functions: 'Ultrafiltration (~180 L/day GFR), electrolyte/acid-base/fluid homeostasis, renin-angiotensin BP control, erythropoietin & calcitriol activation.',
    clinicalCorrelation: 'Avascular Brodel line allows nephrotomy; Nutcracker compression of left renal vein; ureteropelvic junction obstruction & renal calculi.',
    radiologyCorrelation: 'NCCT KUB & renal Doppler evaluate calculi, corticomedullary differentiation, hydronephrosis, and renal artery stenosis.',
    linkedTopicId: 'phys-renal-gfr',
    linkedImageId: 'img-histo-glomerulus',
  },
  {
    match: /^(left|right)\s+(ventricle|atrium)|auricle|coronary|papillary muscle|semilunar leaflet|atrioventricular valve|mitral|tricuspid|interventricular septum/i,
    latinName: 'Cor — Camerae, Valvae et Arteriae Coronariae',
    location: 'Middle mediastinum inside fibrous pericardium (T5–T8 vertebra level; apex at left 5th ICS, 9 cm from midline).',
    attachments: 'Anchored to the fibrous skeleton of the heart (annuli fibrosi & trigones); myocardium spirals toward cardiac apex.',
    arterialSupply: 'Left Coronary Artery (LAD + LCx) & Right Coronary Artery arising from left & right aortic sinuses.',
    venousDrainage: 'Great, middle, and small cardiac veins draining via Coronary Sinus into posterior right atrium.',
    innervation: 'Cardiac plexus: sympathetic (T1–T4) & parasympathetic vagal fibers (CN X).',
    lymphatics: 'Subepicardial plexus draining to tracheobronchial and brachiocephalic nodes.',
    functions: 'Low-pressure pulmonary pumping (RA → Tricuspid → RV → Pulmonary Valve) and high-pressure systemic ejection (LA → Mitral → LV → Aortic Valve).',
    clinicalCorrelation: 'LAD occlusion causes anterior wall STEMI; papillary muscle rupture post-MI produces acute severe regurgitation.',
    radiologyCorrelation: 'PA Chest X-ray cardiothoracic ratio <0.50; TTE & CT angiography assess valves and coronaries.',
    linkedTopicId: 'anat-thorax-heart',
    linkedImageId: 'img-heart-gross',
  },
  {
    match: /aorta|aortic arch|pulmonary trunk|vena cava/i,
    latinName: 'Vasa Magna Mediastini (Aorta, Truncus Pulmonalis, Venae Cavae)',
    location: 'Superior and posterior mediastinum traversing diaphragm at T8 (IVC) and T12 (Aorta).',
    attachments: 'Continuous with ventricular outflow annuli and anchored by ligamentum arteriosum.',
    arterialSupply: 'Tunica adventitia nourished by vasa vasorum from bronchial and intercostal arteries.',
    venousDrainage: 'Adventitial venules into azygos/hemiazygos and brachiocephalic tributaries.',
    innervation: 'Aortic arch baroreceptors (CN X); carotid sinus (CN IX) further cranially.',
    lymphatics: 'Para-aortic and anterior/posterior mediastinal lymph nodes.',
    functions: 'Elastic conduit distributing systemic cardiac output (aorta) and venous return (SVC/IVC).',
    clinicalCorrelation: 'Stanford Type A ascending aortic dissection risks hemopericardium and coronary ostial occlusion.',
    linkedTopicId: 'med-cvs-acs',
    linkedImageId: 'img-cadaver-thorax',
  },
  {
    match: /trachea|bronch|lung|lingula|pleura|larynx/i,
    latinName: 'Larynx, Trachea, Bronchi et Pulmones',
    location: 'Neck & thoracic cavity inside pleural sacs flanking mediastinum; carina bifurcates at T4/T5 sternal angle.',
    attachments: 'Trachea suspended from cricoid (C6) to T4/T5 carina; lungs tethered at hilum by pulmonary ligament.',
    arterialSupply: 'Pulmonary arteries (gas exchange) & Bronchial arteries (parenchymal nutrition).',
    venousDrainage: 'Four pulmonary veins to Left Atrium; bronchial veins to azygos/hemiazygos.',
    innervation: 'Pulmonary plexus (CN X bronchoconstrictor & T2–T5 sympathetic bronchodilator).',
    lymphatics: 'Subpleural & parenchymal → bronchopulmonary (hilar) → tracheobronchial nodes.',
    functions: 'Conducting airways and alveolar-capillary gas exchange across lobar and bronchopulmonary segments.',
    clinicalCorrelation: 'Right main bronchus is wider & more vertical → higher risk of foreign body aspiration.',
    linkedTopicId: 'phys-resp-oxyhb',
    linkedImageId: 'img-chest-xray-pa',
  },
  {
    match: /liver|segment of liver|gallbladder|bile duct|hepatic duct|cystic/i,
    latinName: 'Hepar, Vesica Biliaris et Ductus Biliares',
    location: 'Right hypochondrium & epigastrium beneath diaphragm (ribs 7–11); gallbladder fundus at right 9th costal cartilage.',
    attachments: 'Falciform, coronary, triangular ligaments & hepatoduodenal ligament containing portal triad.',
    arterialSupply: 'Hepatic artery proper (25% O2) & Hepatic Portal Vein (75% nutrient-rich); Cystic artery from RHA.',
    venousDrainage: 'Three Hepatic Veins (Right, Middle, Left) directly into retrohepatic IVC.',
    innervation: 'Hepatic plexus (celiac sympathetic + vagal CN X).',
    lymphatics: 'Hepatic nodes at porta hepatis → celiac lymph nodes.',
    functions: 'Bile synthesis/storage, carbohydrate/lipid/protein metabolism, detoxification & clotting factors.',
    clinicalCorrelation: 'Pringle maneuver compresses portal triad; Calot triangle houses cystic artery.',
    linkedTopicId: 'path-git-cirrhosis',
    linkedImageId: 'img-liver-histology',
  },
  {
    match: /stomach|duodenum|jejunum|colon|appendix|pancreas|oesophagus|esophagus|omentum/i,
    latinName: 'Canalis Alimentarius et Glandulae Annexae',
    location: 'Abdominal cavity across foregut (celiac), midgut (SMA), and hindgut (IMA) compartments.',
    attachments: 'Lesser/greater omenta, transverse mesocolon, and mesentery proper.',
    arterialSupply: 'Celiac trunk (foregut), SMA (midgut), IMA (hindgut).',
    venousDrainage: 'Splenic vein + SMV converge posterior to pancreatic neck to form Hepatic Portal Vein.',
    innervation: 'Enteric nervous system modulated by CN X & S2–S4 pelvic splanchnics.',
    lymphatics: 'Celiac, SMA, and IMA nodes → cisterna chyli → thoracic duct.',
    functions: 'Enzymatic digestion, nutrient/fluid absorption, and exocrine/endocrine secretion.',
    clinicalCorrelation: 'McBurney point marks appendix; Griffith & Sudeck points are colonic watershed ischemia zones.',
    linkedTopicId: 'surg-abd-acute',
    linkedImageId: 'img-physio-oxyhb',
  },
  {
    match: /spleen|thymus|tonsil/i,
    latinName: 'Organa Lymphoidea Primaria et Secundaria',
    location: 'Spleen in LUQ (left 9th–11th ribs); Thymus in anterior superior mediastinum; Tonsils in Waldeyer pharyngeal ring.',
    attachments: 'Splenorenal & gastrosplenic ligaments (spleen); sternopericardial fascia (thymus).',
    arterialSupply: 'Splenic artery (tortuous celiac branch), internal thoracic/inferior thyroid (thymus), facial/lingual/pharyngeal (tonsils).',
    venousDrainage: 'Splenic vein → Portal vein; thymic veins → left brachiocephalic vein.',
    innervation: 'Celiac sympathetic & regional pharyngeal plexuses.',
    lymphatics: 'Splenic hilar → celiac nodes; parasternal/tracheobronchial (thymus); jugulodigastric node (palatine tonsil).',
    functions: 'T-cell maturation (thymus), RBC culling & encapsulated-organism opsonization (spleen), mucosal immunity (tonsils).',
    clinicalCorrelation: 'Splenic rupture in blunt trauma produces Kehr sign (left shoulder pain) & post-splenectomy OPSI risk.',
  },
  {
    match: /gyrus|sulcus|cerebell|pons|medulla oblongata|hippocampus|amygdal|corpus callosum|thalamus|ventricle.*brain|putamen|caudate|insula|cortex|cortex|nuclei|globus|substantia|cerebr/i,
    latinName: 'Encephalon (Telencephalon, Diencephalon, Truncus Encephali, Cerebellum)',
    location: 'Cranial cavity enveloped by dura, arachnoid, and pia mater.',
    attachments: 'Stabilized by falx cerebri, tentorium cerebelli, and brainstem continuity at foramen magnum.',
    arterialSupply: 'Internal carotid (ACA, MCA) & Vertebrobasilar (PCA, SCA, AICA, PICA) via Circle of Willis.',
    venousDrainage: 'Superficial & deep cerebral veins → dural venous sinuses → internal jugular vein.',
    innervation: 'Origin of Cranial Nerves I–XII; meninges by CN V & C1–C3.',
    lymphatics: 'Glymphatic clearance to deep cervical lymph nodes.',
    functions: 'Executive cognition, motor/sensory integration, memory encoding (hippocampus), coordination (cerebellum), and vital autonomic drive.',
    clinicalCorrelation: 'MCA occlusion causes contralateral facio-brachial hemiparesis; uncal herniation compresses CN III.',
    linkedTopicId: 'anat-neuro-circle-willis',
    linkedImageId: 'img-brain-mri-sagittal',
  },
];

export function inferMbbsCategory(entry: AnatomicalCatalogEntry): MBBSInspectorCategory {
  const combined = `${entry.raw} ${entry.name}`.toLowerCase();
  if (entry.layer === 'skin' || entry.sys === 'integumentary') return 'skin';
  if (entry.layer === 'bones-joints' || entry.sys === 'skeletal') return 'bone';
  if (
    entry.layer === 'arteries' ||
    entry.layer === 'veins' ||
    entry.sys === 'cardiovascular' ||
    /^(a|aa|v|vv)_/i.test(entry.raw.trim()) ||
    /\b(arteria|artery|arteries|vena|vein|veins|aorta|saphenous|jugular|sinus)\b/i.test(combined)
  ) {
    if (/ventricle|atrium|auricle|valve|leaflet|papillary|septum|pericard/i.test(combined) && !/sinus|vein|artery/i.test(combined)) {
      return 'organ';
    }
    return 'vessel';
  }
  if (
    entry.layer === 'nerves' ||
    entry.sys === 'nervous' ||
    /^(n|nn)_/i.test(entry.raw.trim()) ||
    /\b(nervus|nerve|nerves|plexus|ganglion|chorda tympani)\b/i.test(combined)
  ) {
    if (/gyrus|sulcus|cerebell|pons|medulla oblongata|hippocampus|amygdal|corpus callosum|thalamus|ventricle.*brain|putamen|caudate|insula|cortex|brain/i.test(combined)) {
      return 'organ';
    }
    return 'nerve';
  }
  if (
    entry.layer === 'superficial-muscles' ||
    entry.layer === 'deep-muscles' ||
    entry.layer === 'muscle-insertions' ||
    entry.layer === 'superficial-fascia' ||
    entry.layer === 'deep-fascia' ||
    entry.sys === 'muscular'
  ) {
    return 'muscle';
  }
  if (entry.layer === 'lymphoid' || entry.sys === 'lymphatic') return 'lymphatic';
  return 'organ';
}

function buildCategoryFieldsFromParts(
  category: MBBSInspectorCategory,
  parts: {
    location: string;
    attachments: string;
    actions?: string;
    arterialSupply: string;
    venousDrainage: string;
    innervation: string;
    lymphatics: string;
    functions: string;
    clinicalCorrelation: string;
  }
): MBBSInspectorField[] {
  if (category === 'muscle') {
    return [
      { label: 'Origin', value: parts.attachments, tone: 'teal' },
      { label: 'Insertion', value: parts.location, tone: 'sky' },
      { label: 'Nerve Supply (Root Value)', value: parts.innervation, tone: 'amber' },
      { label: 'Main Actions', value: parts.actions || parts.functions, tone: 'rose' },
      { label: 'Clinical Testing / Applied Anatomy', value: parts.clinicalCorrelation, tone: 'emerald' },
    ];
  }
  if (category === 'nerve') {
    return [
      { label: 'Root Value', value: parts.innervation, tone: 'amber' },
      { label: 'Course & Relations', value: `${parts.location} ${parts.attachments}`.trim(), tone: 'sky' },
      { label: 'Motor Supply', value: parts.functions, tone: 'rose' },
      { label: 'Sensory Supply', value: `${parts.arterialSupply}`, tone: 'teal' },
      { label: 'Clinical Lesion / Palsy Signs', value: parts.clinicalCorrelation, tone: 'emerald' },
    ];
  }
  if (category === 'vessel') {
    return [
      { label: 'Origin / Formation', value: parts.location, tone: 'rose' },
      { label: 'Course & Major Branches / Tributaries', value: `${parts.attachments} ${parts.arterialSupply}`.trim(), tone: 'sky' },
      { label: 'Area of Supply / Drainage', value: `${parts.functions} (${parts.venousDrainage})`, tone: 'teal' },
      { label: 'Clinical / Pulse / Surgical Importance', value: parts.clinicalCorrelation, tone: 'amber' },
    ];
  }
  if (category === 'organ' || category === 'lymphatic') {
    return [
      { label: 'Location & Relations', value: `${parts.location} ${parts.attachments}`.trim(), tone: 'sky' },
      { label: 'Blood & Nerve Supply', value: `${parts.arterialSupply} · Venous: ${parts.venousDrainage} · Nerve: ${parts.innervation}`, tone: 'rose' },
      { label: 'Lymphatic Drainage', value: parts.lymphatics, tone: 'emerald' },
      { label: 'Clinical Correlation', value: parts.clinicalCorrelation, tone: 'amber' },
    ];
  }
  return [
    { label: 'Location & Topography', value: parts.location, tone: 'sky' },
    { label: 'Articulations & Attachments', value: parts.attachments, tone: 'teal' },
    { label: 'Blood & Nerve Supply', value: `${parts.arterialSupply} · ${parts.innervation}`, tone: 'rose' },
    { label: 'Functions', value: parts.functions, tone: 'zinc' },
    { label: 'Clinical Correlation', value: parts.clinicalCorrelation, tone: 'amber' },
  ];
}

export function resolveRichStructureInfo(
  entry: AnatomicalCatalogEntry,
  allCatalog: AnatomicalCatalogEntry[]
): RichStructureInfo {
  const nl = entry.raw.toLowerCase();
  const normalized = normalizeAnatomicalName(entry.name || entry.raw);
  const displayName = normalized.displayName;
  const baseName = normalized.baseName;
  const mbbsCategory = inferMbbsCategory(entry);
  const normalizedKey = `${mbbsCategory}::${baseName.toLowerCase()}`;

  let matchedAttachments =
    'Stabilized within regional fascial compartments and adjacent periosteal/ligamentous planes.';
  if (entry.sys === 'muscular') {
    const cleanRoot = entry.raw
      .replace(/\.(ol|or|el|er|l|r|j|g)$/i, '')
      .replace(/^\(|\)$/g, '')
      .replace(/\s+muscle$/i, '')
      .toLowerCase();
    const related = allCatalog.filter(
      (c) =>
        c.file === '02_muscle_insertions.glb' &&
        c.raw.toLowerCase().includes(cleanRoot.slice(0, Math.min(cleanRoot.length, 16)))
    );
    if (related.length > 0) {
      const hasOrigin = related.some((r) => /\.ol$|\.or$/i.test(r.raw));
      const hasEnd = related.some((r) => /\.el$|\.er$/i.test(r.raw));
      matchedAttachments = `Osteofibrous bone footprints mapped (${hasOrigin ? 'Origins + ' : ''}${hasEnd ? 'Insertions' : 'Tendinous footprints'}): toggle Layer 5b to inspect directly on bone.`;
    }
  }

  // 1. Check comprehensive Indian MBBS dictionary for Muscles, Nerves & Blood Vessels
  const dictMatch = matchMbbsDictionary(
    displayName,
    baseName,
    mbbsCategory === 'muscle' || mbbsCategory === 'nerve' || mbbsCategory === 'vessel'
      ? mbbsCategory
      : undefined
  ) ?? matchMbbsDictionary(
    entry.raw,
    baseName,
    mbbsCategory === 'muscle' || mbbsCategory === 'nerve' || mbbsCategory === 'vessel'
      ? mbbsCategory
      : undefined
  );
  if (dictMatch) {
    const mbbsFields = buildMbbsFieldsFromDictionary(dictMatch);
    return {
      id: entry.id,
      name: displayName,
      latinName: dictMatch.latinName,
      sourceModel: entry.src,
      layerLabel: entry.layer,
      subGroup: entry.sub,
      region: entry.reg,
      system: entry.sys,
      sizeMm: entry.mm,
      location: mbbsFields[0]?.value || entry.reg,
      attachments: mbbsFields[1]?.value || matchedAttachments,
      actions: dictMatch.category === 'muscle' ? dictMatch.actions : undefined,
      arterialSupply:
        dictMatch.category === 'vessel'
          ? dictMatch.originFormation
          : `Segmental vessels of ${entry.reg}`,
      venousDrainage:
        dictMatch.category === 'vessel'
          ? dictMatch.supplyDrainage
          : `Regional companion veins of ${entry.reg}`,
      innervation:
        dictMatch.category === 'muscle'
          ? dictMatch.nerveSupply
          : dictMatch.category === 'nerve'
            ? dictMatch.rootValue
            : `Perivascular autonomic plexus`,
      lymphatics: `Regional deep lymphatics of ${entry.reg}`,
      functions:
        dictMatch.category === 'muscle'
          ? dictMatch.actions
          : dictMatch.category === 'nerve'
            ? dictMatch.motorSupply
            : dictMatch.supplyDrainage,
      clinicalCorrelation:
        dictMatch.category === 'muscle'
          ? dictMatch.clinicalTesting
          : dictMatch.category === 'nerve'
            ? dictMatch.clinicalLesion
            : dictMatch.clinicalImportance,
      linkedTopicId: dictMatch.linkedTopicId,
      pos: entry.pos,
      mbbsCategory: dictMatch.category,
      mbbsFields,
      hasExactDictionaryMatch: true,
      normalizedKey,
    };
  }

  // 2. Check curated visceral / CNS / heart / pelvic organ cards
  const curated = CURATED_CARDS.find(
    (card) => card.match.test(entry.raw) || card.match.test(displayName)
  );
  if (curated) {
    const actions = entry.sys === 'muscular' ? inferMuscleAction(displayName) : undefined;
    const attachments = entry.sys === 'muscular' ? matchedAttachments : curated.attachments;
    return {
      id: entry.id,
      name: displayName,
      latinName: curated.latinName,
      sourceModel: entry.src,
      layerLabel: entry.layer,
      subGroup: entry.sub,
      region: entry.reg,
      system: entry.sys,
      sizeMm: entry.mm,
      location: curated.location,
      attachments,
      actions,
      arterialSupply: curated.arterialSupply,
      venousDrainage: curated.venousDrainage,
      innervation: curated.innervation,
      lymphatics: curated.lymphatics,
      functions: curated.functions,
      clinicalCorrelation: curated.clinicalCorrelation,
      radiologyCorrelation: curated.radiologyCorrelation,
      linkedTopicId: curated.linkedTopicId,
      linkedImageId: curated.linkedImageId,
      pos: entry.pos,
      mbbsCategory,
      mbbsFields: buildCategoryFieldsFromParts(mbbsCategory, {
        location: curated.location,
        attachments,
        actions,
        arterialSupply: curated.arterialSupply,
        venousDrainage: curated.venousDrainage,
        innervation: curated.innervation,
        lymphatics: curated.lymphatics,
        functions: curated.functions,
        clinicalCorrelation: curated.clinicalCorrelation,
      }),
      hasExactDictionaryMatch: true,
      normalizedKey,
    };
  }

  const sideText =
    normalized.side === 'left'
      ? 'Left-sided'
      : normalized.side === 'right'
        ? 'Right-sided'
        : 'Midline / axial';

  const bySystem = (() => {
    switch (entry.sys) {
      case 'skeletal':
        return {
          latin:
            entry.layer === 'bones-joints' && /ligament|capsule|meniscus/i.test(displayName)
              ? 'Systema Articulare (Ligamentum / Capsula)'
              : 'Systema Skeletale (Os / Cartilago)',
          location: `${sideText} osteocartilaginous/articular element in ${entry.reg} (${entry.sub}).`,
          attachments:
            'Provides periosteal anchor for ligaments, joint capsules, and muscle origins/insertions.',
          arterial: `Nutrient, metaphyseal & periosteal arterial networks of ${entry.reg}.`,
          venous: 'Nutrient vein & periosteal venous plexus into deep regional veins.',
          nerve: 'Periosteal & articular branches (Hilton law).',
          lymph: 'Deep periarticular lymphatics to regional draining nodes.',
          fn: 'Structural load-bearing, neurovascular protection, marrow hematopoiesis, and lever-arm kinematics.',
          clinical: `Fracture, dislocation, or sprain involving ${baseName} compromises ${entry.reg} stability.`,
        };
      case 'muscular':
        if (entry.layer === 'superficial-fascia' || entry.layer === 'deep-fascia') {
          return {
            latin: 'Fascia / Aponeurosis / Septum',
            location: `${sideText} investing connective-tissue plane in ${entry.reg}.`,
            attachments:
              'Blends into periosteal bone ridges, intermuscular septa, and osteofibrous retinacula.',
            arterial: 'Fasciocutaneous perforators piercing from underlying deep muscular arteries.',
            venous: 'Superficial and perforating venous networks bridging superficial and deep systems.',
            nerve: 'Pierced by cutaneous sensory nerves and richly innervated by mechanoreceptors.',
            lymph: 'Superficial and deep prefascial lymphatic plexuses.',
            fn: 'Compartmentalizes muscles, directs tendon pull (retinacula), and supports venous muscle pumps.',
            clinical: `Raised pressure inside ${baseName} compartments risks acute compartment syndrome.`,
          };
        }
        return {
          latin:
            nl.endsWith('.ol') || nl.endsWith('.or') || nl.endsWith('.el') || nl.endsWith('.er')
              ? 'Origo et Insertio Musculi'
              : 'Musculus Skeletalis',
          location: `${sideText} muscular compartment in ${entry.reg} (${entry.sub}).`,
          attachments: matchedAttachments,
          arterial: `Segmental muscular arterial branches in ${entry.reg}.`,
          venous: 'Paired venae comitantes accompanying feeding muscular arteries.',
          nerve: `Regional somatic nerve / plexus supply of ${entry.reg}.`,
          lymph: 'Deep fascial lymphatics draining alongside axial veins.',
          fn: inferMuscleAction(displayName),
          clinical: `Strain, tendinopathy, or peripheral nerve palsy manifests as myotomal weakness of ${baseName}.`,
        };
      case 'cardiovascular': {
        const isVein = entry.layer === 'veins' || /vein|sinus|vena cava/i.test(displayName);
        return {
          latin: isVein ? 'Systema Cardiovasculare — Vena / Sinus' : 'Systema Cardiovasculare — Arteria',
          location: `${sideText} ${isVein ? 'venous return pathway' : 'arterial conduit'} in ${entry.reg} (${entry.sub}).`,
          attachments: 'Course supported in perivascular/neurovascular fascia alongside companion vessels.',
          arterial: isVein
            ? 'Runs alongside corresponding named artery.'
            : 'Distributes oxygenated blood from parent arterial trunk.',
          venous: isVein
            ? 'Returns venous blood toward venae cavae / portal system.'
            : 'Accompanied by venae comitantes.',
          nerve: 'Periarterial / perivascular autonomic sympathetic vasomotor plexus.',
          lymph: 'Deep lymphatic trunks ascending along the vascular sheath.',
          fn: `Maintains regional perfusion pressure and circulatory exchange in ${entry.reg}.`,
          clinical: `${isVein ? 'Venous thrombosis or compression' : 'Stenosis, aneurysm, or thromboembolism'} of ${baseName} impairs ${entry.reg} circulation.`,
        };
      }
      case 'nervous':
        return {
          latin: 'Systema Nervosum',
          location: `${sideText} neural structure in ${entry.reg} (${entry.sub}).`,
          attachments:
            'Protected by meninges (CNS) or epineurium/perineurium along neurovascular planes (PNS).',
          arterial: `Vasa nervorum / segmental CNS feeding arteries in ${entry.reg}.`,
          venous: 'Intraneural or dural/vertebral venous plexuses.',
          nerve: 'Conducts somatomotor, somatosensory, special sensory, or autonomic action potentials.',
          lymph: 'Perineural / glymphatic drainage to regional deep cervical or para-aortic nodes.',
          fn: `Coordinates neural signaling, reflex arcs, and sensory-motor integration in ${entry.reg}.`,
          clinical: `Compression, demyelination, or injury to ${baseName} causes focal neurological deficits.`,
        };
      case 'lymphatic':
        return {
          latin: 'Systema Lymphoideum',
          location: `${sideText} lymphoid node station or organ in ${entry.reg} (${entry.sub}).`,
          attachments: 'Anchored within fibrofatty neurovascular planes along named regional veins.',
          arterial: 'Hilar nodal arteriole from adjacent regional artery.',
          venous: 'Hilar venule draining directly to companion vein.',
          nerve: 'Autonomic sympathetic capsular & vascular tone.',
          lymph: 'Filters regional afferent lymph and channels efferents toward thoracic / right lymphatic duct.',
          fn: 'Antigen filtration, T/B lymphocyte activation, and regional immune surveillance.',
          clinical: `Reactive enlargement or metastatic spread to ${baseName} guides clinical palpation and TNM staging.`,
        };
      case 'endocrine':
        return {
          latin: 'Glandula Endocrina',
          location: `${sideText} ductless endocrine organ in ${entry.reg}.`,
          attachments: 'Invested by fibrous capsule and regional suspensory ligaments.',
          arterial: 'High-flow fenestrated endocrine capillary network.',
          venous: 'Venous sinusoids releasing hormones directly into systemic circulation.',
          nerve: 'Autonomic secretomotor and vasomotor innervation.',
          lymph: 'Pericapsular lymphatic drainage to deep regional nodes.',
          fn: 'Synthesizes and secretes systemic hormones regulating homeostasis, metabolism, and stress response.',
          clinical: `Hormonal hypersecretion, adenoma, or compression involving ${baseName}.`,
        };
      case 'reproductive':
        return {
          latin: 'Systema Genitale',
          location: `${sideText} reproductive organ in ${entry.reg} (${entry.sub}).`,
          attachments: 'Stabilized by pelvic fascia, peritoneal ligaments, or urogenital diaphragm.',
          arterial: 'Internal iliac (uterine/vaginal/pudendal or vesicoprostatic) & gonadal arteries.',
          venous: 'Pelvic or pampiniform venous plexus draining to internal iliac or gonadal veins.',
          nerve: 'Hypogastric sympathetic, pelvic splanchnic parasympathetic & pudendal somatic supply.',
          lymph: 'Internal/external iliac, superficial inguinal, or para-aortic lymph nodes.',
          fn: 'Gametogenesis, reproductive hormone synthesis, gestation/lactation, or gamete transport.',
          clinical: `Pelvic pathology, neoplasia, torsion, or surgical landmarks involving ${baseName}.`,
        };
      case 'urinary':
        return {
          latin: 'Systema Urinarium',
          location: `${sideText} retroperitoneal or pelvic urinary structure in ${entry.reg}.`,
          attachments: 'Retroperitoneal Gerota/psoas fascia or subperitoneal pelvic ligaments.',
          arterial: 'Renal, gonadal/aortic segmental, and superior/inferior vesical arteries.',
          venous: 'Renal veins or vesical venous plexus.',
          nerve: 'Renal plexus (T10–L1) & pelvic splanchnic/hypogastric detrusor innervation.',
          lymph: 'Lateral aortic (para-aortic), common iliac, and internal iliac nodes.',
          fn: 'Filtration, electrolyte homeostasis, urine peristalsis, storage, and micturition.',
          clinical: `Calculi impaction, obstructive uropathy, or UTI involving ${baseName}.`,
        };
      case 'sensory':
        return {
          latin: 'Organa Sensuum',
          location: `${sideText} special sensory apparatus in ${entry.reg} (${entry.sub}).`,
          attachments: 'Housed inside bony orbit or petrous temporal bone / external auricular cartilage.',
          arterial: 'Ophthalmic (central retinal/ciliary) or posterior auricular/maxillary tympanic arteries.',
          venous: 'Superior/inferior ophthalmic veins → cavernous sinus; external jugular tributaries.',
          nerve: 'CN II (Optic), CN III/IV/VI, CN V1, CN VII (chorda tympani), CN VIII (Vestibulocochlear).',
          lymph: 'Preauricular, parotid, and upper deep cervical nodes.',
          fn: 'High-acuity optical refraction/phototransduction or acoustic impedance matching.',
          clinical: `Glaucoma, retinal detachment, ossicular fixation (otosclerosis), or mastoiditis involving ${baseName}.`,
        };
      case 'integumentary':
        return {
          latin: 'Integumentum Commune',
          location: `${sideText} cutaneous surface region / envelope of ${entry.reg}.`,
          attachments: 'Anchored via retinacula cutis across superficial fascia to underlying deep fascia.',
          arterial: 'Subdermal & dermal perforator plexuses.',
          venous: 'Superficial subcutaneous venous tributaries.',
          nerve: `Dermatomal & cutaneous sensory nerves of ${entry.reg}.`,
          lymph: 'Superficial dermal lymphatics to cervical, axillary, or inguinal nodes.',
          fn: 'Thermoregulation, barrier immunity, cutaneous sensation, and surface clinical landmarking.',
          clinical: `Surgical Langer lines, dermatomal zoster, or referred cutaneous tenderness over ${baseName}.`,
        };
      default:
        return {
          latin: 'Structura Anatomica',
          location: `${sideText} structure in ${entry.reg} (${entry.sub}).`,
          attachments: 'Anchored by regional fascia, mesenteries, or ligaments.',
          arterial: `Regional arterial supply of ${entry.reg}.`,
          venous: `Deep companion veins of ${entry.reg}.`,
          nerve: `Regional somatic/autonomic innervation of ${entry.reg}.`,
          lymph: `Regional lymph nodes in ${entry.reg}.`,
          fn: 'Specialized regional anatomical & physiological function.',
          clinical: `Clinical assessment and pathology involving ${baseName} in ${entry.reg}.`,
        };
    }
  })();

  const fallbackTopic = ANATOMICAL_STRUCTURES.find(
    (s) =>
      s.layer ===
      (entry.sys === 'skeletal'
        ? 'skeletal'
        : entry.sys === 'cardiovascular'
          ? 'cardiovascular'
          : 'nervous')
  );

  const actions = entry.sys === 'muscular' ? inferMuscleAction(displayName) : undefined;

  return {
    id: entry.id,
    name: displayName,
    latinName: bySystem.latin,
    sourceModel: entry.src,
    layerLabel: entry.layer,
    subGroup: entry.sub,
    region: entry.reg,
    system: entry.sys,
    sizeMm: entry.mm,
    location: bySystem.location,
    attachments: bySystem.attachments,
    actions,
    arterialSupply: bySystem.arterial,
    venousDrainage: bySystem.venous,
    innervation: bySystem.nerve,
    lymphatics: bySystem.lymph,
    functions: bySystem.fn,
    clinicalCorrelation: bySystem.clinical,
    linkedTopicId: fallbackTopic?.linkedTopicId,
    linkedImageId: fallbackTopic?.linkedImageId,
    pos: entry.pos,
    mbbsCategory,
    mbbsFields: buildCategoryFieldsFromParts(mbbsCategory, {
      location: bySystem.location,
      attachments: bySystem.attachments,
      actions,
      arterialSupply: bySystem.arterial,
      venousDrainage: bySystem.venous,
      innervation: bySystem.nerve,
      lymphatics: bySystem.lymph,
      functions: bySystem.fn,
      clinicalCorrelation: bySystem.clinical,
    }),
    hasExactDictionaryMatch: false,
    normalizedKey,
  };
}
