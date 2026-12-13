export type MBBSPhaseId =
  | 'phase-1'
  | 'phase-2'
  | 'phase-3-part-1'
  | 'phase-3-part-2'
  | 'internship';

export type AnatomicalSex = 'male' | 'female';

export type AnatomicalLayerId =
  | 'surface'
  | 'skeletal'
  | 'nervous'
  | 'respiratory'
  | 'cardiovascular'
  | 'digestive'
  | 'urogenital';

export type DissectionLayerId =
  | 'skin'
  | 'superficial-fascia'
  | 'deep-fascia'
  | 'superficial-muscles'
  | 'deep-muscles'
  | 'muscle-insertions'
  | 'arteries'
  | 'veins'
  | 'nerves'
  | 'bones-joints'
  | 'viscera'
  | 'lymphoid';

export type MBBSSystemKey =
  | 'skeletal'
  | 'muscular'
  | 'lymphatic'
  | 'nervous'
  | 'cardiovascular'
  | 'respiratory'
  | 'digestive'
  | 'urinary'
  | 'reproductive'
  | 'endocrine'
  | 'integumentary'
  | 'sensory';

export type InventorySortMode = 'region' | 'alpha' | 'size-asc' | 'size-desc';

export type VisceralSubSystem =
  | 'respiratory'
  | 'digestive'
  | 'endocrine'
  | 'urinary'
  | 'reproductive';

export type OrganExplorationId =
  | 'none'
  | 'heart'
  | 'lungs'
  | 'liver'
  | 'brain'
  | 'stomach-gi'
  | 'urinary'
  | 'urinary-male'
  | 'female-pelvis'
  | 'mammary'
  | 'lymphatic'
  | 'endocrine'
  | 'circle-of-willis'
  | 'brachial-plexus'
  | 'skull'
  | 'spine';

export type CameraViewPreset = 'front' | 'back' | 'left' | 'right' | 'superior';

export type CrossSectionPlane = 'none' | 'axial' | 'sagittal' | 'coronal';

export type MobilePerformanceProfile = 'auto' | 'high' | 'battery-saver';

export interface AnatomicalCatalogEntry {
  id: string;
  raw: string;
  name: string;
  file: string;
  src: string;
  layer: DissectionLayerId;
  sys: MBBSSystemKey | 'custom';
  sub: string;
  focus: OrganExplorationId | null;
  side: 'left' | 'right' | 'midline';
  reg: string;
  pos: [number, number, number];
  mm: number;
}

export type MBBSInspectorCategory =
  | 'muscle'
  | 'nerve'
  | 'vessel'
  | 'organ'
  | 'lymphatic'
  | 'bone'
  | 'skin';

export interface MBBSInspectorField {
  label: string;
  value: string;
  tone?: 'rose' | 'sky' | 'amber' | 'emerald' | 'teal' | 'zinc';
}

export interface RichStructureInfo {
  id: string;
  name: string;
  latinName: string;
  sourceModel: string;
  layerLabel: string;
  subGroup: string;
  region: string;
  system: MBBSSystemKey | 'custom';
  sizeMm: number;
  location: string;
  attachments: string;
  actions?: string;
  arterialSupply: string;
  venousDrainage: string;
  innervation: string;
  lymphatics: string;
  functions: string;
  clinicalCorrelation: string;
  radiologyCorrelation?: string;
  linkedTopicId?: string;
  linkedImageId?: string;
  pos: [number, number, number];
  isCustomUpload?: boolean;
  mbbsCategory?: MBBSInspectorCategory;
  mbbsFields?: MBBSInspectorField[];
  hasExactDictionaryMatch?: boolean;
  normalizedKey?: string;
}

export interface LearningObjective {
  code: string;
  text: string;
  domain: 'Knowledge' | 'Skill' | 'Attitude/Communication';
  core: boolean;
}

export interface TextbookConcept {
  heading: string;
  summary: string;
  keyPoints: string[];
  highYieldTable?: {
    headers: string[];
    rows: string[][];
  };
}

export interface ClinicalCorrelation {
  title: string;
  presentation: string;
  anatomicalOrPhysiologicalBasis: string;
  managementFocus: string;
}

export interface PYQItem {
  id: string;
  exam: string;
  question: string;
  answer: string;
  highYieldNote: string;
}

export interface MCQItem {
  id: string;
  stem: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  difficulty: 'Prof' | 'NEET PG' | 'INI-CET';
}

export interface VivaItem {
  question: string;
  expectedAnswer: string;
  examinerTip: string;
}

export interface Topic3DTarget {
  structureId: string;
  layerFocus: AnatomicalLayerId[];
  recommendedPlane?: CrossSectionPlane;
  sliceNormalized?: number;
  sexPreference?: AnatomicalSex;
  caption: string;
}

export interface CurriculumTopic {
  id: string;
  title: string;
  estimatedMinutes: number;
  learningObjectives: LearningObjective[];
  concepts: TextbookConcept[];
  linkedImageIds: string[];
  atlasTarget: Topic3DTarget;
  clinicalCorrelations: ClinicalCorrelation[];
  pyqs: PYQItem[];
  mcqs: MCQItem[];
  vivaQuestions: VivaItem[];
  revisionPearls: string[];
  mnemonic?: string;
}

export interface CurriculumChapter {
  id: string;
  title: string;
  topics: CurriculumTopic[];
}

export interface CurriculumSystem {
  id: string;
  title: string;
  chapters: CurriculumChapter[];
}

export interface CurriculumSubject {
  id: string;
  title: string;
  nmcCode: string;
  paperFocus: string;
  systems: CurriculumSystem[];
}

export interface MBBSYearPhase {
  id: MBBSPhaseId;
  yearLabel: string;
  shortLabel: string;
  stageType: 'Preclinical' | 'Paraclinical' | 'Clinical & Community' | 'Clinical Specialties' | 'CRMI / Internship';
  description: string;
  subjects: CurriculumSubject[];
}

export interface AnatomicalStructure {
  id: string;
  name: string;
  latinName: string;
  layer: AnatomicalLayerId;
  sexSpecific?: AnatomicalSex | 'both';
  region: 'Head & Neck' | 'Thorax' | 'Abdomen' | 'Pelvis & Perineum' | 'Musculoskeletal';
  anchorPosition: [number, number, number];
  cameraOffset: [number, number, number];
  summary: string;
  arterialSupply: string;
  venousDrainage: string;
  innervation: string;
  lymphatics: string;
  clinicalCorrelation: string;
  radiologyCorrelation: string;
  linkedTopicId: string;
  linkedImageId: string;
}

export interface SavedModelView {
  id: string;
  name: string;
  notes: string;
  createdAt: string;
  sex: AnatomicalSex;
  visibleLayers: Record<AnatomicalLayerId, boolean>;
  layerOpacity: Record<AnatomicalLayerId, number>;
  hiddenStructureIds: string[];
  isolatedStructureId: string | null;
  dissectionAmount: number;
  clipPlane: CrossSectionPlane;
  clipOffset: number;
  showLabels: boolean;
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
  dissectionLayers?: Record<DissectionLayerId, boolean>;
  dissectionOpacity?: Record<DissectionLayerId, number>;
  structureOpacity?: Record<string, number>;
  organFocus?: OrganExplorationId;
  visceralFilters?: Record<VisceralSubSystem, boolean>;
}

export type MedicalAssetCategory =
  | 'Gross Anatomy'
  | 'Cadaver & Prosection'
  | 'Histology & Pathology'
  | 'Radiology (X-Ray / CT / MRI)'
  | 'Clinical Photographs'
  | 'Medical Illustrations'
  | 'Physiology Graphs'
  | 'ECGs & Tracings';

export interface ImageAnnotationPin {
  id: string;
  number: number;
  xPercent: number;
  yPercent: number;
  label: string;
  detail: string;
}

export interface ImageQuizQuestion {
  id: string;
  prompt: string;
  targetPinNumber?: number;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface MedicalImageAsset {
  id: string;
  title: string;
  category: MedicalAssetCategory;
  modality: string;
  system: string;
  phaseHint: string;
  renderType: 'photo' | 'ecg' | 'physiology' | 'radiology-vector' | 'histology-vector' | 'illustration-vector';
  imageSrc?: string;
  vectorVariant?: string;
  description: string;
  attribution: string;
  license: string;
  resolutionLabel: string;
  annotations: ImageAnnotationPin[];
  quiz: ImageQuizQuestion[];
  linkedStructureId?: string;
  linkedTopicId?: string;
}

export interface OSCEStation {
  id: string;
  title: string;
  department: string;
  durationMinutes: number;
  phase: string;
  clinicalScenario: string;
  candidateInstructions: string;
  checklist: {
    step: string;
    marks: number;
    critical: boolean;
  }[];
  examinerViva: VivaItem[];
  linkedImageId?: string;
  linkedStructureId?: string;
}

export interface TopicProgressRecord {
  revised: boolean;
  confidence: 1 | 2 | 3;
  mcqBestScore?: number;
  mcqTotal?: number;
  lastVisitedAt: string;
}
