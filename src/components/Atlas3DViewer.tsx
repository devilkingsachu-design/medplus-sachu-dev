import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  AlertTriangle,
  BookmarkPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crosshair,
  Database,
  Eye,
  EyeOff,
  FolderTree,
  Heart,
  Layers,
  Loader2,
  Mic,
  MicOff,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Tag,
  Target,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CAMERA_VIEW_PRESETS,
  getOrganPresetRequiredFiles,
  getRequiredFilesForLayer,
  getSystemLoadBatches,
  LEGACY_TARGET_MAP,
  mapLegacyLayersToDissection,
  ORGAN_EXPLORATION_PRESETS,
  resolveRichStructureInfo,
  SYSTEM_LAYER_GROUPS,
  SystemBarGroupId,
} from '../data/anatomyCatalogService';
import {
  AnatomyPackManager,
  computeWorldShiftToLocalPos,
  LoadedMeshRecord,
} from '../three/anatomyLoader';
import {
  GeminiSchemaType,
  generateGeminiJson,
  getGeminiApiKey,
} from '../utils/geminiClient';
import {
  createProceduralMicroTextures,
  ProceduralMicroTextures,
} from '../three/anatomyMaterials';
import {
  getSystemPhysiologyLegend,
  SystemPhysiologyController,
} from '../three/systemPhysiologyFX';
import {
  AnatomicalCatalogEntry,
  AnatomicalLayerId,
  AnatomicalSex,
  CameraViewPreset,
  CrossSectionPlane,
  DissectionLayerId,
  MBBSInspectorField,
  MBBSSystemKey,
  MobilePerformanceProfile,
  OrganExplorationId,
  SavedModelView,
  Topic3DTarget,
  VisceralSubSystem,
} from '../types/medical';
import { detectMobileDevice, recordQuizResult } from '../utils/mobileCache';
import {
  parseVoiceDissectCommand,
  VoiceDissectResult,
} from '../utils/voiceDissectParser';
import { AtlasAssetModal } from './AtlasAssetModal';
import { AtlasDrawerTab, AtlasStructureDrawer } from './AtlasStructureDrawer';

interface Atlas3DViewerProps {
  initialTarget?: Topic3DTarget | null;
  pendingSavedView?: SavedModelView | null;
  onConsumeSavedView?: () => void;
  performanceProfile: MobilePerformanceProfile;
  onChangePerformanceProfile: (p: MobilePerformanceProfile) => void;
  onSaveView: (view: SavedModelView) => void;
  onOpenTopic: (topicId: string) => void;
  onOpenImage: (imageId: string) => void;
}

// Bones, Muscles, Organs, Blood Vessels, Nerves, and Lymphatics ON; Skin, Fascia & Attachments OFF
const buildDefaultDissectionVis = (): Record<DissectionLayerId, boolean> => ({
  skin: false,
  'superficial-fascia': false,
  'deep-fascia': false,
  'superficial-muscles': true,
  'deep-muscles': true,
  'muscle-insertions': false,
  arteries: true,
  veins: true,
  nerves: true,
  'bones-joints': true,
  viscera: true,
  lymphoid: true,
});

const DEFAULT_VISCERAL_FILTERS: Record<VisceralSubSystem, boolean> = {
  respiratory: true,
  digestive: true,
  endocrine: true,
  urinary: true,
  reproductive: true,
};

function doesEntryMatchOrganFocus(
  entry: AnatomicalCatalogEntry,
  focus: OrganExplorationId
): boolean {
  if (focus === 'none') return true;
  if (entry.focus === focus) return true;
  if (focus === 'urinary' && entry.sys === 'urinary') return true;
  if (focus === 'lymphatic' && entry.sys === 'lymphatic') return true;
  if (focus === 'endocrine' && entry.sys === 'endocrine') return true;
  if (
    focus === 'female-pelvis' &&
    entry.sys === 'reproductive' &&
    entry.sub !== 'Mammary Glands & Breast'
  ) {
    return true;
  }
  return false;
}

const _projVec = new THREE.Vector3();
const _boxTmp = new THREE.Box3();
const _centerTmp = new THREE.Vector3();
const _boxSizeTmp = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3();
const _targetCtrlPos = new THREE.Vector3();
const _radialPosTmp = new THREE.Vector3();
const _targetPosTmp = new THREE.Vector3();
const _gridPreCamPos = new THREE.Vector3(0.35, 1.15, 2.25);
const _gridPreCtrlPos = new THREE.Vector3(0, 0.94, 0);
const _gridWorldShiftTmp = new THREE.Vector3();
const _gridDesiredCenterTmp = new THREE.Vector3();
const _navSpherical = new THREE.Spherical();
const _navOffset = new THREE.Vector3();

type NavPadAction = 'up' | 'down' | 'left' | 'right' | 'zoomIn' | 'zoomOut';

export const Atlas3DViewer: React.FC<Atlas3DViewerProps> = ({
  initialTarget,
  pendingSavedView,
  onConsumeSavedView,
  performanceProfile,
  onChangePerformanceProfile,
  onSaveView,
  onOpenTopic,
  onOpenImage,
}) => {
  const isMobileDevice = useMemo(() => detectMobileDevice(), []);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const topBarRef = useRef<HTMLDivElement | null>(null);
  const navHoldRef = useRef<{
    action: NavPadAction | null;
    pointerId: number | null;
    downAt: number;
  }>({
    action: null,
    pointerId: null,
    downAt: 0,
  });
  const labelNodesRef = useRef<Map<string, HTMLButtonElement>>(new Map());

  // Sex & Catalog Streaming State
  const [sex, setSex] = useState<AnatomicalSex>(
    () => pendingSavedView?.sex ?? initialTarget?.sexPreference ?? 'male'
  );
  const [catalog, setCatalog] = useState<AnatomicalCatalogEntry[]>([]);
  const [catalogReady, setCatalogReady] = useState(false);
  const [catalogFetchToken, setCatalogFetchToken] = useState(0);
  const [packReloadToken, setPackReloadToken] = useState(0);
  const [viewportResetToken, setViewportResetToken] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadedPackCount, setLoadedPackCount] = useState(0);
  const [loadedFilesSnapshot, setLoadedFilesSnapshot] = useState<Set<string>>(() => new Set());
  const [customMeshCount, setCustomMeshCount] = useState(0);
  const [loadingProgress, setLoadingProgress] = useState<{
    loaded: number;
    total: number;
    currentFile: string;
    systemLabel?: string;
  } | null>(null);
  const [liveResolution, setLiveResolution] = useState<string>('');
  const [aoEnabled, setAoEnabled] = useState<boolean>(!isMobileDevice);
  const [renderBump, setRenderBump] = useState(0);
  const [extraRequestedFile, setExtraRequestedFile] = useState<string | null>(null);

  // Dissection, Selection, Isolation & Visibility State (Solid ON/OFF only)
  const [layerVisibility, setLayerVisibility] = useState<Record<DissectionLayerId, boolean>>(() =>
    buildDefaultDissectionVis()
  );
  const [visceralFilters, setVisceralFilters] =
    useState<Record<VisceralSubSystem, boolean>>(DEFAULT_VISCERAL_FILTERS);
  const [organFocus, setOrganFocus] = useState<OrganExplorationId>('none');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isolatedId, setIsolatedId] = useState<string | null>(null);
  const [isolatedSystemId, setIsolatedSystemId] = useState<MBBSSystemKey | null>(null);
  const [isolatedSubCategory, setIsolatedSubCategory] = useState<string | null>(null);
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => new Set());
  const [explodeAmount, setExplodeAmount] = useState<number>(0);
  const [clipPlane, setClipPlane] = useState<CrossSectionPlane>(
    initialTarget?.recommendedPlane ?? 'none'
  );
  const [clipOffset, setClipOffset] = useState<number>(initialTarget?.sliceNormalized ?? 0);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [dissectOnClick, setDissectOnClick] = useState<boolean>(false);
  const [cutawayEnabled, setCutawayEnabled] = useState<boolean>(true);
  const [stageSupportsCutaway, setStageSupportsCutaway] = useState<boolean>(false);

  // UI Drawers & Banners
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [topBarHeight, setTopBarHeight] = useState<number>(38);
  const [activeNavAction, setActiveNavAction] = useState<NavPadAction | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<AtlasDrawerTab>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'none' : 'inspector'
  );
  const [assetModalOpen, setAssetModalOpen] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Voice-Controlled "God-Mode" 3D Dissection State
  const [voiceSupported] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const win = window as unknown as {
      SpeechRecognition?: unknown;
      webkitSpeechRecognition?: unknown;
    };
    return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
  });
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceParsing, setVoiceParsing] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceCard, setVoiceCard] = useState<VoiceDissectResult | null>(null);
  const voiceRecRef = useRef<{ stop: () => void; abort: () => void } | null>(null);

  // Save View Form
  const [viewName, setViewName] = useState('');
  const [viewNotes, setViewNotes] = useState('');

  // 3D Quiz State
  const [quizActive, setQuizActive] = useState(false);
  const [quizPool, setQuizPool] = useState<AnatomicalCatalogEntry[]>([]);
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizFeedback, setQuizFeedback] = useState<{ correct: boolean; message: string } | null>(
    null
  );

  // WebGL Engine Ref
  const engineRef = useRef<{
    renderer: THREE.WebGLRenderer;
    composer: EffectComposer | null;
    gtaoPass: GTAOPass | null;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    textures: ProceduralMicroTextures;
    packManager: AnatomyPackManager | null;
    clipPlaneObj: THREE.Plane;
    sliceRing: THREE.Mesh;
    physiologyFx: SystemPhysiologyController;
    stageEnvTexture: THREE.Texture | null;
    defaultLights: THREE.Light[];
    isSoftwareGl: boolean;
    requestRender: () => void;
    cameraAnimating: boolean;
    explodeCurrent: number;
    gridBounds: { center: THREE.Vector3; fitDist: number; count: number } | null;
    wasGridAutoFramed: boolean;
    hasSavedPreGridCam: boolean;
    navControl: {
      holdAzimuth: number;
      holdPolar: number;
      holdZoom: number;
      stepAzimuth: number;
      stepPolar: number;
      stepZoom: number;
    };
  } | null>(null);

  const stateRef = useRef({
    selectedId,
    isolatedId,
    isolatedSystemId,
    isolatedSubCategory,
    hiddenIds,
    explodeAmount,
    showLabels,
    dissectOnClick,
    quizActive,
    quizTargetId: '' as string,
    aoEnabled,
    clipPlane,
    performanceProfile,
  });

  const pendingIsolateFocusRef = useRef<string | null>(null);
  const pendingSystemFocusRef = useRef<{
    sysId: MBBSSystemKey;
    subName: string | null;
  } | null>(null);
  const dedicatedCameraRef = useRef<{
    pos: [number, number, number];
    target: [number, number, number];
  } | null>(null);
  const [enrichedMap, setEnrichedMap] = useState<
    Record<string, { latinName: string; fields: MBBSInspectorField[]; modelUsed: string }>
  >(() => {
    try {
      const raw = localStorage.getItem('medatlas_mbbs_struct_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [enrichingKey, setEnrichingKey] = useState<string | null>(null);
  const [selectedFallbackEntry, setSelectedFallbackEntry] =
    useState<AnatomicalCatalogEntry | null>(null);

  const enrichedMapRef = useRef(enrichedMap);
  enrichedMapRef.current = enrichedMap;

  const selectedEntry = useMemo(() => {
    if (!selectedId) return null;
    const fromCat = catalog.find((c) => c.id === selectedId);
    if (fromCat) return fromCat;
    const fromPack = engineRef.current?.packManager?.recordsById.get(selectedId)?.entry;
    if (fromPack) return fromPack;
    if (selectedFallbackEntry?.id === selectedId) return selectedFallbackEntry;
    return null;
  }, [catalog, selectedId, selectedFallbackEntry, renderBump]);

  const richInfo = useMemo(
    () => (selectedEntry ? resolveRichStructureInfo(selectedEntry, catalog) : null),
    [selectedEntry, catalog]
  );

  // Live Gemini fallback & cache for rare sub-branches not in local dictionary
  useEffect(() => {
    if (!richInfo || !selectedEntry) return;
    const key = richInfo.normalizedKey;
    if (
      richInfo.hasExactDictionaryMatch ||
      !key ||
      enrichedMapRef.current[key] ||
      richInfo.mbbsCategory === 'skin' ||
      !getGeminiApiKey()
    ) {
      return;
    }

    let cancelled = false;
    setEnrichingKey(key);

    const category = richInfo.mbbsCategory || 'organ';
    const requiredFieldList =
      category === 'muscle'
        ? [
            'Origin',
            'Insertion',
            'Nerve Supply (Root Value)',
            'Main Actions',
            'Clinical Testing / Applied Anatomy',
          ]
        : category === 'nerve'
          ? [
              'Root Value',
              'Course & Relations',
              'Motor Supply',
              'Sensory Supply',
              'Clinical Lesion / Palsy Signs',
            ]
          : category === 'vessel'
            ? [
                'Origin / Formation',
                'Course & Major Branches / Tributaries',
                'Area of Supply / Drainage',
                'Clinical / Pulse / Surgical Importance',
              ]
            : category === 'bone'
              ? [
                  'Location & Landmarks',
                  'Articulations & Attachments',
                  'Blood & Nerve Supply',
                  'Functions',
                  'Clinical Correlation',
                ]
              : [
                  'Location & Relations',
                  'Blood & Nerve Supply',
                  'Lymphatic Drainage',
                  'Clinical Correlation',
                ];

    const prompt = `Provide concise, accurate, high-yield Indian MBBS exam details for this anatomical structure:
- Structure Name: ${richInfo.name}
- Raw Model Name: ${selectedEntry.raw || richInfo.name}
- Anatomical Category: ${category}
- Region / Sub-group: ${richInfo.region}${richInfo.subGroup ? ` (${richInfo.subGroup})` : ''}

Return JSON with:
1. "latinName": Terminologia Anatomica Latin name.
2. "fields": Exactly ${requiredFieldList.length} items with labels in this exact order:
${requiredFieldList.map((l, idx) => `${idx + 1}. "${l}"`).join('\n')}
Keep each field crisp (1–2 high-yield sentences, MBBS prof/NEET-PG accuracy, including root values or named parent vessels/landmarks).`;

    const schema = {
      type: GeminiSchemaType.OBJECT,
      properties: {
        latinName: { type: GeminiSchemaType.STRING },
        fields: {
          type: GeminiSchemaType.ARRAY,
          items: {
            type: GeminiSchemaType.OBJECT,
            properties: {
              label: { type: GeminiSchemaType.STRING },
              value: { type: GeminiSchemaType.STRING },
            },
            required: ['label', 'value'],
          },
        },
      },
      required: ['latinName', 'fields'],
    };

    generateGeminiJson<{
      latinName?: string;
      fields?: { label?: string; value?: string }[];
    }>({
      contents: prompt,
      systemInstruction:
        'You are an MBBS Anatomy professor generating precise, structured Terminologia Anatomica & Indian MBBS curriculum reference cards.',
      responseSchema: schema,
    })
      .then(({ data, modelUsed }) => {
        if (cancelled || !Array.isArray(data.fields) || data.fields.length === 0) {
          return;
        }
        const tones = ['teal', 'sky', 'amber', 'rose', 'emerald'];
        const cleanedFields: MBBSInspectorField[] = requiredFieldList.map((expectedLabel, idx) => {
          const match =
            data.fields?.find(
              (f) => f.label?.trim().toLowerCase() === expectedLabel.toLowerCase()
            ) ?? data.fields?.[idx];
          return {
            label: expectedLabel,
            value: (match?.value || 'Anatomical reference unavailable.').trim(),
            tone: tones[idx % tones.length] as MBBSInspectorField['tone'],
          };
        });

        const nextItem = {
          latinName: (data.latinName || richInfo.latinName).trim(),
          fields: cleanedFields,
          modelUsed,
        };

        setEnrichedMap((prev) => {
          const keys = Object.keys(prev);
          const trimmed: typeof prev =
            keys.length >= 120
              ? Object.fromEntries(keys.slice(keys.length - 119).map((k) => [k, prev[k]]))
              : { ...prev };
          trimmed[key] = nextItem;
          try {
            localStorage.setItem('medatlas_mbbs_struct_v1', JSON.stringify(trimmed));
          } catch {
            // Ignore storage quota issues on mobile
          }
          return trimmed;
        });
      })
      .catch(() => {
        // Keep instant regional MBBS fallback cleanly on offline/abort
      })
      .finally(() => {
        if (!cancelled) {
          setEnrichingKey((cur) => (cur === key ? null : cur));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [richInfo, selectedEntry]);

  const currentQuizTarget = quizActive ? quizPool[quizIndex] ?? null : null;

  useEffect(() => {
    stateRef.current = {
      selectedId,
      isolatedId,
      isolatedSystemId,
      isolatedSubCategory,
      hiddenIds,
      explodeAmount,
      showLabels,
      dissectOnClick,
      quizActive,
      quizTargetId: currentQuizTarget?.id ?? '',
      aoEnabled,
      clipPlane,
      performanceProfile,
    };
  }, [
    selectedId,
    isolatedId,
    isolatedSystemId,
    isolatedSubCategory,
    hiddenIds,
    explodeAmount,
    showLabels,
    dissectOnClick,
    quizActive,
    currentQuizTarget,
    aoEnabled,
    clipPlane,
    performanceProfile,
  ]);

  const toastTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setStatusNotice(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setStatusNotice((cur) => (cur === msg ? null : cur));
      toastTimerRef.current = null;
    }, 4500);
  }, []);

  const focusCameraOn = useCallback(
    (pos: [number, number, number], target: [number, number, number]) => {
      const eng = engineRef.current;
      if (!eng) return;
      if (!pos.every(Number.isFinite) || !target.every(Number.isFinite)) return;
      _targetCamPos.set(pos[0], pos[1], pos[2]);
      _targetCtrlPos.set(target[0], target[1], target[2]);
      eng.cameraAnimating = true;
      eng.requestRender();
    },
    []
  );

  const focusOnCatalogEntry = useCallback(
    (entry: AnatomicalCatalogEntry) => {
      const eng = engineRef.current;
      const rec = eng?.packManager?.recordsById.get(entry.id);
      let center: [number, number, number] = entry.pos;
      let camOffset = THREE.MathUtils.clamp((entry.mm / 1000) * 3.0, 0.08, 0.95);

      if (eng && rec) {
        _boxTmp.makeEmpty();
        rec.mesh.updateMatrixWorld(true);
        _boxTmp.expandByObject(rec.mesh);
        for (const sub of rec.extraPrimitives) {
          sub.mesh.updateMatrixWorld(true);
          _boxTmp.expandByObject(sub.mesh);
        }

        if (!_boxTmp.isEmpty()) {
          _boxTmp.getCenter(_centerTmp);
          _boxTmp.getSize(_boxSizeTmp);

          // If currently in 100% Explode grid and isolated to this single item, frame the settled grid center
          if (
            stateRef.current.explodeAmount >= 0.99 &&
            stateRef.current.isolatedId === entry.id &&
            rec.hasGridTarget
          ) {
            _centerTmp.set(0, 1.0, 0);
          }

          const diag = _boxSizeTmp.length();
          const maxDim = Math.max(_boxSizeTmp.x, _boxSizeTmp.y, _boxSizeTmp.z, 0.015);
          if (Number.isFinite(diag) && Number.isFinite(_centerTmp.x)) {
            const vFov = THREE.MathUtils.degToRad(eng.camera.fov || 38);
            const hFov =
              2 * Math.atan(Math.tan(vFov * 0.5) * Math.max(eng.camera.aspect || 1, 0.5));
            const minHalfFov = Math.max(0.12, Math.min(vFov, hFov) * 0.5);
            const fitDist = (maxDim * 0.72) / Math.tan(minHalfFov);
            camOffset = THREE.MathUtils.clamp(Math.max(fitDist, diag * 1.45), 0.075, 2.8);
            center = [_centerTmp.x, _centerTmp.y, _centerTmp.z];
          }
        }
      }

      focusCameraOn(
        [center[0] + camOffset * 0.45, center[1] + camOffset * 0.18, center[2] + camOffset],
        center
      );
    },
    [focusCameraOn]
  );

  const focusOnSystemBounds = useCallback(
    (sysId: MBBSSystemKey, subName: string | null): boolean => {
      const eng = engineRef.current;
      const pm = eng?.packManager;
      if (!eng || !pm) return false;

      if (stateRef.current.explodeAmount >= 0.99 && eng.gridBounds && eng.gridBounds.count > 0) {
        const c = eng.gridBounds.center;
        focusCameraOn([c.x, c.y, c.z + eng.gridBounds.fitDist], [c.x, c.y, c.z]);
        return true;
      }

      const sysBox = new THREE.Box3();
      let matchedCount = 0;

      pm.recordsById.forEach((rec) => {
        if (rec.entry.sys !== sysId) return;
        if (subName !== null && (rec.entry.sub || 'General') !== subName) return;
        if (stateRef.current.hiddenIds.has(rec.id)) return;
        rec.mesh.updateMatrixWorld(true);
        sysBox.expandByObject(rec.mesh);
        for (const sub of rec.extraPrimitives) {
          sub.mesh.updateMatrixWorld(true);
          sysBox.expandByObject(sub.mesh);
        }
        matchedCount += 1;
      });

      if (matchedCount === 0 || sysBox.isEmpty()) {
        return false;
      }

      sysBox.getCenter(_centerTmp);
      sysBox.getSize(_boxSizeTmp);
      if (!Number.isFinite(_centerTmp.x) || !Number.isFinite(_boxSizeTmp.length())) {
        return false;
      }

      const diag = Math.max(_boxSizeTmp.length(), 0.05);
      const vFov = THREE.MathUtils.degToRad(eng.camera.fov || 38);
      const halfV = Math.max(0.12, Math.tan(vFov * 0.5));
      const aspect = Math.max(eng.camera.aspect || 1, 0.45);
      const distV = (_boxSizeTmp.y * 0.56) / halfV;
      const distH = (_boxSizeTmp.x * 0.56) / (halfV * aspect);
      const fitDist = THREE.MathUtils.clamp(
        Math.max(distV, distH, diag * 0.9) * 1.18 + _boxSizeTmp.z * 0.45,
        0.14,
        4.2
      );

      focusCameraOn(
        [
          _centerTmp.x + fitDist * 0.22,
          _centerTmp.y + fitDist * 0.08,
          _centerTmp.z + fitDist,
        ],
        [_centerTmp.x, _centerTmp.y, _centerTmp.z]
      );
      return true;
    },
    [focusCameraOn]
  );

  const handleZoomStep = useCallback((factor: number) => {
    const eng = engineRef.current;
    if (!eng) return;
    const offset = eng.camera.position.clone().sub(eng.controls.target);
    if (offset.lengthSq() < 1e-8) {
      offset.set(0, 0.15, 1);
    }
    const maxDist = Math.max(40, eng.controls.maxDistance || 40);
    const len = THREE.MathUtils.clamp(offset.length() * factor, 0.02, maxDist);
    offset.setLength(len);
    const nextPos = eng.controls.target.clone().add(offset);
    focusCameraOn(
      [nextPos.x, nextPos.y, nextPos.z],
      [eng.controls.target.x, eng.controls.target.y, eng.controls.target.z]
    );
  }, [focusCameraOn]);

  // Projected 3D labels
  const labelEntries = useMemo(() => {
    if (!showLabels || quizActive || catalog.length === 0) return [];
    const chosen: AnatomicalCatalogEntry[] = [];
    const seen = new Set<string>();

    const pushEntry = (e: AnatomicalCatalogEntry | undefined) => {
      if (!e || seen.has(e.id) || hiddenIds.has(e.id)) return;
      seen.add(e.id);
      chosen.push(e);
    };

    if (isolatedId !== null) {
      const isoEntry =
        catalog.find((c) => c.id === isolatedId) ??
        engineRef.current?.packManager?.recordsById.get(isolatedId)?.entry ??
        (selectedEntry?.id === isolatedId ? selectedEntry : undefined);
      pushEntry(isoEntry);
      return chosen;
    }

    if (selectedEntry) pushEntry(selectedEntry);

    if (isolatedSystemId !== null) {
      const sysList = catalog
        .filter(
          (c) =>
            c.sys === isolatedSystemId &&
            (isolatedSubCategory === null || (c.sub || 'General') === isolatedSubCategory) &&
            !hiddenIds.has(c.id)
        )
        .sort((a, b) => b.mm - a.mm);
      for (const item of sysList.slice(0, 10)) pushEntry(item);
      return chosen;
    }

    if (organFocus !== 'none') {
      const orgList = catalog.filter(
        (c) => doesEntryMatchOrganFocus(c, organFocus) && !hiddenIds.has(c.id)
      );
      for (const item of orgList.slice(0, 12)) pushEntry(item);
      return chosen;
    }

    const landmarkQueries =
      sex === 'female'
        ? [
            'Frontal bone',
            'Left ventricle',
            'Aortic arch',
            'Trachea',
            'Kidney Capsule (Left)',
            'Liver',
            'Stomach',
            'Spleen',
            'Body Of Uterus',
            'Mammary Lobes (Left)',
            'Humerus (Left)',
            'Femur (Right)',
            'Sciatic nerve (Right)',
          ]
        : [
            'Frontal bone',
            'Left ventricle',
            'Aortic arch',
            'Trachea',
            'Kidney Capsule (Left)',
            'Liver',
            'Stomach',
            'Spleen',
            'Urinary bladder',
            'Humerus (Left)',
            'Femur (Right)',
            'Sciatic nerve (Right)',
          ];

    for (const q of landmarkQueries) {
      const ql = q.toLowerCase();
      const found =
        catalog.find((c) => c.name.toLowerCase() === ql && layerVisibility[c.layer]) ??
        catalog.find((c) => c.name.toLowerCase().includes(ql) && layerVisibility[c.layer]);
      pushEntry(found);
    }
    return chosen;
  }, [
    catalog,
    showLabels,
    quizActive,
    selectedEntry,
    isolatedId,
    isolatedSystemId,
    isolatedSubCategory,
    organFocus,
    hiddenIds,
    layerVisibility,
    sex,
  ]);

  // Load Male or Female catalog JSON whenever `sex` or Retry token changes
  useEffect(() => {
    let active = true;
    setCatalogReady(false);
    setLoadError(null);
    setLoadedPackCount(0);
    setLoadedFilesSnapshot(new Set());

    const catalogUrl = `/models/anatomy/catalog_${sex}.json`;
    fetch(catalogUrl)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status} fetching ${catalogUrl}`);
        return r.json();
      })
      .then((data: AnatomicalCatalogEntry[]) => {
        if (!active) return;
        setCatalog(data);

        const eng = engineRef.current;
        if (eng?.packManager) {
          eng.physiologyFx?.clear();
          eng.packManager.resetForSexSwitch(sex, data);
        }

        setCatalogReady(true);

        if (!initialTarget?.structureId) {
          // Pick a real structure from the lightweight default Skeletal layer so it is mounted immediately
          const defaultEntry =
            sex === 'female'
              ? data.find((c) => /ilium|frontal bone/i.test(c.name) && c.layer === 'bones-joints') ??
                data.find((c) => c.layer === 'bones-joints') ??
                data[0]
              : data.find((c) => c.raw === 'Frontal bone') ??
                data.find((c) => c.layer === 'bones-joints') ??
                data[0];
          if (defaultEntry) setSelectedId(defaultEntry.id);
        }
        setPackReloadToken((t) => t + 1);
      })
      .catch((err) => {
        if (!active) return;
        console.error('Failed to load anatomical catalog:', err);
        setLoadError(
          `Could not load ${sex} anatomy catalog (${err instanceof Error ? err.message : 'network error'}).`
        );
      });

    return () => {
      active = false;
    };
  }, [sex, catalogFetchToken, initialTarget?.structureId]);

  const handleSexSwitch = useCallback(
    (nextSex: AnatomicalSex) => {
      if (nextSex === sex) return;
      pendingIsolateFocusRef.current = null;
      stateRef.current.isolatedId = null;
      setIsolatedId(null);
      setHiddenIds(new Set());
      if (isolatedSystemId !== null) {
        const nextSub = isolatedSystemId === 'reproductive' ? null : isolatedSubCategory;
        stateRef.current.isolatedSubCategory = nextSub;
        setIsolatedSubCategory(nextSub);
        pendingSystemFocusRef.current = { sysId: isolatedSystemId, subName: nextSub };
      }
      if (nextSex === 'male' && (organFocus === 'female-pelvis' || organFocus === 'mammary')) {
        setOrganFocus('urinary-male');
      } else if (nextSex === 'female' && organFocus === 'urinary-male') {
        setOrganFocus('female-pelvis');
      }
      setSex(nextSex);
    },
    [sex, organFocus, isolatedSystemId, isolatedSubCategory]
  );

  // Quiz Answer Handler
  const handleQuizPick = useCallback(
    (pickedId: string) => {
      if (!quizActive || !currentQuizTarget) return;
      const isCorrect = pickedId === currentQuizTarget.id;
      recordQuizResult(isCorrect);
      if (isCorrect) {
        setQuizScore((s) => s + 1);
        setQuizFeedback({
          correct: true,
          message: `Correct — ${currentQuizTarget.name}.`,
        });
      } else {
        const picked = catalog.find((c) => c.id === pickedId);
        setQuizFeedback({
          correct: false,
          message: `You tapped ${picked?.name ?? 'another structure'}. Target was ${currentQuizTarget.name}.`,
        });
      }
      setSelectedId(currentQuizTarget.id);
    },
    [quizActive, currentQuizTarget, catalog]
  );

  const handleMeshClickRef = useRef<
    (id: string, fallbackMeshName?: string, fallbackLayer?: string) => void
  >(() => {});
  useEffect(() => {
    handleMeshClickRef.current = (
      structureId: string,
      fallbackMeshName?: string,
      fallbackLayer?: string
    ) => {
      if (stateRef.current.quizActive) {
        handleQuizPick(structureId);
        return;
      }
      if (stateRef.current.dissectOnClick) {
        setHiddenIds((prev) => {
          const next = new Set(prev);
          next.add(structureId);
          return next;
        });
        return;
      }

      const recEntry =
        engineRef.current?.packManager?.recordsById.get(structureId)?.entry ?? null;
      if (recEntry) {
        setSelectedFallbackEntry(recEntry);
      } else if (fallbackMeshName) {
        const layer = (fallbackLayer as DissectionLayerId | undefined) ?? 'viscera';
        const sys: AnatomicalCatalogEntry['sys'] =
          layer === 'arteries' || layer === 'veins'
            ? 'cardiovascular'
            : layer === 'nerves'
              ? 'nervous'
              : layer === 'lymphoid'
                ? 'lymphatic'
                : layer === 'bones-joints'
                  ? 'skeletal'
                  : layer === 'superficial-muscles' || layer === 'deep-muscles'
                    ? 'muscular'
                    : layer === 'skin'
                      ? 'integumentary'
                      : 'digestive';
        setSelectedFallbackEntry({
          id: structureId,
          raw: fallbackMeshName,
          name: fallbackMeshName,
          file: '3d_scene',
          src: 'Z-Anatomy',
          layer,
          sys,
          sub: 'Anatomical Structure',
          focus: null,
          side: 'midline',
          reg: 'Human Body',
          pos: [0, 1, 0],
          mm: 20,
        });
      }

      setSelectedId(structureId);
      setActiveDrawer('inspector');
      // If isolated mode is active, keep true natural color (blue highlight is suppressed by the visibility/material effect)
    };
  }, [handleQuizPick]);

  // Initialize Three.js Pure Black 4K/Adaptive WebGL Viewport ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const probe = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: isMobileDevice || isSoftwareGl ? 'default' : 'high-performance',
        preserveDrawingBuffer: false,
        stencil: false,
      });
    } catch {
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: false,
          powerPreference: 'default',
        });
      } catch {
        setWebglError('WebGL hardware graphics context is unavailable in this browser.');
        return;
      }
    }

    const initW = Math.max(container.clientWidth, 1);
    const initH = Math.max(container.clientHeight, 1);

    const initialRatio = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2.0);

    renderer.setPixelRatio(initialRatio);
    renderer.setSize(initW, initH);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.localClippingEnabled = true;
    renderer.shadowMap.enabled = false;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    setLiveResolution(`${renderer.domElement.width}×${renderer.domElement.height}`);
    setWebglError(null);

    let isDisposed = false;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('3D GPU context was paused by the device. Tap Reset to restore.');
    };
    const onContextRestored = () => {
      if (isDisposed) return;
      setWebglError(null);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#000000');
    scene.environment = null;

    let stageEnvTexture: THREE.Texture | null = null;
    try {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      stageEnvTexture = pmremGenerator.fromScene(roomEnv, 0.04).texture;
      roomEnv.dispose();
      pmremGenerator.dispose();
    } catch {
      stageEnvTexture = null;
    }

    const camera = new THREE.PerspectiveCamera(38, initW / initH, 0.015, 90);
    camera.position.set(0.35, 1.15, 2.25);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.94, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = isMobileDevice ? 0.16 : 0.08;
    controls.enablePan = true;
    controls.screenSpacePanning = true;
    controls.panSpeed = 1.05;
    controls.minDistance = 0.02;
    controls.maxDistance = 40;
    controls.maxPolarAngle = Math.PI * 0.96;
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.update();

    const hemiLight = new THREE.HemisphereLight(0xf1f5f9, 0x18181b, isMobileDevice ? 0.95 : 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, isMobileDevice ? 1.85 : 2.15);
    keyLight.position.set(1.8, 2.9, 2.3);
    keyLight.castShadow = false;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xbae6fd, 0.85);
    fillLight.position.set(-2.0, 1.4, 1.6);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.1);
    rimLight.position.set(0, 1.8, -2.4);
    scene.add(rimLight);
    const defaultLights: THREE.Light[] = [hemiLight, keyLight, fillLight, rimLight];

    const floorGeo = new THREE.CircleGeometry(0.9, 64);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x050507,
      roughness: 0.85,
      metalness: 0.1,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.y = 0.005;
    floorMesh.receiveShadow = false;
    floorMesh.userData.isStageHelper = true;
    scene.add(floorMesh);

    const ringGeo = new THREE.RingGeometry(0.44, 0.448, 72);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    });
    const baseRing = new THREE.Mesh(ringGeo, ringMat);
    baseRing.position.y = 0.008;
    baseRing.userData.isStageHelper = true;
    scene.add(baseRing);

    const clipPlaneObj = new THREE.Plane(new THREE.Vector3(0, -1, 0), 10);
    const sliceRingGeo = new THREE.PlaneGeometry(0.82, 0.82);
    const sliceRingMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const sliceRing = new THREE.Mesh(sliceRingGeo, sliceRingMat);
    sliceRing.visible = false;
    sliceRing.userData.isStageHelper = true;
    scene.add(sliceRing);

    const physiologyFx = new SystemPhysiologyController(scene);

    let composer: EffectComposer | null = null;
    let renderPass: RenderPass | null = null;
    let gtaoPass: GTAOPass | null = null;
    let outputPass: OutputPass | null = null;
    if (!isSoftwareGl && !isMobileDevice && initW >= 1024) {
      try {
        composer = new EffectComposer(renderer);
        renderPass = new RenderPass(scene, camera);
        composer.addPass(renderPass);

        gtaoPass = new GTAOPass(scene, camera, initW, initH);
        gtaoPass.output = GTAOPass.OUTPUT.Default;
        gtaoPass.updateGtaoMaterial({
          radius: 0.12,
          distanceExponent: 1.5,
          thickness: 0.6,
          scale: 1.0,
          samples: 12,
        });
        composer.addPass(gtaoPass);

        outputPass = new OutputPass();
        composer.addPass(outputPass);
      } catch {
        gtaoPass?.dispose();
        outputPass?.dispose();
        renderPass?.dispose();
        composer?.dispose();
        composer = null;
        renderPass = null;
        gtaoPass = null;
        outputPass = null;
      }
    }

    const textures = createProceduralMicroTextures(isMobileDevice);

    let rafId = 0;
    let timerId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTickTime = performance.now();

    function afterDraw(cb: () => void) {
      if (isDisposed) return;
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || gl.isContextLost?.() || typeof gl.fenceSync !== 'function') {
          timerId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (isDisposed) {
            try {
              if (sync) gl.deleteSync(sync);
            } catch {
              // ignore on teardown
            }
            return;
          }
          try {
            if (gl.isContextLost?.()) {
              if (sync) gl.deleteSync(sync);
              cb();
              return;
            }
            const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (st === gl.UNSIGNALED) {
              timerId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              timerId = window.setTimeout(cb, 80);
            }
          } catch {
            timerId = window.setTimeout(cb, 80);
          }
        };
        timerId = window.setTimeout(poll, 5);
      } catch {
        timerId = window.setTimeout(cb, 80);
      }
    }

    const updateProjectedLabels = () => {
      const st = stateRef.current;
      const eng = engineRef.current;
      if (!eng || !st.showLabels || !eng.packManager) return;
      if (!eng.packManager.rootGroup.visible || (st.isolatedSystemId !== null && st.isolatedId === null)) {
        labelNodesRef.current.forEach((btn) => {
          btn.style.opacity = '0';
          btn.style.pointerEvents = 'none';
        });
        return;
      }
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width <= 0 || height <= 0) return;

      labelNodesRef.current.forEach((btn, id) => {
        const rec = eng.packManager?.recordsById.get(id);
        if (!rec || !rec.mesh.visible) {
          btn.style.opacity = '0';
          btn.style.pointerEvents = 'none';
          return;
        }
        rec.mesh.updateMatrixWorld(true);
        _boxTmp.setFromObject(rec.mesh);
        if (_boxTmp.isEmpty()) {
          _projVec.copy(rec.mesh.position);
        } else {
          _boxTmp.getCenter(_projVec);
        }
        _projVec.project(camera);
        if (
          _projVec.z < -1 ||
          _projVec.z > 1 ||
          !Number.isFinite(_projVec.x) ||
          !Number.isFinite(_projVec.y)
        ) {
          btn.style.opacity = '0';
          btn.style.pointerEvents = 'none';
          return;
        }
        const x = (_projVec.x * 0.5 + 0.5) * width;
        const y = (-_projVec.y * 0.5 + 0.5) * height;
        btn.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
        btn.style.opacity = '1';
        btn.style.pointerEvents = 'auto';
      });
    };

    const requestRender = () => {
      if (isDisposed || document.hidden) return;
      const glCtx = renderer.getContext();
      if (glCtx?.isContextLost?.()) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      rafId = requestAnimationFrame(() => {
        if (isDisposed || document.hidden || renderer.getContext()?.isContextLost?.()) {
          renderBusy = false;
          return;
        }
        renderDirty = false;
        const now = performance.now();
        const delta = Math.min((now - lastTickTime) / 1000, 0.1);
        lastTickTime = now;

        const eng = engineRef.current;
        const st = stateRef.current;
        let needsAnotherFrame = false;

        if (eng) {
          if (eng.cameraAnimating) {
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, 7, delta);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, 7, delta);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, 7, delta);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetCtrlPos.x, 7, delta);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetCtrlPos.y, 7, delta);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetCtrlPos.z, 7, delta);
            if (
              camera.position.distanceTo(_targetCamPos) < 0.006 &&
              controls.target.distanceTo(_targetCtrlPos) < 0.006
            ) {
              camera.position.copy(_targetCamPos);
              controls.target.copy(_targetCtrlPos);
              eng.cameraAnimating = false;
            } else {
              needsAnotherFrame = true;
            }
          }

          const nc = eng.navControl;
          const hasHoldMotion =
            nc.holdAzimuth !== 0 || nc.holdPolar !== 0 || nc.holdZoom !== 0;
          const hasStepMotion =
            Math.abs(nc.stepAzimuth) > 0.0004 ||
            Math.abs(nc.stepPolar) > 0.0004 ||
            Math.abs(nc.stepZoom) > 0.0004;

          if (hasHoldMotion || hasStepMotion) {
            const navDamp = eng.isSoftwareGl ? 24 : 13;
            const nextStepAz = THREE.MathUtils.damp(nc.stepAzimuth, 0, navDamp, delta);
            const nextStepPol = THREE.MathUtils.damp(nc.stepPolar, 0, navDamp, delta);
            const nextStepZoom = THREE.MathUtils.damp(nc.stepZoom, 0, navDamp, delta);

            const dAz = (nc.stepAzimuth - nextStepAz) + nc.holdAzimuth * delta;
            const dPol = (nc.stepPolar - nextStepPol) + nc.holdPolar * delta;
            const dZoom = (nc.stepZoom - nextStepZoom) + nc.holdZoom * delta;

            nc.stepAzimuth = Math.abs(nextStepAz) < 0.0002 ? 0 : nextStepAz;
            nc.stepPolar = Math.abs(nextStepPol) < 0.0002 ? 0 : nextStepPol;
            nc.stepZoom = Math.abs(nextStepZoom) < 0.0002 ? 0 : nextStepZoom;

            _navOffset.copy(camera.position).sub(controls.target);
            if (_navOffset.lengthSq() < 1e-8) {
              _navOffset.set(0, 0.15, 0.6);
            }
            _navSpherical.setFromVector3(_navOffset);
            _navSpherical.theta += dAz;
            _navSpherical.phi = THREE.MathUtils.clamp(
              _navSpherical.phi + dPol,
              0.08,
              Math.PI * 0.94
            );
            const minDist = Math.max(0.02, controls.minDistance || 0.02);
            const maxDist = Math.max(40, controls.maxDistance || 40);
            _navSpherical.radius = THREE.MathUtils.clamp(
              _navSpherical.radius * Math.exp(dZoom),
              minDist,
              maxDist
            );
            _navOffset.setFromSpherical(_navSpherical);
            camera.position.copy(controls.target).add(_navOffset);
            camera.lookAt(controls.target);
            needsAnotherFrame = true;
          }

          const prevExplode = eng.explodeCurrent;
          if (Math.abs(eng.explodeCurrent - st.explodeAmount) > 0.0015) {
            eng.explodeCurrent = THREE.MathUtils.damp(eng.explodeCurrent, st.explodeAmount, 9, delta);
            needsAnotherFrame = true;
          } else {
            eng.explodeCurrent = st.explodeAmount;
          }

          const radialT = eng.explodeCurrent;
          const gridBlend =
            radialT > 0.85 ? THREE.MathUtils.smoothstep(radialT, 0.85, 1.0) : 0;
          const posDampLambda = eng.isSoftwareGl ? 32 : 12;

          eng.packManager?.recordsById.forEach((rec) => {
            if (
              !rec.mesh.visible &&
              radialT === 0 &&
              prevExplode === 0 &&
              rec.mesh.position.distanceToSquared(rec.originalPos) < 1e-8
            ) {
              return;
            }

            _radialPosTmp.set(
              rec.originalPos.x + rec.explodeDir.x * radialT,
              rec.originalPos.y + rec.explodeDir.y * radialT,
              rec.originalPos.z + rec.explodeDir.z * radialT
            );

            if (gridBlend > 0 && rec.hasGridTarget) {
              _targetPosTmp.copy(_radialPosTmp).lerp(rec.gridTargetPos, gridBlend);
            } else {
              _targetPosTmp.copy(_radialPosTmp);
            }

            if (rec.mesh.position.distanceToSquared(_targetPosTmp) > 1e-7) {
              rec.mesh.position.x = THREE.MathUtils.damp(
                rec.mesh.position.x,
                _targetPosTmp.x,
                posDampLambda,
                delta
              );
              rec.mesh.position.y = THREE.MathUtils.damp(
                rec.mesh.position.y,
                _targetPosTmp.y,
                posDampLambda,
                delta
              );
              rec.mesh.position.z = THREE.MathUtils.damp(
                rec.mesh.position.z,
                _targetPosTmp.z,
                posDampLambda,
                delta
              );
              if (rec.mesh.position.distanceToSquared(_targetPosTmp) > 2e-7) {
                needsAnotherFrame = true;
              } else {
                rec.mesh.position.copy(_targetPosTmp);
              }
            } else {
              rec.mesh.position.copy(_targetPosTmp);
            }

            for (const sub of rec.extraPrimitives) {
              _radialPosTmp.set(
                sub.originalPos.x + rec.explodeDir.x * radialT,
                sub.originalPos.y + rec.explodeDir.y * radialT,
                sub.originalPos.z + rec.explodeDir.z * radialT
              );
              if (gridBlend > 0 && rec.hasGridTarget) {
                _targetPosTmp.copy(_radialPosTmp).lerp(sub.gridTargetPos, gridBlend);
              } else {
                _targetPosTmp.copy(_radialPosTmp);
              }

              if (sub.mesh.position.distanceToSquared(_targetPosTmp) > 1e-7) {
                sub.mesh.position.x = THREE.MathUtils.damp(
                  sub.mesh.position.x,
                  _targetPosTmp.x,
                  posDampLambda,
                  delta
                );
                sub.mesh.position.y = THREE.MathUtils.damp(
                  sub.mesh.position.y,
                  _targetPosTmp.y,
                  posDampLambda,
                  delta
                );
                sub.mesh.position.z = THREE.MathUtils.damp(
                  sub.mesh.position.z,
                  _targetPosTmp.z,
                  posDampLambda,
                  delta
                );
                if (sub.mesh.position.distanceToSquared(_targetPosTmp) > 2e-7) {
                  needsAnotherFrame = true;
                } else {
                  sub.mesh.position.copy(_targetPosTmp);
                }
              } else {
                sub.mesh.position.copy(_targetPosTmp);
              }
            }
          });

          if (eng.physiologyFx.hasActiveAnimation) {
            eng.physiologyFx.update(now * 0.001);
            needsAnotherFrame = true;
          }
        }

        const didDamp = controls.update();
        if (didDamp && controls.enableDamping) {
          needsAnotherFrame = true;
        }

        try {
          const useComposer =
            Boolean(composer && gtaoPass) &&
            !isSoftwareGl &&
            !isMobileDevice &&
            st.performanceProfile === 'high' &&
            st.aoEnabled &&
            st.clipPlane === 'none';

          if (useComposer && composer) {
            composer.render();
          } else {
            renderer.setRenderTarget(null);
            renderer.render(scene, camera);
          }
        } catch {
          try {
            renderer.setRenderTarget(null);
            gtaoPass?.dispose();
            outputPass?.dispose();
            renderPass?.dispose();
            composer?.dispose();
            composer = null;
            renderPass = null;
            gtaoPass = null;
            outputPass = null;
            if (engineRef.current) {
              engineRef.current.composer = null;
              engineRef.current.gtaoPass = null;
            }
            renderer.render(scene, camera);
          } catch {
            // Suppress fatal render loop exception if GPU context was lost mid-frame
          }
        }

        updateProjectedLabels();

        const done = () => {
          if (isDisposed) return;
          renderBusy = false;
          if (renderDirty || needsAnotherFrame) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    engineRef.current = {
      renderer,
      composer,
      gtaoPass,
      scene,
      camera,
      controls,
      textures,
      packManager: null,
      clipPlaneObj,
      sliceRing,
      physiologyFx,
      stageEnvTexture,
      defaultLights,
      isSoftwareGl,
      requestRender,
      cameraAnimating: false,
      explodeCurrent: 0,
      gridBounds: null,
      wasGridAutoFramed: false,
      hasSavedPreGridCam: false,
      navControl: {
        holdAzimuth: 0,
        holdPolar: 0,
        holdZoom: 0,
        stepAzimuth: 0,
        stepPolar: 0,
        stepZoom: 0,
      },
    };

    controls.addEventListener('start', () => {
      if (engineRef.current) {
        engineRef.current.cameraAnimating = false;
        const nc = engineRef.current.navControl;
        nc.holdAzimuth = 0;
        nc.holdPolar = 0;
        nc.holdZoom = 0;
        nc.stepAzimuth = 0;
        nc.stepPolar = 0;
        nc.stepZoom = 0;
      }
    });
    controls.addEventListener('change', requestRender);

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 10) return;
      const eng = engineRef.current;
      if (!eng?.packManager) return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      const visibleClickables = eng.packManager.clickableMeshes.filter((mesh) => {
        let cur: THREE.Object3D | null = mesh;
        while (cur) {
          if (!cur.visible) return false;
          cur = cur.parent;
        }
        return true;
      });

      const getMeshLayer = (mesh: THREE.Mesh): string | undefined =>
        (mesh.userData.layer as string | undefined) ??
        eng.packManager?.recordsById.get(mesh.userData.structureId as string)?.entry.layer;

      const hasVisibleInternalStructures = visibleClickables.some(
        (m) => getMeshLayer(m) !== 'skin'
      );

      // Ignore outer Skin unless Skin/Sensory is isolated or all non-skin layers are hidden
      const allowSkinRaycast =
        !hasVisibleInternalStructures ||
        stateRef.current.isolatedId !== null ||
        stateRef.current.isolatedSystemId === 'integumentary' ||
        stateRef.current.isolatedSystemId === 'sensory';
      const raycastTargets = allowSkinRaycast
        ? visibleClickables
        : visibleClickables.filter((m) => getMeshLayer(m) !== 'skin');

      const hits = raycaster.intersectObjects(raycastTargets, false);
      if (hits.length > 0) {
        let hitObj: THREE.Object3D | null = hits[0].object;
        let hitId = hitObj.userData?.structureId as string | undefined;
        let hitLayer = hitObj.userData?.layer as string | undefined;
        while (!hitId && hitObj?.parent) {
          hitObj = hitObj.parent;
          hitId = hitObj.userData?.structureId as string | undefined;
          hitLayer = hitLayer ?? (hitObj.userData?.layer as string | undefined);
        }
        const resolvedId = hitId || hits[0].object.name || `mesh_${hits[0].object.id}`;
        handleMeshClickRef.current(
          resolvedId,
          hits[0].object.name || resolvedId,
          hitLayer
        );
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container || isDisposed) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer?.setSize(w, h);
      setLiveResolution(`${renderer.domElement.width}×${renderer.domElement.height}`);
      requestRender();
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    const onVisibilityChange = () => {
      if (document.hidden) {
        cancelAnimationFrame(rafId);
        clearTimeout(timerId);
        renderBusy = false;
      } else {
        requestRender();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    requestRender();

    return () => {
      isDisposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      physiologyFx.dispose();
      engineRef.current?.packManager?.dispose();
      textures.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      sliceRingGeo.dispose();
      sliceRingMat.dispose();
      stageEnvTexture?.dispose();
      gtaoPass?.dispose();
      outputPass?.dispose();
      renderPass?.dispose();
      composer?.dispose();
      scene.clear();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      engineRef.current = null;
    };
  }, [isMobileDevice, viewportResetToken]);

  // Instantiate PackManager once catalog is ready
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng || !catalogReady || eng.packManager) return;

    const pm = new AnatomyPackManager(
      sex,
      catalog,
      eng.textures,
      [eng.clipPlaneObj],
      isMobileDevice
    );
    eng.packManager = pm;
    eng.scene.add(pm.rootGroup);
    setRenderBump((b) => b + 1);
  }, [catalogReady, catalog, sex, isMobileDevice, viewportResetToken]);

  // Adaptive pixelRatio up to 2.0 with shadow maps disabled for mobile memory safety
  useEffect(() => {
    const eng = engineRef.current;
    const container = mountRef.current;
    if (!eng || !container) return;

    if (!eng.isSoftwareGl) {
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      let targetRatio = Math.min(window.devicePixelRatio || 1, 2.0);
      if (performanceProfile === 'battery-saver') {
        targetRatio = 1;
      } else if (!isMobileDevice && performanceProfile === 'high') {
        const dpr = window.devicePixelRatio || 1;
        const max4kScale = Math.min(3840 / w, 2160 / h);
        targetRatio = THREE.MathUtils.clamp(Math.max(dpr, Math.min(max4kScale, 2.5)), 1, 3);
      }
      eng.renderer.setPixelRatio(targetRatio);
      eng.renderer.setSize(w, h);
      eng.composer?.setPixelRatio(targetRatio);
      eng.composer?.setSize(w, h);
      const stageActive =
        stateRef.current.isolatedSystemId !== null && stateRef.current.isolatedId === null;
      eng.scene.environment = stageActive ? eng.stageEnvTexture : null;
      eng.renderer.toneMapping = stageActive ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
      eng.renderer.toneMappingExposure = stageActive ? 1.15 : 1.0;
      for (const l of eng.defaultLights) l.visible = !stageActive;
      eng.renderer.shadowMap.enabled = stageActive && !eng.isSoftwareGl;
      eng.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      setLiveResolution(`${eng.renderer.domElement.width}×${eng.renderer.domElement.height}`);
    }
    eng.requestRender();
  }, [performanceProfile, aoEnabled, isMobileDevice, viewportResetToken]);

  // Progressive 150ms System Batch Streaming with Mobile-Safe GLBs & Shared PBR Materials
  useEffect(() => {
    const eng = engineRef.current;
    const pm = eng?.packManager;
    if (!eng || !pm || !catalogReady) return;

    const lightweight = isMobileDevice || performanceProfile === 'battery-saver';
    let cancelled = false;
    setLoadError(null);

    const enforceStrictIsolateMask = (
      activeIsoId: string | null,
      activeSysId: MBBSSystemKey | null,
      activeSubName: string | null
    ) => {
      if (activeIsoId !== null) {
        const isoRec = pm.recordsById.get(activeIsoId);
        const isolatedObjects = new Set<THREE.Object3D>();
        if (isoRec) {
          isoRec.mesh.traverse((desc) => isolatedObjects.add(desc));
          for (const sub of isoRec.extraPrimitives) {
            sub.mesh.traverse((desc) => isolatedObjects.add(desc));
          }
        }
        eng.scene.traverse((obj) => {
          if (obj.userData?.isStageHelper) return;
          if (obj instanceof THREE.Mesh) {
            const belongs =
              isolatedObjects.has(obj) || obj.userData?.structureId === activeIsoId;
            obj.visible = belongs;
            if (belongs) {
              let p: THREE.Object3D | null = obj.parent;
              while (p && p !== eng.scene) {
                p.visible = true;
                p = p.parent;
              }
            }
          }
        });
        return;
      }

      if (activeSysId !== null) {
        const sysObjects = new Set<THREE.Object3D>();
        pm.recordsById.forEach((rec) => {
          if (rec.entry.sys !== activeSysId) return;
          if (activeSubName !== null && (rec.entry.sub || 'General') !== activeSubName) return;
          if (stateRef.current.hiddenIds.has(rec.id)) return;
          rec.mesh.traverse((desc) => sysObjects.add(desc));
          for (const sub of rec.extraPrimitives) {
            sub.mesh.traverse((desc) => sysObjects.add(desc));
          }
        });
        eng.scene.traverse((obj) => {
          if (obj.userData?.isStageHelper) return;
          if (obj instanceof THREE.Mesh) {
            const recId = obj.userData?.structureId as string | undefined;
            const rec = recId ? pm.recordsById.get(recId) : undefined;
            const objSys = (rec?.entry.sys ?? obj.userData?.sys) as MBBSSystemKey | undefined;
            const objSub = (rec?.entry.sub ?? obj.userData?.sub ?? 'General') as string;
            const isHidden = recId ? stateRef.current.hiddenIds.has(recId) : false;
            const belongs =
              sysObjects.has(obj) ||
              (objSys === activeSysId &&
                (activeSubName === null || objSub === activeSubName) &&
                !isHidden);
            obj.visible = belongs;
            if (belongs) {
              let p: THREE.Object3D | null = obj.parent;
              while (p && p !== eng.scene) {
                p.visible = true;
                p = p.parent;
              }
            }
          }
        });
      }
    };

    const runMaskNow = () =>
      enforceStrictIsolateMask(
        stateRef.current.isolatedId,
        stateRef.current.isolatedSystemId,
        stateRef.current.isolatedSubCategory
      );

    if (isolatedSystemId !== null) {
      // Dedicated 4K procedural physiological stage replaces low-poly full-body GLBs
      pm.rootGroup.visible = false;
      setLoadingProgress(null);
      setRenderBump((b) => b + 1);
      eng.requestRender();
      return () => {
        cancelled = true;
      };
    }

    if (organFocus !== 'none') {
      const neededFiles = new Set<string>(getOrganPresetRequiredFiles(organFocus, sex));
      if (extraRequestedFile) {
        neededFiles.add(extraRequestedFile);
      }
      pm.disposeUnneededFiles(neededFiles);
      setLoadedPackCount(pm.loadedFiles.size);
      setLoadedFilesSnapshot(new Set(pm.loadedFiles));

      pm.ensureFilesLoaded(
        Array.from(neededFiles),
        (info) => {
          if (!cancelled) setLoadingProgress(info);
        },
        () => cancelled
      ).then((res) => {
        if (cancelled) return;
        setLoadingProgress(null);
        setLoadedPackCount(pm.loadedFiles.size);
        setLoadedFilesSnapshot(new Set(pm.loadedFiles));
        if (res.failed.length > 0 && pm.loadedFiles.size === 0) {
          setLoadError(`Failed to load ${res.failed[0].file}: ${res.failed[0].reason}`);
        }
        runMaskNow();
        setRenderBump((b) => b + 1);
        eng.requestRender();
      });

      return () => {
        cancelled = true;
      };
    }

    const batches = getSystemLoadBatches(layerVisibility, sex, lightweight, extraRequestedFile);
    const neededFiles = new Set<string>();
    for (const b of batches) {
      for (const f of b.files) neededFiles.add(f);
    }

    // Explicitly dispose hidden/unused systems so mobile RAM stays flat
    pm.disposeUnneededFiles(neededFiles);
    setLoadedPackCount(pm.loadedFiles.size);
    setLoadedFilesSnapshot(new Set(pm.loadedFiles));

    if (batches.length === 0) {
      setLoadingProgress(null);
      runMaskNow();
      setRenderBump((b) => b + 1);
      eng.requestRender();
      return () => {
        cancelled = true;
      };
    }

    pm.ensureSystemBatchesLoaded(
      batches,
      150,
      (info) => {
        if (!cancelled) setLoadingProgress(info);
      },
      () => {
        if (cancelled) return;
        runMaskNow();
        setLoadedPackCount(pm.loadedFiles.size);
        setLoadedFilesSnapshot(new Set(pm.loadedFiles));
        setRenderBump((b) => b + 1);
        eng.requestRender();
      },
      () => cancelled
    ).then((res) => {
      if (cancelled) return;
      setLoadingProgress(null);
      setLoadedPackCount(pm.loadedFiles.size);
      setLoadedFilesSnapshot(new Set(pm.loadedFiles));
      if (res.failed.length > 0 && pm.loadedFiles.size === 0) {
        setLoadError(`Failed to load ${res.failed[0].file}: ${res.failed[0].reason}`);
      }
      runMaskNow();
      setRenderBump((b) => b + 1);
      eng.requestRender();
    });

    return () => {
      cancelled = true;
    };
  }, [
    catalogReady,
    catalog,
    sex,
    layerVisibility,
    organFocus,
    isolatedSystemId,
    performanceProfile,
    packReloadToken,
    isMobileDevice,
    extraRequestedFile,
    viewportResetToken,
  ]);

  // Auto-focus newly mounted structure once its pack finishes streaming during Isolate mode
  useEffect(() => {
    if (!isolatedId || pendingIsolateFocusRef.current !== isolatedId) return;
    const rec = engineRef.current?.packManager?.recordsById.get(isolatedId);
    if (!rec) return;
    pendingIsolateFocusRef.current = null;
    focusOnCatalogEntry(rec.entry);
  }, [renderBump, isolatedId, focusOnCatalogEntry]);

  // Auto-focus isolated system or sub-category bounding box once its packs are mounted
  useEffect(() => {
    const pending = pendingSystemFocusRef.current;
    if (isolatedId !== null || !isolatedSystemId || !pending) return;
    if (pending.sysId !== isolatedSystemId || pending.subName !== isolatedSubCategory) return;
    const pm = engineRef.current?.packManager;
    if (!pm) return;

    const requiredForTarget = new Set<string>();
    for (const entry of catalog) {
      if (entry.sys !== isolatedSystemId) continue;
      if (isolatedSubCategory !== null && (entry.sub || 'General') !== isolatedSubCategory) {
        continue;
      }
      if (entry.file && entry.file !== '3d_scene' && !entry.file.startsWith('custom_')) {
        requiredForTarget.add(entry.file);
      }
    }

    const allTargetFilesLoaded = Array.from(requiredForTarget).every((f) => pm.loadedFiles.has(f));
    if (!allTargetFilesLoaded && pm.loadingFiles.size > 0) {
      // Frame partial bounds if already mounted, keep pending until full system packs finish
      focusOnSystemBounds(isolatedSystemId, isolatedSubCategory);
      return;
    }

    if (focusOnSystemBounds(isolatedSystemId, isolatedSubCategory)) {
      pendingSystemFocusRef.current = null;
    }
  }, [renderBump, isolatedId, isolatedSystemId, isolatedSubCategory, catalog, focusOnSystemBounds]);

  // Apply Clipping Plane, Shared Material Pool Opacity, Per-Structure Isolation, Hidden & Selection Highlight
  useEffect(() => {
    const eng = engineRef.current;
    const pm = eng?.packManager;
    if (!eng || !pm) return;

    if (clipPlane === 'none') {
      eng.clipPlaneObj.normal.set(0, -1, 0);
      eng.clipPlaneObj.constant = 10;
      eng.sliceRing.visible = false;
    } else if (clipPlane === 'axial') {
      const yWorld = 1.0 + clipOffset * 0.72;
      eng.clipPlaneObj.normal.set(0, -1, 0);
      eng.clipPlaneObj.constant = yWorld;
      eng.sliceRing.visible = true;
      eng.sliceRing.rotation.set(-Math.PI / 2, 0, 0);
      eng.sliceRing.position.set(0, yWorld, 0);
    } else if (clipPlane === 'sagittal') {
      const xWorld = clipOffset * 0.28;
      eng.clipPlaneObj.normal.set(-1, 0, 0);
      eng.clipPlaneObj.constant = xWorld;
      eng.sliceRing.visible = true;
      eng.sliceRing.rotation.set(0, Math.PI / 2, 0);
      eng.sliceRing.position.set(xWorld, 1.0, 0);
    } else if (clipPlane === 'coronal') {
      const zWorld = clipOffset * 0.16;
      eng.clipPlaneObj.normal.set(0, 0, -1);
      eng.clipPlaneObj.constant = zWorld;
      eng.sliceRing.visible = true;
      eng.sliceRing.rotation.set(0, 0, 0);
      eng.sliceRing.position.set(0, 1.0, zWorld);
    }

    const isolatedObjects = new Set<THREE.Object3D>();
    if (isolatedId !== null) {
      const isoRec = pm.recordsById.get(isolatedId);
      if (isoRec) {
        isoRec.mesh.traverse((desc) => isolatedObjects.add(desc));
        for (const sub of isoRec.extraPrimitives) {
          sub.mesh.traverse((desc) => isolatedObjects.add(desc));
        }
      }
    }

    const allowedSystemObjects = new Set<THREE.Object3D>();
    pm.recordsById.forEach((rec, id) => {
      const { entry } = rec;
      const isHidden = hiddenIds.has(id);

      let vis = false;
      if (isolatedId !== null) {
        vis = id === isolatedId && !isHidden;
      } else if (isolatedSystemId !== null) {
        const matchesSystem = entry.sys === isolatedSystemId;
        const matchesSub =
          isolatedSubCategory === null || (entry.sub || 'General') === isolatedSubCategory;
        vis = matchesSystem && matchesSub && !isHidden;
        if (vis) {
          rec.mesh.traverse((desc) => allowedSystemObjects.add(desc));
          for (const sub of rec.extraPrimitives) {
            sub.mesh.traverse((desc) => allowedSystemObjects.add(desc));
          }
        }
      } else if (organFocus !== 'none') {
        vis = doesEntryMatchOrganFocus(entry, organFocus) && !isHidden;
      } else {
        const layerOn = entry.sys === 'custom' ? true : layerVisibility[entry.layer];
        const visceralOn =
          entry.layer === 'viscera' && entry.sys !== 'custom'
            ? visceralFilters[entry.sys as VisceralSubSystem] ?? true
            : true;
        vis = layerOn && visceralOn && !isHidden;
      }

      const isIsolatedMode = isolatedId !== null || isolatedSystemId !== null;
      const isHighlightedTarget =
        selectedId === id ||
        (quizActive && currentQuizTarget?.id === id && quizFeedback !== null);
      const isSelected = !isIsolatedMode && isHighlightedTarget;
      const isIsolatedTrueColor = isIsolatedMode && id === isolatedId;

      const applyPrimitiveState = (prim: {
        mesh: THREE.Mesh;
        sharedMaterial: THREE.MeshStandardMaterial;
        overrideMaterial: THREE.MeshStandardMaterial | null;
      }) => {
        prim.mesh.visible = vis;
        if (isSelected) {
          if (!prim.overrideMaterial) {
            prim.overrideMaterial = prim.sharedMaterial.clone();
          }
          const ov = prim.overrideMaterial;
          ov.transparent = false;
          ov.opacity = 1.0;
          ov.depthWrite = true;
          ov.emissive.setHex(0x38bdf8);
          ov.emissiveIntensity = 0.55;
          prim.mesh.material = ov;
        } else if (isIsolatedTrueColor) {
          if (!prim.overrideMaterial) {
            prim.overrideMaterial = prim.sharedMaterial.clone();
          }
          const ov = prim.overrideMaterial;
          ov.color.copy(prim.sharedMaterial.color);
          ov.transparent = prim.sharedMaterial.transparent;
          ov.opacity = prim.sharedMaterial.opacity;
          ov.depthWrite = prim.sharedMaterial.depthWrite;
          ov.emissive.setHex(0x000000);
          ov.emissiveIntensity = 0;
          prim.mesh.material = ov;
        } else {
          if (prim.overrideMaterial) {
            prim.mesh.material = prim.sharedMaterial;
            prim.overrideMaterial.dispose();
            prim.overrideMaterial = null;
          } else if (prim.mesh.material !== prim.sharedMaterial) {
            prim.mesh.material = prim.sharedMaterial;
          }
        }
      };

      applyPrimitiveState(rec);
      for (const sub of rec.extraPrimitives) {
        applyPrimitiveState(sub);
      }
    });

    // Traverse entire Three.js scene across all anatomical layer groups when Isolate mode
    // (single-structure OR full 12-system / sub-category) is active so NO other system or
    // layer-toggle effect can unhide meshes outside the isolated target.
    if (isolatedId !== null) {
      const allowIsolatedVisible = !hiddenIds.has(isolatedId);
      eng.scene.traverse((obj) => {
        if (obj.userData?.isStageHelper) return;
        if (obj instanceof THREE.Mesh) {
          const belongsToIsolated =
            isolatedObjects.has(obj) || obj.userData?.structureId === isolatedId;
          const shouldShow = belongsToIsolated && allowIsolatedVisible;
          obj.visible = shouldShow;
          if (shouldShow) {
            let parentObj: THREE.Object3D | null = obj.parent;
            while (parentObj && parentObj !== eng.scene) {
              parentObj.visible = true;
              parentObj = parentObj.parent;
            }
          }
        }
      });
    } else if (isolatedSystemId !== null) {
      eng.scene.traverse((obj) => {
        if (obj.userData?.isStageHelper) return;
        if (obj instanceof THREE.Mesh) {
          const recId = obj.userData?.structureId as string | undefined;
          const rec = recId ? pm.recordsById.get(recId) : undefined;
          const objSys = (rec?.entry.sys ?? obj.userData?.sys) as MBBSSystemKey | undefined;
          const objSub = (rec?.entry.sub ?? obj.userData?.sub ?? 'General') as string;
          const isHidden = recId ? hiddenIds.has(recId) : false;
          const shouldShow =
            allowedSystemObjects.has(obj) ||
            (objSys === isolatedSystemId &&
              (isolatedSubCategory === null || objSub === isolatedSubCategory) &&
              !isHidden);
          obj.visible = shouldShow;
          if (shouldShow) {
            let parentObj: THREE.Object3D | null = obj.parent;
            while (parentObj && parentObj !== eng.scene) {
              parentObj.visible = true;
              parentObj = parentObj.parent;
            }
          }
        }
      });
    }

    // Precompute ascending-size showcase grid coordinates for visible parts (never in slider onChange)
    const visibleRecords: LoadedMeshRecord[] = [];
    pm.recordsById.forEach((rec) => {
      if (rec.mesh.visible) {
        visibleRecords.push(rec);
      } else {
        rec.hasGridTarget = false;
      }
    });

    if (visibleRecords.length > 0) {
      visibleRecords.sort((a, b) => {
        const diagDiff = a.boundingDiagonal - b.boundingDiagonal;
        if (Math.abs(diagDiff) > 1e-5) return diagDiff;
        return a.boundingVolume - b.boundingVolume;
      });

      const cols = Math.max(1, Math.ceil(Math.sqrt(visibleRecords.length)));
      const rows = Math.ceil(visibleRecords.length / cols);
      const colWidths = new Float32Array(cols);
      const rowHeights = new Float32Array(rows);
      let maxHalfDepth = 0.08;

      for (let i = 0; i < visibleRecords.length; i++) {
        const rec = visibleRecords[i];
        const r = Math.floor(i / cols);
        const c = i % cols;
        const pad = Math.max(0.032, rec.boundingRadius * 0.36);
        const cellW = Math.max(rec.restWorldSize.x, rec.boundingRadius * 1.35) + pad * 2;
        const cellH = Math.max(rec.restWorldSize.y, rec.boundingRadius * 1.35) + pad * 2;
        if (cellW > colWidths[c]) colWidths[c] = cellW;
        if (cellH > rowHeights[r]) rowHeights[r] = cellH;
        maxHalfDepth = Math.max(maxHalfDepth, rec.restWorldSize.z * 0.5);
      }

      let totalW = 0;
      for (let c = 0; c < cols; c++) totalW += colWidths[c];
      let totalH = 0;
      for (let r = 0; r < rows; r++) totalH += rowHeights[r];

      const colCenters = new Float32Array(cols);
      let curX = -totalW * 0.5;
      for (let c = 0; c < cols; c++) {
        colCenters[c] = curX + colWidths[c] * 0.5;
        curX += colWidths[c];
      }

      const gridCenterY = 1.0;
      const rowCenters = new Float32Array(rows);
      let curY = gridCenterY + totalH * 0.5;
      for (let r = 0; r < rows; r++) {
        rowCenters[r] = curY - rowHeights[r] * 0.5;
        curY -= rowHeights[r];
      }

      for (let i = 0; i < visibleRecords.length; i++) {
        const rec = visibleRecords[i];
        const r = Math.floor(i / cols);
        const c = i % cols;
        _gridDesiredCenterTmp.set(colCenters[c], rowCenters[r], 0);
        _gridWorldShiftTmp.copy(_gridDesiredCenterTmp).sub(rec.restWorldCenter);

        computeWorldShiftToLocalPos(
          rec.mesh,
          rec.originalPos,
          _gridWorldShiftTmp,
          rec.gridTargetPos
        );
        for (const sub of rec.extraPrimitives) {
          computeWorldShiftToLocalPos(
            sub.mesh,
            sub.originalPos,
            _gridWorldShiftTmp,
            sub.gridTargetPos
          );
        }
        rec.hasGridTarget = true;
      }

      const vFovRad = THREE.MathUtils.degToRad(eng.camera.fov);
      const halfFovTan = Math.max(0.1, Math.tan(vFovRad * 0.5));
      const aspect = Math.max(eng.camera.aspect || 1, 0.4);
      const distV = (totalH * 0.5 + 0.08) / halfFovTan;
      const distH = (totalW * 0.5 + 0.08) / (halfFovTan * aspect);
      const fitDist = THREE.MathUtils.clamp(
        Math.max(distV, distH) * 1.15 + maxHalfDepth,
        0.55,
        28
      );

      eng.gridBounds = {
        center: new THREE.Vector3(0, gridCenterY, 0),
        fitDist,
        count: visibleRecords.length,
      };
    } else {
      eng.gridBounds = null;
    }

    const dedicatedStageActive = isolatedSystemId !== null && isolatedId === null;
    pm.rootGroup.visible = !dedicatedStageActive;

    const stageInfo = eng.physiologyFx.sync({
      isolatedSystemId,
      isolatedId,
      sex,
      cutawayEnabled,
      isLightweight: isMobileDevice || stateRef.current.performanceProfile === 'battery-saver',
    });

    if (stageInfo.active) {
      eng.scene.environment = eng.stageEnvTexture;
      eng.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      eng.renderer.toneMappingExposure = 1.15;
      for (const l of eng.defaultLights) l.visible = false;
      if (!eng.isSoftwareGl) {
        if (!eng.renderer.shadowMap.enabled) {
          eng.renderer.shadowMap.enabled = true;
          eng.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
          eng.renderer.shadowMap.needsUpdate = true;
        } else if (stageInfo.changed) {
          eng.renderer.shadowMap.needsUpdate = true;
        }
      }
    } else {
      eng.scene.environment = null;
      eng.renderer.toneMapping = THREE.NoToneMapping;
      eng.renderer.toneMappingExposure = 1.0;
      eng.renderer.shadowMap.enabled = false;
      for (const l of eng.defaultLights) l.visible = true;
    }
    setStageSupportsCutaway(stageInfo.supportsCutaway);

    if (stageInfo.active) {
      dedicatedCameraRef.current = {
        pos: stageInfo.cameraPos,
        target: stageInfo.cameraTarget,
      };
      if (stageInfo.changed) {
        pendingSystemFocusRef.current = null;
        focusCameraOn(stageInfo.cameraPos, stageInfo.cameraTarget);
      }
    } else {
      dedicatedCameraRef.current = null;
    }

    eng.requestRender();
  }, [
    renderBump,
    layerVisibility,
    visceralFilters,
    organFocus,
    isolatedId,
    isolatedSystemId,
    isolatedSubCategory,
    hiddenIds,
    selectedId,
    clipPlane,
    clipOffset,
    quizActive,
    currentQuizTarget,
    quizFeedback,
    sex,
    cutawayEnabled,
    isMobileDevice,
    focusCameraOn,
  ]);

  // Trigger smooth damped animation & auto-frame camera when entering/exiting 100% Explode grid
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;

    if (explodeAmount >= 0.99 && eng.gridBounds && eng.gridBounds.count > 0) {
      if (!eng.wasGridAutoFramed) {
        _gridPreCamPos.copy(eng.camera.position);
        _gridPreCtrlPos.copy(eng.controls.target);
        eng.hasSavedPreGridCam = true;
        eng.wasGridAutoFramed = true;
      }
      eng.controls.maxDistance = Math.max(40, eng.gridBounds.fitDist * 2.2);
      const c = eng.gridBounds.center;
      focusCameraOn([c.x, c.y, c.z + eng.gridBounds.fitDist], [c.x, c.y, c.z]);
    } else if (explodeAmount < 0.85 && eng.wasGridAutoFramed) {
      eng.controls.maxDistance = 40;
      eng.wasGridAutoFramed = false;
      if (eng.hasSavedPreGridCam) {
        focusCameraOn(
          [_gridPreCamPos.x, _gridPreCamPos.y, _gridPreCamPos.z],
          [_gridPreCtrlPos.x, _gridPreCtrlPos.y, _gridPreCtrlPos.z]
        );
      }
    }

    eng.requestRender();
  }, [explodeAmount, renderBump, isolatedSystemId, isolatedSubCategory, isolatedId, focusCameraOn]);

  // Apply Curriculum Deep-Link Target when navigated from Curriculum / Library / OSCE
  useEffect(() => {
    if (!initialTarget) return;
    const mapped = LEGACY_TARGET_MAP[initialTarget.structureId];
    if (mapped?.preferredSex && mapped.preferredSex !== sex) {
      setSex(mapped.preferredSex);
      return;
    }
    if (!catalogReady || catalog.length === 0) return;

    if (mapped) {
      setOrganFocus(mapped.organFocus);
      setIsolatedSystemId(null);
      setIsolatedSubCategory(null);
      setIsolatedId(null);
      setHiddenIds(new Set());
      const q = mapped.query.toLowerCase();
      const hit =
        catalog.find((c) => c.raw.toLowerCase() === q) ??
        catalog.find((c) => c.name.toLowerCase().includes(q));
      if (hit) setSelectedId(hit.id);

      const preset = ORGAN_EXPLORATION_PRESETS.find((p) => p.id === mapped.organFocus);
      if (preset) focusCameraOn(preset.cameraPos, preset.cameraTarget);
      if (mapped.fallbackNote) showToast(mapped.fallbackNote);
    } else {
      setLayerVisibility(mapLegacyLayersToDissection(initialTarget.layerFocus));
      setIsolatedSystemId(null);
      setIsolatedSubCategory(null);
      setOrganFocus('none');
    }

    if (initialTarget.recommendedPlane) {
      setClipPlane(initialTarget.recommendedPlane);
      setClipOffset(initialTarget.sliceNormalized ?? 0);
    } else {
      setClipPlane('none');
    }
    setActiveDrawer('inspector');
  }, [initialTarget, catalogReady, catalog, sex, focusCameraOn, showToast]);

  // Apply SavedModelView when loaded from Saved Views Manager
  useEffect(() => {
    if (!pendingSavedView) return;
    if (pendingSavedView.sex && pendingSavedView.sex !== sex) {
      setSex(pendingSavedView.sex);
    }
    if (pendingSavedView.dissectionLayers) {
      setLayerVisibility(pendingSavedView.dissectionLayers);
    } else {
      const activeLegacy = (Object.keys(pendingSavedView.visibleLayers) as AnatomicalLayerId[]).filter(
        (k) => pendingSavedView.visibleLayers[k]
      );
      setLayerVisibility(mapLegacyLayersToDissection(activeLegacy));
    }
    if (pendingSavedView.visceralFilters) {
      setVisceralFilters(pendingSavedView.visceralFilters);
    }
    setIsolatedSystemId(null);
    setIsolatedSubCategory(null);
    setOrganFocus(pendingSavedView.organFocus ?? 'none');
    setHiddenIds(new Set(pendingSavedView.hiddenStructureIds));
    setIsolatedId(pendingSavedView.isolatedStructureId);
    setExplodeAmount(pendingSavedView.dissectionAmount);
    setClipPlane(pendingSavedView.clipPlane);
    setClipOffset(pendingSavedView.clipOffset);
    setShowLabels(pendingSavedView.showLabels);
    focusCameraOn(pendingSavedView.cameraPosition, pendingSavedView.cameraTarget);
    onConsumeSavedView?.();
  }, [pendingSavedView, sex, focusCameraOn, onConsumeSavedView]);

  // Unified Structure Select & Auto-Load Missing Pack Handler
  const handleSelectCatalogEntry = useCallback(
    (entry: AnatomicalCatalogEntry, focusCam?: boolean) => {
      pendingIsolateFocusRef.current = null;
      stateRef.current.isolatedId = null;
      setSelectedId(entry.id);
      setIsolatedId(null);

      if (isolatedSystemId !== null) {
        const matchesActiveSys =
          entry.sys === isolatedSystemId &&
          (isolatedSubCategory === null || (entry.sub || 'General') === isolatedSubCategory);
        if (!matchesActiveSys) {
          stateRef.current.isolatedSystemId = null;
          stateRef.current.isolatedSubCategory = null;
          setIsolatedSystemId(null);
          setIsolatedSubCategory(null);
        }
      }

      if (organFocus !== 'none' && !doesEntryMatchOrganFocus(entry, organFocus)) {
        setOrganFocus('none');
      }

      const lightweight = isMobileDevice || performanceProfile === 'battery-saver';
      if (!layerVisibility[entry.layer]) {
        setLayerVisibility((prev) => ({ ...prev, [entry.layer]: true }));
      }

      const layerFiles = getRequiredFilesForLayer(entry.layer, sex, lightweight);
      if (!layerFiles.includes(entry.file)) {
        setExtraRequestedFile(entry.file);
      } else {
        setExtraRequestedFile(null);
      }

      if (entry.layer === 'viscera' && entry.sys !== 'custom') {
        const sub = entry.sys as VisceralSubSystem;
        if (sub in visceralFilters && !visceralFilters[sub]) {
          setVisceralFilters((p) => ({ ...p, [sub]: true }));
        }
      }
      if (hiddenIds.has(entry.id)) {
        setHiddenIds((prev) => {
          const next = new Set(prev);
          next.delete(entry.id);
          return next;
        });
      }

      setActiveDrawer('inspector');

      if (focusCam) {
        focusOnCatalogEntry(entry);
      }
    },
    [
      isolatedSystemId,
      isolatedSubCategory,
      organFocus,
      layerVisibility,
      visceralFilters,
      hiddenIds,
      focusOnCatalogEntry,
      isMobileDevice,
      performanceProfile,
      sex,
    ]
  );

  const handleToggleIsolate = useCallback(
    (id: string) => {
      if (isolatedId === id) {
        pendingIsolateFocusRef.current = null;
        stateRef.current.isolatedId = null;
        setIsolatedId(null);
        if (stateRef.current.isolatedSystemId !== null) {
          pendingSystemFocusRef.current = {
            sysId: stateRef.current.isolatedSystemId,
            subName: stateRef.current.isolatedSubCategory,
          };
          focusOnSystemBounds(
            stateRef.current.isolatedSystemId,
            stateRef.current.isolatedSubCategory
          );
        }
        return;
      }

      const pm = engineRef.current?.packManager;
      const target =
        catalog.find((c) => c.id === id) ??
        pm?.recordsById.get(id)?.entry ??
        (selectedFallbackEntry?.id === id ? selectedFallbackEntry : undefined);

      stateRef.current.isolatedId = id;
      setIsolatedId(id);
      setSelectedId(id);

      setHiddenIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });

      if (target) {
        if (organFocus !== 'none' && !doesEntryMatchOrganFocus(target, organFocus)) {
          setOrganFocus('none');
        }
        const isLoaded = Boolean(pm?.recordsById.has(id));
        if (
          !isLoaded &&
          target.file !== '3d_scene' &&
          !target.file.startsWith('custom_') &&
          pm &&
          !pm.loadedFiles.has(target.file)
        ) {
          pendingIsolateFocusRef.current = id;
          setExtraRequestedFile(target.file);
        } else {
          pendingIsolateFocusRef.current = null;
          focusOnCatalogEntry(target);
        }
      } else {
        pendingIsolateFocusRef.current = id;
      }
    },
    [isolatedId, catalog, selectedFallbackEntry, organFocus, focusOnCatalogEntry, focusOnSystemBounds]
  );

  // Full 12-System & Sub-Category Isolation from the "12 Systems" Drawer
  const handleSelectSystemIsolation = useCallback(
    (sysId: MBBSSystemKey | null) => {
      pendingIsolateFocusRef.current = null;
      stateRef.current.isolatedId = null;
      setIsolatedId(null);
      setOrganFocus('none');
      setExtraRequestedFile(null);

      stateRef.current.isolatedSubCategory = null;
      setIsolatedSubCategory(null);
      stateRef.current.isolatedSystemId = sysId;
      setIsolatedSystemId(sysId);

      if (sysId === null) {
        pendingSystemFocusRef.current = null;
        if (stateRef.current.explodeAmount < 0.99) {
          focusCameraOn([0.35, 1.15, 2.25], [0, 0.94, 0]);
        }
        return;
      }

      setExplodeAmount(0);
      setClipPlane('none');
      pendingSystemFocusRef.current = null;
    },
    [focusCameraOn]
  );

  const handleSelectSubCategoryIsolation = useCallback(
    (sysId: MBBSSystemKey, subName: string | null) => {
      pendingIsolateFocusRef.current = null;
      stateRef.current.isolatedId = null;
      setIsolatedId(null);
      setOrganFocus('none');
      setExtraRequestedFile(null);
      setExplodeAmount(0);
      setClipPlane('none');

      stateRef.current.isolatedSystemId = sysId;
      stateRef.current.isolatedSubCategory = subName;
      setIsolatedSystemId(sysId);
      setIsolatedSubCategory(subName);

      pendingSystemFocusRef.current = null;
    },
    []
  );

  // Actions
  const handleSelectOrganFocus = (nextFocus: OrganExplorationId) => {
    pendingSystemFocusRef.current = null;
    stateRef.current.isolatedSystemId = null;
    stateRef.current.isolatedSubCategory = null;
    setIsolatedSystemId(null);
    setIsolatedSubCategory(null);
    setOrganFocus(nextFocus);
    setIsolatedId(null);
    setHiddenIds(new Set());
    const preset = ORGAN_EXPLORATION_PRESETS.find((p) => p.id === nextFocus);
    if (preset) {
      focusCameraOn(preset.cameraPos, preset.cameraTarget);
      if (preset.defaultSelectedQuery && catalog.length > 0) {
        const q = preset.defaultSelectedQuery.toLowerCase();
        const found =
          catalog.find((c) => c.raw.toLowerCase() === q) ??
          catalog.find((c) => c.name.toLowerCase().includes(q));
        if (found) setSelectedId(found.id);
      }
    }
  };

  const handleApplyHeartSubPreset = (mode: 'full' | 'valves-chambers' | 'coronaries') => {
    pendingSystemFocusRef.current = null;
    stateRef.current.isolatedSystemId = null;
    stateRef.current.isolatedSubCategory = null;
    setIsolatedSystemId(null);
    setIsolatedSubCategory(null);
    setOrganFocus('heart');
    setIsolatedId(null);
    const heartItems = catalog.filter((c) => c.focus === 'heart');
    if (mode === 'full') {
      setHiddenIds(new Set());
      focusCameraOn([0.18, 1.24, 0.34], [0.02, 1.21, 0.04]);
    } else if (mode === 'valves-chambers') {
      const nextHidden = new Set<string>();
      heartItems.forEach((h) => {
        if (/^(right|left)\s+(ventricle|atrium)|aortic arch|ascending aorta/i.test(h.raw)) {
          nextHidden.add(h.id);
        }
      });
      setHiddenIds(nextHidden);
      focusCameraOn([0.14, 1.24, 0.24], [0.02, 1.21, 0.04]);
      const valve = heartItems.find((h) => /leaflet|papillary/i.test(h.raw));
      if (valve) setSelectedId(valve.id);
    } else if (mode === 'coronaries') {
      const nextHidden = new Set<string>();
      heartItems.forEach((h) => {
        if (!/coronary|interventricular artery|circumflex artery|aorta/i.test(h.raw)) {
          nextHidden.add(h.id);
        }
      });
      setHiddenIds(nextHidden);
      focusCameraOn([0.17, 1.24, 0.3], [0.02, 1.21, 0.04]);
      const lad = heartItems.find((h) => /anterior interventricular/i.test(h.raw));
      if (lad) setSelectedId(lad.id);
    }
  };

  // Independent multi-layer toggle (never overrides active system or single-structure isolation)
  const handleToggleLayer = useCallback((id: DissectionLayerId) => {
    setLayerVisibility((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const systemVisibility = useMemo(() => {
    const out = {} as Record<SystemBarGroupId, boolean>;
    for (const grp of SYSTEM_LAYER_GROUPS) {
      out[grp.id] = grp.layerIds.some((lid) => layerVisibility[lid]);
    }
    return out;
  }, [layerVisibility]);

  const isolatedSystemGroup = useMemo<SystemBarGroupId | null>(() => {
    if (isolatedId !== null || isolatedSystemId !== null || organFocus !== 'none') return null;
    const active = SYSTEM_LAYER_GROUPS.filter((g) => systemVisibility[g.id]);
    return active.length === 1 ? active[0].id : null;
  }, [isolatedId, isolatedSystemId, organFocus, systemVisibility]);

  const allSystemsVisible = useMemo(
    () =>
      isolatedId === null &&
      isolatedSystemId === null &&
      organFocus === 'none' &&
      SYSTEM_LAYER_GROUPS.every((g) => systemVisibility[g.id]),
    [isolatedId, isolatedSystemId, organFocus, systemVisibility]
  );

  const systemLegend = useMemo(
    () =>
      isolatedId === null && isolatedSystemId !== null && explodeAmount < 0.14
        ? getSystemPhysiologyLegend(isolatedSystemId, isolatedSubCategory)
        : null,
    [isolatedId, isolatedSystemId, isolatedSubCategory, explodeAmount]
  );

  const handleToggleSystemBar = useCallback((groupId: SystemBarGroupId) => {
    const grp = SYSTEM_LAYER_GROUPS.find((g) => g.id === groupId);
    if (!grp) return;
    pendingIsolateFocusRef.current = null;
    pendingSystemFocusRef.current = null;
    stateRef.current.isolatedId = null;
    stateRef.current.isolatedSystemId = null;
    stateRef.current.isolatedSubCategory = null;
    setIsolatedId(null);
    setIsolatedSystemId(null);
    setIsolatedSubCategory(null);
    setOrganFocus('none');
    setLayerVisibility((prev) => {
      const currentlyOn = grp.layerIds.some((lid) => prev[lid]);
      const nextVal = !currentlyOn;
      const next = { ...prev };
      for (const lid of grp.layerIds) {
        next[lid] = nextVal;
      }
      if (!nextVal && grp.alsoHideOnDisable) {
        for (const lid of grp.alsoHideOnDisable) {
          next[lid] = false;
        }
      }
      return next;
    });
  }, []);

  const handleIsolateSystemBar = useCallback(
    (groupId: SystemBarGroupId) => {
      const grp = SYSTEM_LAYER_GROUPS.find((g) => g.id === groupId);
      if (!grp) return;
      pendingIsolateFocusRef.current = null;
      pendingSystemFocusRef.current = null;
      stateRef.current.isolatedId = null;
      stateRef.current.isolatedSystemId = null;
      stateRef.current.isolatedSubCategory = null;
      setIsolatedId(null);
      setIsolatedSystemId(null);
      setIsolatedSubCategory(null);
      setOrganFocus('none');
      setExtraRequestedFile(null);
      if (isolatedSystemGroup === groupId) {
        setLayerVisibility(buildDefaultDissectionVis());
        return;
      }
      setLayerVisibility(() => {
        const next: Record<DissectionLayerId, boolean> = {
          skin: false,
          'superficial-fascia': false,
          'deep-fascia': false,
          'superficial-muscles': false,
          'deep-muscles': false,
          'muscle-insertions': false,
          arteries: false,
          veins: false,
          nerves: false,
          'bones-joints': false,
          viscera: false,
          lymphoid: false,
        };
        for (const lid of grp.layerIds) {
          next[lid] = true;
        }
        return next;
      });
    },
    [isolatedSystemGroup]
  );

  const restoreMainAtlasRendering = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.physiologyFx.clear();
    eng.scene.environment = null;
    eng.renderer.toneMapping = THREE.NoToneMapping;
    eng.renderer.toneMappingExposure = 1.0;
    eng.renderer.shadowMap.enabled = false;
    for (const l of eng.defaultLights) l.visible = true;
    if (eng.packManager) {
      eng.packManager.rootGroup.visible = true;
      eng.packManager.recordsById.forEach((rec) => {
        if (rec.overrideMaterial) {
          rec.mesh.material = rec.sharedMaterial;
          rec.overrideMaterial.dispose();
          rec.overrideMaterial = null;
        } else if (rec.mesh.material !== rec.sharedMaterial) {
          rec.mesh.material = rec.sharedMaterial;
        }
        for (const sub of rec.extraPrimitives) {
          if (sub.overrideMaterial) {
            sub.mesh.material = sub.sharedMaterial;
            sub.overrideMaterial.dispose();
            sub.overrideMaterial = null;
          } else if (sub.mesh.material !== sub.sharedMaterial) {
            sub.mesh.material = sub.sharedMaterial;
          }
        }
      });
    }
    eng.requestRender();
  }, []);

  const handleShowAllSystems = useCallback(() => {
    pendingIsolateFocusRef.current = null;
    pendingSystemFocusRef.current = null;
    stateRef.current.isolatedId = null;
    stateRef.current.isolatedSystemId = null;
    stateRef.current.isolatedSubCategory = null;
    restoreMainAtlasRendering();
    setLayerVisibility(buildDefaultDissectionVis());
    setVisceralFilters(DEFAULT_VISCERAL_FILTERS);
    setOrganFocus('none');
    setIsolatedSystemId(null);
    setIsolatedSubCategory(null);
    setIsolatedId(null);
    setHiddenIds(new Set());
    setExtraRequestedFile(null);
    if (stateRef.current.explodeAmount < 0.99) {
      focusCameraOn([0.35, 1.15, 2.25], [0, 0.94, 0]);
    }
  }, [focusCameraOn, restoreMainAtlasRendering]);

  const handleResetView = () => {
    pendingIsolateFocusRef.current = null;
    pendingSystemFocusRef.current = null;
    stateRef.current.isolatedId = null;
    stateRef.current.isolatedSystemId = null;
    stateRef.current.isolatedSubCategory = null;
    restoreMainAtlasRendering();
    setLayerVisibility(buildDefaultDissectionVis());
    setVisceralFilters(DEFAULT_VISCERAL_FILTERS);
    setOrganFocus('none');
    setIsolatedSystemId(null);
    setIsolatedSubCategory(null);
    setExtraRequestedFile(null);
    setHiddenIds(new Set());
    setIsolatedId(null);
    setExplodeAmount(0);
    setClipPlane('none');
    setClipOffset(0);
    setDissectOnClick(false);
    const eng = engineRef.current;
    if (eng) {
      eng.wasGridAutoFramed = false;
      eng.hasSavedPreGridCam = false;
      eng.controls.maxDistance = 40;
    }
    focusCameraOn([0.35, 1.15, 2.25], [0, 0.94, 0]);
  };

  const handleRestoreWebGL = () => {
    setWebglError(null);
    handleResetView();
    setViewportResetToken((t) => t + 1);
    setPackReloadToken((t) => t + 1);
  };

  const handlePeelLayer = () => {
    const peelOrder: DissectionLayerId[] = [
      'skin',
      'superficial-fascia',
      'deep-fascia',
      'superficial-muscles',
      'deep-muscles',
      'viscera',
    ];
    for (const id of peelOrder) {
      if (layerVisibility[id]) {
        setLayerVisibility((p) => ({ ...p, [id]: false }));
        return;
      }
    }
    setLayerVisibility(buildDefaultDissectionVis());
  };

  const handleApplyCameraPreset = (preset: CameraViewPreset) => {
    const cfg = CAMERA_VIEW_PRESETS[preset];
    focusCameraOn(cfg.pos, cfg.target);
  };

  // Voice-Controlled "God-Mode" 3D Dissection executor
  const executeVoiceDissectTranscript = useCallback(
    async (transcript: string) => {
      const cleaned = transcript.trim();
      if (!cleaned) return;
      setVoiceParsing(true);
      setVoiceTranscript(cleaned);
      try {
        const sampleNames = catalog.slice(0, 24).map((c) => c.name);
        const result = await parseVoiceDissectCommand(cleaned, sampleNames);
        setVoiceCard(result);

        if (result.action === 'reset') {
          pendingIsolateFocusRef.current = null;
          pendingSystemFocusRef.current = null;
          stateRef.current.isolatedId = null;
          stateRef.current.isolatedSystemId = null;
          stateRef.current.isolatedSubCategory = null;
          restoreMainAtlasRendering();
          setLayerVisibility(buildDefaultDissectionVis());
          setVisceralFilters(DEFAULT_VISCERAL_FILTERS);
          setOrganFocus('none');
          setIsolatedSystemId(null);
          setIsolatedSubCategory(null);
          setExtraRequestedFile(null);
          setHiddenIds(new Set());
          setIsolatedId(null);
          setExplodeAmount(0);
          setClipPlane('none');
          setClipOffset(0);
          setDissectOnClick(false);
          focusCameraOn([0.35, 1.15, 2.25], [0, 0.94, 0]);
          showToast('Voice Dissect: Body reset to full view');
          return;
        }

        if (result.action === 'explode') {
          setExplodeAmount(result.explodeAmount ?? 0.72);
          showToast('Voice Dissect: Exploded view enabled');
          return;
        }

        if (result.action === 'collapse_explode') {
          setExplodeAmount(0);
          showToast('Voice Dissect: Structures assembled');
          return;
        }

        if (result.action === 'peel') {
          const peelOrder: DissectionLayerId[] = [
            'skin',
            'superficial-fascia',
            'deep-fascia',
            'superficial-muscles',
            'deep-muscles',
            'viscera',
          ];
          setLayerVisibility((prev) => {
            const next = { ...prev };
            for (const id of peelOrder) {
              if (next[id]) {
                next[id] = false;
                break;
              }
            }
            return next;
          });
          showToast('Voice Dissect: Outer layer peeled');
          return;
        }

        if (result.action === 'hide_layer' && result.layerId) {
          const lid = result.layerId;
          setLayerVisibility((prev) => ({
            ...prev,
            [lid]: false,
            ...(lid === 'superficial-muscles' ? { 'deep-muscles': false } : {}),
          }));
          showToast(`Voice Dissect: Hid ${result.clinicalTitle}`);
          return;
        }

        if (result.action === 'show_layer' && result.layerId) {
          const lid = result.layerId;
          setLayerVisibility((prev) => ({ ...prev, [lid]: true }));
          showToast(`Voice Dissect: Showing ${result.clinicalTitle}`);
          return;
        }

        if (result.action === 'organ_focus' && result.organFocus && result.organFocus !== 'none') {
          const nextFocus = result.organFocus;
          pendingSystemFocusRef.current = null;
          stateRef.current.isolatedSystemId = null;
          stateRef.current.isolatedSubCategory = null;
          setIsolatedSystemId(null);
          setIsolatedSubCategory(null);
          setExplodeAmount(0);
          setIsolatedId(null);
          setHiddenIds(new Set());
          setOrganFocus(nextFocus);
          const preset = ORGAN_EXPLORATION_PRESETS.find((p) => p.id === nextFocus);
          if (preset) {
            focusCameraOn(preset.cameraPos, preset.cameraTarget);
            if (preset.defaultSelectedQuery && catalog.length > 0) {
              const q = preset.defaultSelectedQuery.toLowerCase();
              const found =
                catalog.find((c) => c.raw.toLowerCase() === q) ??
                catalog.find((c) => c.name.toLowerCase().includes(q));
              if (found) setSelectedId(found.id);
            }
          }
          showToast(`Voice Dissect: Isolated ${preset?.label ?? nextFocus}`);
          return;
        }

        if (result.action === 'isolate_system' && result.systemKey) {
          handleSelectSystemIsolation(result.systemKey);
          focusOnSystemBounds(result.systemKey, null);
          showToast(`Voice Dissect: Isolated ${result.systemKey} system`);
          return;
        }

        // Default: smart multi-mesh / structure search across catalog
        const qLower = (result.query || cleaned).toLowerCase();
        const tokens = qLower.split(/\s+/).filter((w) => w.length >= 3);

        const matches = catalog.filter((entry) => {
          const hay = `${entry.name} ${entry.raw} ${entry.sub} ${entry.reg}`.toLowerCase();
          if (qLower.includes('brachial')) {
            return (
              entry.sys === 'nervous' &&
              /brachial|median|ulnar|radial|axillary|musculocutaneous|cord.*plexus|trunk.*plexus/.test(
                hay
              )
            );
          }
          if (hay.includes(qLower)) return true;
          return tokens.length > 0 && tokens.every((tok) => hay.includes(tok));
        });

        if (matches.length === 1) {
          handleToggleIsolate(matches[0].id);
          setActiveDrawer('inspector');
          showToast(`Voice Dissect: Isolated ${matches[0].name}`);
        } else if (matches.length > 1) {
          const matchSet = new Set(matches.map((m) => m.id));
          setOrganFocus('none');
          setIsolatedId(null);
          setIsolatedSystemId(null);
          setIsolatedSubCategory(null);
          setExplodeAmount(0);
          setHiddenIds(() => {
            const hide = new Set<string>();
            catalog.forEach((c) => {
              if (!matchSet.has(c.id)) hide.add(c.id);
            });
            return hide;
          });
          setSelectedId(matches[0].id);

          // Focus camera on combined bounding box of matched meshes (if loaded)
          const pm = engineRef.current?.packManager;
          const eng = engineRef.current;
          if (pm && eng) {
            const box = new THREE.Box3();
            let count = 0;
            matches.forEach((m) => {
              const rec = pm.recordsById.get(m.id);
              if (rec) {
                rec.mesh.updateMatrixWorld(true);
                box.expandByObject(rec.mesh);
                count += 1;
              }
            });
            if (count > 0 && !box.isEmpty()) {
              box.getCenter(_centerTmp);
              box.getSize(_boxSizeTmp);
              const dist = THREE.MathUtils.clamp(
                Math.max(_boxSizeTmp.length() * 1.35, 0.35),
                0.28,
                2.8
              );
              focusCameraOn(
                [_centerTmp.x + dist * 0.35, _centerTmp.y + dist * 0.14, _centerTmp.z + dist],
                [_centerTmp.x, _centerTmp.y, _centerTmp.z]
              );
            } else {
              focusOnCatalogEntry(matches[0]);
            }
          }
          showToast(`Voice Dissect: Highlighted ${matches.length} matching structures`);
        } else if (result.systemKey) {
          handleSelectSystemIsolation(result.systemKey);
          focusOnSystemBounds(result.systemKey, null);
          showToast(`Voice Dissect: Focused ${result.systemKey} system`);
        } else {
          showToast(`Voice Dissect: No exact mesh match for "${result.query}"`);
        }
      } finally {
        setVoiceParsing(false);
      }
    },
    [
      catalog,
      focusCameraOn,
      focusOnCatalogEntry,
      focusOnSystemBounds,
      handleSelectSystemIsolation,
      handleToggleIsolate,
      restoreMainAtlasRendering,
      showToast,
    ]
  );

  const handleToggleVoiceDissect = useCallback(() => {
    if (voiceListening) {
      try {
        voiceRecRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
      setVoiceListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onstart: (() => void) | null;
        onend: (() => void) | null;
        onerror: (() => void) | null;
        onresult: ((e: { results: ArrayLike<{ isFinal?: boolean; 0: { transcript: string } }> }) => void) | null;
        start: () => void;
        stop: () => void;
        abort: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onstart: (() => void) | null;
        onend: (() => void) | null;
        onerror: (() => void) | null;
        onresult: ((e: { results: ArrayLike<{ isFinal?: boolean; 0: { transcript: string } }> }) => void) | null;
        start: () => void;
        stop: () => void;
        abort: () => void;
      };
    };

    const Ctor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!Ctor) {
      showToast('Voice recognition is not supported in this browser. Try Chrome or Edge.');
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = 'en-IN';
      rec.interimResults = true;
      rec.continuous = false;
      let latestText = '';
      let handledFinal = false;

      rec.onstart = () => {
        setVoiceListening(true);
        setVoiceTranscript('');
      };
      rec.onresult = (event) => {
        const parts: string[] = [];
        let isFinalAny = false;
        for (let i = 0; i < event.results.length; i++) {
          const item = event.results[i];
          if (item?.[0]?.transcript) parts.push(item[0].transcript);
          if (item?.isFinal) isFinalAny = true;
        }
        latestText = parts.join(' ').trim();
        if (latestText) {
          setVoiceTranscript(latestText);
        }
        if (isFinalAny && latestText && !handledFinal) {
          handledFinal = true;
          void executeVoiceDissectTranscript(latestText);
        }
      };
      rec.onerror = () => {
        setVoiceListening(false);
        voiceRecRef.current = null;
      };
      rec.onend = () => {
        setVoiceListening(false);
        voiceRecRef.current = null;
        if (latestText && !handledFinal) {
          handledFinal = true;
          void executeVoiceDissectTranscript(latestText);
        }
      };
      voiceRecRef.current = rec;
      rec.start();
    } catch {
      setVoiceListening(false);
    }
  }, [executeVoiceDissectTranscript, showToast, voiceListening]);

  useEffect(() => {
    return () => {
      try {
        voiceRecRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
      voiceRecRef.current = null;
    };
  }, []);

  useEffect(() => {
    const barEl = topBarRef.current;
    if (!barEl) return;
    const syncTopBarHeight = () => {
      const h = Math.round(barEl.getBoundingClientRect().height);
      if (h > 0) setTopBarHeight(h);
    };
    syncTopBarHeight();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(syncTopBarHeight);
    observer.observe(barEl);
    return () => observer.disconnect();
  }, [loadedPackCount, hiddenIds.size, statusNotice, performanceProfile]);

  const handleResetCameraOnly = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    const nc = eng.navControl;
    nc.holdAzimuth = 0;
    nc.holdPolar = 0;
    nc.holdZoom = 0;
    nc.stepAzimuth = 0;
    nc.stepPolar = 0;
    nc.stepZoom = 0;
    setActiveNavAction(null);

    if (isolatedId === null && isolatedSystemId !== null && dedicatedCameraRef.current) {
      focusCameraOn(dedicatedCameraRef.current.pos, dedicatedCameraRef.current.target);
    } else if (explodeAmount >= 0.99 && eng.gridBounds && eng.gridBounds.count > 0) {
      const c = eng.gridBounds.center;
      eng.controls.maxDistance = Math.max(40, eng.gridBounds.fitDist * 2.2);
      focusCameraOn([c.x, c.y, c.z + eng.gridBounds.fitDist], [c.x, c.y, c.z]);
    } else {
      focusCameraOn([0.35, 1.15, 2.25], [0, 0.94, 0]);
    }
  }, [explodeAmount, focusCameraOn, isolatedId, isolatedSystemId]);

  const queueNavStep = useCallback((action: NavPadAction) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.cameraAnimating = false;
    const nc = eng.navControl;
    if (action === 'left') nc.stepAzimuth = THREE.MathUtils.clamp(nc.stepAzimuth - 0.34, -1.6, 1.6);
    else if (action === 'right') nc.stepAzimuth = THREE.MathUtils.clamp(nc.stepAzimuth + 0.34, -1.6, 1.6);
    else if (action === 'up') nc.stepPolar = THREE.MathUtils.clamp(nc.stepPolar - 0.24, -1.1, 1.1);
    else if (action === 'down') nc.stepPolar = THREE.MathUtils.clamp(nc.stepPolar + 0.24, -1.1, 1.1);
    else if (action === 'zoomIn') nc.stepZoom = THREE.MathUtils.clamp(nc.stepZoom - 0.24, -1.2, 1.2);
    else if (action === 'zoomOut') nc.stepZoom = THREE.MathUtils.clamp(nc.stepZoom + 0.24, -1.2, 1.2);
    eng.requestRender();
  }, []);

  const handleNavPointerDown = useCallback(
    (action: NavPadAction, e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }

      const eng = engineRef.current;
      if (!eng) return;
      eng.cameraAnimating = false;
      const nc = eng.navControl;
      nc.holdAzimuth = action === 'left' ? -1.45 : action === 'right' ? 1.45 : 0;
      nc.holdPolar = action === 'up' ? -1.1 : action === 'down' ? 1.1 : 0;
      nc.holdZoom = action === 'zoomIn' ? -1.2 : action === 'zoomOut' ? 1.2 : 0;

      navHoldRef.current = {
        action,
        pointerId: e.pointerId,
        downAt: performance.now(),
      };
      setActiveNavAction(action);
      eng.requestRender();
    },
    []
  );

  const stopNavHold = useCallback(
    (commitTapStep: boolean, e?: React.PointerEvent<HTMLButtonElement>) => {
      const hold = navHoldRef.current;
      if (!hold.action) return;
      if (e && hold.pointerId !== null && e.pointerId !== hold.pointerId) return;

      if (e) {
        e.stopPropagation();
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore if pointer capture already released
        }
      }

      const elapsed = performance.now() - hold.downAt;
      const action = hold.action;
      navHoldRef.current = { action: null, pointerId: null, downAt: 0 };
      setActiveNavAction(null);

      const eng = engineRef.current;
      if (eng) {
        eng.navControl.holdAzimuth = 0;
        eng.navControl.holdPolar = 0;
        eng.navControl.holdZoom = 0;
        if (commitTapStep && elapsed < 170) {
          queueNavStep(action);
        } else {
          eng.requestRender();
        }
      }
    },
    [queueNavStep]
  );

  const handleRetryLoading = () => {
    setLoadError(null);
    if (!catalogReady) {
      setCatalogFetchToken((t) => t + 1);
    } else {
      setPackReloadToken((t) => t + 1);
    }
  };

  const start3DQuiz = () => {
    const visibleItems = catalog.filter(
      (c) =>
        layerVisibility[c.layer] &&
        !hiddenIds.has(c.id) &&
        doesEntryMatchOrganFocus(c, organFocus) &&
        engineRef.current?.packManager?.recordsById.has(c.id)
    );
    const pool = [...visibleItems].sort(() => Math.random() - 0.5).slice(0, 6);
    if (pool.length === 0) {
      showToast('Wait for anatomical structures to finish loading before starting 3D Quiz.');
      return;
    }
    setQuizPool(pool);
    setQuizIndex(0);
    setQuizScore(0);
    setQuizFeedback(null);
    setQuizActive(true);
    setIsolatedId(null);
    setShowLabels(false);
    setActiveDrawer('none');
  };

  const handleImportCustomGlb = async (file: File) => {
    const pm = engineRef.current?.packManager;
    if (!pm) return;
    const added = await pm.importCustomGlb(file);
    if (added.length > 0) {
      setCatalog((prev) => [...added, ...prev]);
      setCustomMeshCount((c) => c + added.length);
      setSelectedId(added[0].id);
      setRenderBump((b) => b + 1);
      engineRef.current?.requestRender();
      focusOnCatalogEntry(added[0]);
    }
  };

  const handleSaveCurrentView = (e: React.FormEvent) => {
    e.preventDefault();
    const eng = engineRef.current;
    const camPos: [number, number, number] = eng
      ? [eng.camera.position.x, eng.camera.position.y, eng.camera.position.z]
      : [0.35, 1.15, 2.25];
    const ctrlTgt: [number, number, number] = eng
      ? [eng.controls.target.x, eng.controls.target.y, eng.controls.target.z]
      : [0, 0.94, 0];

    const newView: SavedModelView = {
      id: `view-${Date.now()}`,
      name: viewName.trim() || `${selectedEntry?.name ?? 'Custom 3D'} (${sex})`,
      notes: viewNotes.trim() || 'Saved 3D anatomical configuration',
      createdAt: new Date().toISOString(),
      sex,
      visibleLayers: {
        surface: layerVisibility.skin,
        skeletal: layerVisibility['bones-joints'],
        nervous: layerVisibility.nerves,
        respiratory: layerVisibility.viscera && visceralFilters.respiratory,
        cardiovascular: layerVisibility.arteries || layerVisibility.veins,
        digestive: layerVisibility.viscera && visceralFilters.digestive,
        urogenital:
          layerVisibility.viscera && (visceralFilters.urinary || visceralFilters.reproductive),
      },
      layerOpacity: {
        surface: 1,
        skeletal: 1,
        nervous: 1,
        respiratory: 1,
        cardiovascular: 1,
        digestive: 1,
        urogenital: 1,
      },
      hiddenStructureIds: Array.from(hiddenIds),
      isolatedStructureId: isolatedId,
      dissectionAmount: explodeAmount,
      clipPlane,
      clipOffset,
      showLabels,
      cameraPosition: camPos,
      cameraTarget: ctrlTgt,
      dissectionLayers: { ...layerVisibility },
      organFocus,
      visceralFilters: { ...visceralFilters },
    };

    onSaveView(newView);
    setViewName('');
    setViewNotes('');
    showToast('Custom 3D view saved.');
    setActiveDrawer('inspector');
  };

  const showCenteredLoading =
    !loadError &&
    !webglError &&
    (!catalogReady || (loadingProgress !== null && loadedPackCount === 0));

  return (
    <div className="relative w-full h-[calc(100vh-4rem)] h-[calc(100dvh-4rem)] min-h-[480px] sm:min-h-[620px] bg-black overflow-hidden select-none">
      {/* Pure #000000 WebGL Canvas Mount */}
      <div ref={mountRef} className="w-full h-full touch-none cursor-grab active:cursor-grabbing bg-black" />

      {/* Centered Loading Progress Overlay (Never Blank Black Screen) */}
      {showCenteredLoading && (
        <div className="pointer-events-none absolute inset-0 z-25 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm bg-zinc-950 border border-zinc-800 rounded-xl p-5 text-zinc-100 space-y-3 shadow-2xl">
            <div className="flex items-center gap-2.5">
              <Loader2 className="w-4 h-4 text-sky-400 animate-spin shrink-0" />
              <p className="text-xs font-semibold text-white">
                {!catalogReady
                  ? `Loading ${sex === 'female' ? 'Adult Female' : 'Adult Male'} Anatomical Catalog...`
                  : `Streaming ${sex === 'female' ? 'Adult Female' : 'Adult Male'} 3D Meshes`}
              </p>
            </div>
            {loadingProgress && (
              <>
                <div className="w-full h-1.5 bg-zinc-900 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-sky-500 transition-all duration-200"
                    style={{
                      width: `${Math.max(
                        8,
                        Math.round((loadingProgress.loaded / Math.max(loadingProgress.total, 1)) * 100)
                      )}%`,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                  <span className="truncate">
                    {loadingProgress.systemLabel ??
                      loadingProgress.currentFile.replace(/^(female|male)\/|^\d+_|\.glb$/g, '')}
                  </span>
                  <span className="tabular-nums shrink-0">
                    {loadingProgress.loaded}/{loadingProgress.total}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Explicit Load Failure Banner with Retry Button */}
      {loadError && !webglError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/90 p-6">
          <div className="max-w-md bg-zinc-950 border border-rose-800/70 rounded-xl p-6 text-zinc-100 space-y-4">
            <div className="flex items-center gap-2.5 text-rose-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="text-sm font-semibold text-white">3D Asset Load Failed</h3>
            </div>
            <p className="text-xs text-zinc-300 leading-relaxed">{loadError}</p>
            <button
              onClick={handleRetryLoading}
              className="px-4 py-2 bg-sky-500 hover:bg-sky-400 text-zinc-950 text-xs font-semibold rounded-lg inline-flex items-center gap-2"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry Loading
            </button>
          </div>
        </div>
      )}

      {/* Projected Interactive Callout Labels */}
      {showLabels && !quizActive && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
          {labelEntries.map((entry) => {
            const isSel = selectedId === entry.id;
            return (
              <button
                key={entry.id}
                ref={(el) => {
                  if (el) labelNodesRef.current.set(entry.id, el);
                  else labelNodesRef.current.delete(entry.id);
                }}
                onClick={() => handleSelectCatalogEntry(entry, true)}
                style={{ opacity: 0 }}
                className={`absolute top-0 left-0 px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap border ${
                  isSel
                    ? 'bg-sky-500 text-zinc-950 border-sky-300 font-semibold z-20'
                    : 'bg-zinc-950/90 text-zinc-100 border-zinc-700 hover:border-sky-400'
                }`}
              >
                {entry.name}
              </button>
            );
          })}
        </div>
      )}

      {/* WebGL Context Lost / Error Banner */}
      {webglError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/95 p-6">
          <div className="max-w-md bg-zinc-950 border border-zinc-800 rounded-xl p-6 text-zinc-100 space-y-4">
            <h3 className="text-lg font-semibold">3D Atlas Graphics Interrupted</h3>
            <p className="text-sm text-zinc-400">{webglError}</p>
            <button
              onClick={handleRestoreWebGL}
              className="px-4 py-2 bg-sky-500 hover:bg-sky-400 text-zinc-950 text-sm font-semibold rounded-lg"
            >
              Reset 3D Viewport
            </button>
          </div>
        </div>
      )}

      {/* Top-Left Studio Bar: Male / Female Selector, Resolution, Quality Mode & Assets */}
      <div
        ref={topBarRef}
        className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-2 max-w-[calc(100%-24px)]"
      >
        {/* Adult Male / Adult Female Segmented Toggle */}
        <div
          className="bg-zinc-950 border border-zinc-700 rounded-lg p-0.5 flex items-center gap-0.5"
          role="group"
          aria-label="Anatomical sex model selector"
        >
          {(['male', 'female'] as AnatomicalSex[]).map((s) => (
            <button
              key={s}
              onClick={() => handleSexSwitch(s)}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                sex === s
                  ? s === 'female'
                    ? 'bg-rose-500 text-white'
                    : 'bg-sky-500 text-zinc-950'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {s === 'male' ? 'Male' : 'Female'}
            </button>
          ))}
        </div>

        <div className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 text-zinc-100 flex items-center gap-2.5">
          <span className="text-xs font-semibold tracking-tight whitespace-nowrap">
            {sex === 'female' ? 'Female 3D Atlas' : 'Male 3D Atlas'}
          </span>
          {liveResolution && (
            <>
              <span className="text-zinc-700" aria-hidden="true">·</span>
              <span className="text-[11px] font-mono text-sky-400 whitespace-nowrap tabular-nums">
                {liveResolution}
              </span>
            </>
          )}
          {loadingProgress && loadedPackCount > 0 && (
            <>
              <span className="text-zinc-700" aria-hidden="true">·</span>
              <span className="text-[11px] font-mono text-amber-300 whitespace-nowrap flex items-center gap-1">
                <Loader2 className="w-3 h-3 animate-spin" />
                {loadingProgress.systemLabel ? `${loadingProgress.systemLabel} ` : ''}
                {loadingProgress.loaded}/{loadingProgress.total}
              </span>
            </>
          )}
          {hiddenIds.size > 0 && (
            <>
              <span className="text-zinc-700" aria-hidden="true">·</span>
              <button
                onClick={() => setHiddenIds(new Set())}
                className="text-[11px] font-mono text-amber-400 hover:underline whitespace-nowrap"
              >
                Show {hiddenIds.size} hidden
              </button>
            </>
          )}
        </div>

        {/* Quality / Mobile Performance Selector + AO */}
        <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-0.5 flex items-center gap-0.5">
          {(isMobileDevice
            ? (['auto', 'battery-saver'] as MobilePerformanceProfile[])
            : (['auto', 'high', 'battery-saver'] as MobilePerformanceProfile[])
          ).map((mode) => (
            <button
              key={mode}
              onClick={() => onChangePerformanceProfile(mode)}
              className={`px-2 py-1 text-[11px] font-mono rounded transition-colors whitespace-nowrap ${
                performanceProfile === mode
                  ? 'bg-sky-500 text-zinc-950 font-semibold'
                  : 'text-zinc-400 hover:text-white'
              }`}
              title="Adaptive rendering resolution & memory profile"
            >
              {mode === 'auto'
                ? 'Auto'
                : mode === 'high'
                  ? '4K UHD'
                  : 'Battery'}
            </button>
          ))}
          {performanceProfile === 'high' && !isMobileDevice && (
            <button
              onClick={() => setAoEnabled((v) => !v)}
              className={`px-2 py-1 text-[11px] font-mono rounded transition-colors whitespace-nowrap ${
                aoEnabled ? 'text-emerald-400 bg-zinc-900' : 'text-zinc-500'
              }`}
              title="Toggle Hardware Ground-Truth Ambient Occlusion (GTAO)"
            >
              AO {aoEnabled ? 'ON' : 'OFF'}
            </button>
          )}
        </div>

        <button
          onClick={() => setAssetModalOpen(true)}
          className="bg-zinc-950 border border-zinc-800 hover:border-zinc-600 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-zinc-300 flex items-center gap-1.5 whitespace-nowrap"
          title="Dataset coverage, open licensing & custom .glb import"
        >
          <Database className="w-3.5 h-3.5 text-sky-400" />
          Assets / +GLB
        </button>

        {/* Voice-Controlled God-Mode 3D Dissection Toggle */}
        <button
          type="button"
          onClick={handleToggleVoiceDissect}
          disabled={!voiceSupported || voiceParsing}
          title={
            voiceSupported
              ? 'Speak a dissection command (e.g. "Isolate the heart", "Show brachial plexus", "Explode view", "Reset body")'
              : 'Speech recognition unavailable in this browser'
          }
          className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap border transition-colors ${
            voiceListening
              ? 'bg-rose-600 border-rose-400 text-white shadow-[0_0_16px_rgba(225,29,72,0.55)]'
              : voiceParsing
                ? 'bg-sky-900 border-sky-500 text-sky-100'
                : voiceSupported
                  ? 'bg-zinc-950 border-sky-700/70 hover:border-sky-400 text-sky-200'
                  : 'bg-zinc-950 border-zinc-800 text-zinc-600 cursor-not-allowed'
          }`}
        >
          {voiceParsing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : voiceListening ? (
            <MicOff className="w-3.5 h-3.5" />
          ) : (
            <Mic className="w-3.5 h-3.5" />
          )}
          {voiceListening ? 'Listening…' : voiceParsing ? 'Dissecting…' : 'Voice Dissect'}
        </button>

        {(voiceListening || (voiceParsing && voiceTranscript)) && (
          <div className="bg-zinc-950/95 border border-sky-500/60 text-sky-100 px-3 py-1.5 rounded-lg text-xs max-w-xs truncate font-mono">
            {voiceTranscript || 'Say "Isolate the heart" or "Show brachial plexus"'}
          </div>
        )}

        {statusNotice && (
          <div className="bg-zinc-900 border border-sky-700/60 text-sky-200 px-3 py-1.5 rounded-lg text-xs max-w-md">
            {statusNotice}
          </div>
        )}
      </div>

      {/* Floating Voice Dissection Clinical Correlation Card */}
      {voiceCard && !quizActive && (
        <div
          style={{ top: `${Math.max(58, topBarHeight + (systemLegend ? 156 : 14))}px` }}
          className="pointer-events-auto absolute left-3 z-20 w-[min(360px,calc(100vw-24px))] rounded-xl bg-zinc-950/95 border border-sky-500/45 p-3.5 shadow-2xl space-y-2 text-zinc-100"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-mono text-sky-400 truncate">
                Voice Command · “{voiceCard.rawTranscript}”
              </div>
              <h3 className="text-sm font-bold text-white leading-tight mt-0.5">
                {voiceCard.clinicalTitle}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setVoiceCard(null)}
              aria-label="Close clinical correlation card"
              className="p-1 text-zinc-400 hover:text-white rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-xs text-zinc-200 leading-relaxed">
            {voiceCard.clinicalCorrelation}
          </p>
          <div className="text-[11px] text-amber-300 border-t border-zinc-800 pt-2 leading-snug">
            <span className="font-semibold text-amber-400">Exam Pearl: </span>
            {voiceCard.examPearl}
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[10px] font-mono text-zinc-500">
              {voiceCard.usedGemini ? 'AI-parsed correlation' : 'Instant local atlas match'}
            </span>
            <button
              type="button"
              onClick={() => {
                setVoiceCard(null);
                handleResetView();
              }}
              className="px-2.5 py-1 text-[11px] font-semibold rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-100"
            >
              Reset Body
            </button>
          </div>
        </div>
      )}

      {/* Dedicated 4K System Physiology HUD + Interactive Cutaway Toggle */}
      {systemLegend && !quizActive && (
        <div
          style={{ top: `${Math.max(58, topBarHeight + 14)}px` }}
          className="pointer-events-auto absolute left-3 z-20 max-w-[min(350px,calc(100vw-88px))] rounded-xl bg-zinc-950/90 border border-white/15 px-3.5 py-2.5 shadow-2xl space-y-2"
        >
          <div className="space-y-0.5">
            <div className="text-[11px] font-semibold text-white leading-tight">
              {systemLegend.title}
            </div>
            <div className="text-[10px] text-zinc-300 leading-tight">
              {systemLegend.subtitle}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {systemLegend.items.map((item) => (
              <span
                key={item.label}
                className="inline-flex items-center gap-1.5 text-[10px] font-medium text-zinc-200"
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: item.color }}
                  aria-hidden="true"
                />
                {item.label}
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/10">
            {stageSupportsCutaway && (
              <button
                type="button"
                onClick={() => setCutawayEnabled((v) => !v)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                  cutawayEnabled
                    ? 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:text-white'
                }`}
              >
                {cutawayEnabled ? 'Cutaway View: ON' : 'Cutaway View: OFF'}
              </button>
            )}
            <button
              type="button"
              onClick={handleShowAllSystems}
              className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-zinc-900 border border-zinc-700 text-zinc-200 hover:bg-zinc-800 hover:text-white transition-colors"
            >
              Show Full Body
            </button>
          </div>
        </div>
      )}

      {/* Top-Left 3D Structure Identification Quiz HUD */}
      {quizActive && currentQuizTarget && (
        <div className="absolute top-16 left-3 z-20 w-[min(400px,calc(100vw-24px))] bg-zinc-950 border border-sky-500/60 rounded-xl p-4 text-zinc-100 space-y-3 shadow-2xl">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-mono text-sky-400">
              3D Identification Quiz · {quizIndex + 1}/{quizPool.length} · Score {quizScore}
            </span>
            <button
              onClick={() => {
                setQuizActive(false);
                setShowLabels(true);
              }}
              className="p-1 text-zinc-400 hover:text-white rounded"
              aria-label="Close 3D quiz"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-sm font-medium text-white">
            Locate and tap: <strong className="text-sky-300">{currentQuizTarget.name}</strong>
          </p>
          <p className="text-xs text-zinc-400">
            Region: {currentQuizTarget.reg} · System: {currentQuizTarget.sys}
          </p>
          {quizFeedback && (
            <div
              className={`p-2.5 rounded-lg text-xs border ${
                quizFeedback.correct
                  ? 'bg-emerald-950/90 border-emerald-700 text-emerald-200'
                  : 'bg-rose-950/90 border-rose-700 text-rose-200'
              }`}
            >
              {quizFeedback.message}
            </div>
          )}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              onClick={() => focusOnCatalogEntry(currentQuizTarget)}
              className="px-3 py-1.5 text-xs bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 rounded-lg"
            >
              Hint: Focus Region
            </button>
            {quizFeedback && (
              <button
                onClick={() => {
                  if (quizIndex + 1 < quizPool.length) {
                    setQuizIndex((i) => i + 1);
                    setQuizFeedback(null);
                  } else {
                    setQuizActive(false);
                    setShowLabels(true);
                  }
                }}
                className="px-3.5 py-1.5 text-xs font-semibold bg-sky-500 text-zinc-950 rounded-lg"
              >
                {quizIndex + 1 < quizPool.length ? 'Next Structure' : 'Finish Quiz'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Modular Right Structure, 12 Systems, Layers & Deep Organ Drawer */}
      <AtlasStructureDrawer
        activeDrawer={activeDrawer}
        onClose={() => setActiveDrawer('none')}
        onChangeDrawer={setActiveDrawer}
        sex={sex}
        catalog={catalog}
        loadedFiles={loadedFilesSnapshot}
        selectedEntry={selectedEntry}
        richInfo={richInfo}
        aiEnrichedInfo={
          richInfo?.normalizedKey ? enrichedMap[richInfo.normalizedKey] ?? null : null
        }
        aiEnriching={Boolean(richInfo?.normalizedKey && enrichingKey === richInfo.normalizedKey)}
        onSelectEntry={handleSelectCatalogEntry}
        isolatedStructureId={isolatedId}
        onToggleIsolate={handleToggleIsolate}
        isolatedSystemId={isolatedSystemId}
        isolatedSubCategory={isolatedSubCategory}
        onSelectSystemIsolation={handleSelectSystemIsolation}
        onSelectSubCategoryIsolation={handleSelectSubCategoryIsolation}
        onFocusStructure={(entry) => focusOnCatalogEntry(entry)}
        hiddenIds={hiddenIds}
        onToggleHideStructure={(id) =>
          setHiddenIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
          })
        }
        onRestoreAllHidden={() => setHiddenIds(new Set())}
        showLabels={showLabels}
        onToggleLabels={() => setShowLabels((v) => !v)}
        layerVisibility={layerVisibility}
        onToggleLayer={handleToggleLayer}
        visceralFilters={visceralFilters}
        onToggleVisceralFilter={(sub) => setVisceralFilters((p) => ({ ...p, [sub]: !p[sub] }))}
        organFocus={organFocus}
        onSelectOrganFocus={handleSelectOrganFocus}
        onApplyHeartSubPreset={handleApplyHeartSubPreset}
        clipPlane={clipPlane}
        clipOffset={clipOffset}
        onOpenTopic={onOpenTopic}
        onOpenImage={onOpenImage}
        viewName={viewName}
        viewNotes={viewNotes}
        onChangeViewName={setViewName}
        onChangeViewNotes={setViewNotes}
        onSubmitSaveView={handleSaveCurrentView}
      />

      {/* Compact Top-Right 3D Navigation Control Pad */}
      <div
        role="group"
        aria-label="3D camera navigation controls"
        onContextMenu={(e) => e.preventDefault()}
        style={{ top: `${Math.max(58, topBarHeight + 16)}px` }}
        className={`absolute z-20 rounded-2xl bg-zinc-950/75 border border-white/15 p-1.5 shadow-2xl select-none transition-[right] duration-200 ${
          activeDrawer !== 'none'
            ? 'right-3 sm:right-[calc(min(410px,calc(100vw-24px))+1.25rem)]'
            : 'right-3 sm:right-5'
        }`}
      >
        <div className="grid grid-cols-3 gap-1">
          <span aria-hidden="true" />
          <button
            type="button"
            aria-label="Rotate up / tilt forward"
            title="Rotate Up / Tilt Forward"
            onPointerDown={(e) => handleNavPointerDown('up', e)}
            onPointerUp={(e) => stopNavHold(true, e)}
            onPointerCancel={(e) => stopNavHold(false, e)}
            onLostPointerCapture={(e) => stopNavHold(false, e)}
            onClick={(e) => {
              if (e.detail === 0) queueNavStep('up');
            }}
            className={`w-8 h-8 rounded-lg flex items-center justify-center touch-none transition-colors border ${
              activeNavAction === 'up'
                ? 'bg-teal-500/30 border-teal-400/70 text-teal-200'
                : 'bg-zinc-900/80 border-white/10 text-zinc-200 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            <ChevronUp className="w-4 h-4" />
          </button>
          <span aria-hidden="true" />

          <button
            type="button"
            aria-label="Rotate left"
            title="Rotate Left"
            onPointerDown={(e) => handleNavPointerDown('left', e)}
            onPointerUp={(e) => stopNavHold(true, e)}
            onPointerCancel={(e) => stopNavHold(false, e)}
            onLostPointerCapture={(e) => stopNavHold(false, e)}
            onClick={(e) => {
              if (e.detail === 0) queueNavStep('left');
            }}
            className={`w-8 h-8 rounded-lg flex items-center justify-center touch-none transition-colors border ${
              activeNavAction === 'left'
                ? 'bg-teal-500/30 border-teal-400/70 text-teal-200'
                : 'bg-zinc-900/80 border-white/10 text-zinc-200 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            aria-label="Reset camera view"
            title="Reset Camera View"
            onClick={(e) => {
              e.stopPropagation();
              handleResetCameraOnly();
            }}
            className="w-8 h-8 rounded-lg flex items-center justify-center bg-zinc-900/80 border border-white/10 text-sky-300 hover:bg-zinc-800 hover:text-white active:bg-sky-500/30 active:border-sky-400/70 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            aria-label="Rotate right"
            title="Rotate Right"
            onPointerDown={(e) => handleNavPointerDown('right', e)}
            onPointerUp={(e) => stopNavHold(true, e)}
            onPointerCancel={(e) => stopNavHold(false, e)}
            onLostPointerCapture={(e) => stopNavHold(false, e)}
            onClick={(e) => {
              if (e.detail === 0) queueNavStep('right');
            }}
            className={`w-8 h-8 rounded-lg flex items-center justify-center touch-none transition-colors border ${
              activeNavAction === 'right'
                ? 'bg-teal-500/30 border-teal-400/70 text-teal-200'
                : 'bg-zinc-900/80 border-white/10 text-zinc-200 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <span aria-hidden="true" />
          <button
            type="button"
            aria-label="Rotate down / tilt backward"
            title="Rotate Down / Tilt Backward"
            onPointerDown={(e) => handleNavPointerDown('down', e)}
            onPointerUp={(e) => stopNavHold(true, e)}
            onPointerCancel={(e) => stopNavHold(false, e)}
            onLostPointerCapture={(e) => stopNavHold(false, e)}
            onClick={(e) => {
              if (e.detail === 0) queueNavStep('down');
            }}
            className={`w-8 h-8 rounded-lg flex items-center justify-center touch-none transition-colors border ${
              activeNavAction === 'down'
                ? 'bg-teal-500/30 border-teal-400/70 text-teal-200'
                : 'bg-zinc-900/80 border-white/10 text-zinc-200 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            <ChevronDown className="w-4 h-4" />
          </button>
          <span aria-hidden="true" />
        </div>

        <div className="mt-1.5 pt-1.5 border-t border-white/10 grid grid-cols-2 gap-1">
          <button
            type="button"
            aria-label="Zoom out"
            title="Zoom Out (-)"
            onPointerDown={(e) => handleNavPointerDown('zoomOut', e)}
            onPointerUp={(e) => stopNavHold(true, e)}
            onPointerCancel={(e) => stopNavHold(false, e)}
            onLostPointerCapture={(e) => stopNavHold(false, e)}
            onClick={(e) => {
              if (e.detail === 0) queueNavStep('zoomOut');
            }}
            className={`h-7 rounded-lg flex items-center justify-center touch-none transition-colors border ${
              activeNavAction === 'zoomOut'
                ? 'bg-teal-500/30 border-teal-400/70 text-teal-200'
                : 'bg-zinc-900/80 border-white/10 text-zinc-200 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            <Minus className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            aria-label="Zoom in"
            title="Zoom In (+)"
            onPointerDown={(e) => handleNavPointerDown('zoomIn', e)}
            onPointerUp={(e) => stopNavHold(true, e)}
            onPointerCancel={(e) => stopNavHold(false, e)}
            onLostPointerCapture={(e) => stopNavHold(false, e)}
            onClick={(e) => {
              if (e.detail === 0) queueNavStep('zoomIn');
            }}
            className={`h-7 rounded-lg flex items-center justify-center touch-none transition-colors border ${
              activeNavAction === 'zoomIn'
                ? 'bg-teal-500/30 border-teal-400/70 text-teal-200'
                : 'bg-zinc-900/80 border-white/10 text-zinc-200 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Persistent System Layer Bar + Collapsible Bottom Control Dock */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 w-[min(1080px,96vw)] flex flex-col gap-1.5">
        {/* Persistent System Layer Bar: Independent Show/Hide, Isolate, & Show All */}
        <div
          className="bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-1.5 flex items-center gap-1.5 overflow-x-auto shadow-2xl"
          role="toolbar"
          aria-label="Anatomical system layer controls"
        >
          <button
            onClick={handleShowAllSystems}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 ${
              allSystemsVisible && hiddenIds.size === 0
                ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                : 'bg-sky-500 border-sky-400 text-zinc-950 hover:bg-sky-400'
            }`}
            title="Show all 7 anatomical systems simultaneously"
          >
            Show All
          </button>

          {SYSTEM_LAYER_GROUPS.map((grp) => {
            const isVis = systemVisibility[grp.id];
            const isIso = isolatedSystemGroup === grp.id;
            return (
              <div
                key={grp.id}
                className={`flex items-center rounded-lg border shrink-0 overflow-hidden ${
                  isIso
                    ? 'border-sky-400 bg-sky-500/15'
                    : isVis
                      ? 'border-zinc-700 bg-zinc-900'
                      : 'border-zinc-800 bg-zinc-950 opacity-75'
                }`}
              >
                <button
                  onClick={() => handleToggleSystemBar(grp.id)}
                  className={`px-2 py-1 text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                    isVis ? 'text-zinc-100 hover:bg-zinc-800' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                  title={`${isVis ? 'Hide' : 'Show'} ${grp.label}`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: grp.color }}
                    aria-hidden="true"
                  />
                  <span>{grp.label}</span>
                  {isVis ? (
                    <Eye className="w-3 h-3 text-sky-400 shrink-0" />
                  ) : (
                    <EyeOff className="w-3 h-3 text-zinc-500 shrink-0" />
                  )}
                </button>
                <button
                  onClick={() => handleIsolateSystemBar(grp.id)}
                  className={`px-1.5 py-1 text-[10px] font-mono border-l whitespace-nowrap transition-colors ${
                    isIso
                      ? 'bg-sky-500 text-zinc-950 border-sky-400 font-bold'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-800 border-zinc-800'
                  }`}
                  title={isIso ? `Restore all systems` : `Isolate ${grp.label}`}
                >
                  Iso
                </button>
              </div>
            );
          })}
        </div>

        {/* Collapsible Camera, Explode & Tools Dock */}
        <div>
          <div className="flex justify-center">
            <button
              onClick={() => setDockCollapsed((c) => !c)}
              className="px-3.5 py-1 bg-zinc-950 border border-b-0 border-zinc-800 rounded-t-lg text-[11px] font-medium text-zinc-300 hover:text-white flex items-center gap-1.5"
            >
              {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              {dockCollapsed ? 'Show Atlas Controls' : 'Hide Controls'}
            </button>
          </div>

          {!dockCollapsed && (
            <div className="bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-zinc-100 space-y-2 shadow-2xl">
          {/* Primary Row: Camera Presets + Zoom In/Out, Explode & Section Plane */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <div className="flex items-center bg-zinc-900 border border-zinc-800 rounded-lg p-0.5">
                {(['front', 'back', 'left', 'right', 'superior'] as CameraViewPreset[]).map((p) => (
                  <button
                    key={p}
                    onClick={() => handleApplyCameraPreset(p)}
                    className="px-2 py-1 text-[11px] font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 rounded capitalize whitespace-nowrap"
                  >
                    {p === 'superior' ? 'Top' : p}
                  </button>
                ))}
              </div>
              <div className="flex items-center bg-zinc-900 border border-zinc-800 rounded-lg p-0.5">
                <button
                  onClick={() => handleZoomStep(0.78)}
                  className="p-1 text-zinc-300 hover:text-white hover:bg-zinc-800 rounded"
                  aria-label="Zoom in"
                  title="Zoom in"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleZoomStep(1.28)}
                  className="p-1 text-zinc-300 hover:text-white hover:bg-zinc-800 rounded"
                  aria-label="Zoom out"
                  title="Zoom out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 min-w-[155px] flex-1 max-w-[230px]">
              <span className="text-[11px] font-mono text-zinc-300 whitespace-nowrap">
                Explode {Math.round(explodeAmount * 100)}%
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={explodeAmount}
                onChange={(e) => setExplodeAmount(parseFloat(e.target.value))}
                className="w-full accent-sky-500 h-1.5"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <div className="flex items-center bg-zinc-900 border border-zinc-800 rounded-lg p-0.5">
                {(['none', 'axial', 'sagittal', 'coronal'] as CrossSectionPlane[]).map((p) => (
                  <button
                    key={p}
                    onClick={() => {
                      setClipPlane(p);
                      if (p !== 'none' && activeDrawer === 'none') {
                        setActiveDrawer('radiology');
                      }
                    }}
                    className={`px-2 py-1 text-[11px] font-medium rounded capitalize whitespace-nowrap ${
                      clipPlane === p
                        ? 'bg-cyan-500 text-zinc-950 font-semibold'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    {p === 'none' ? 'Solid' : p}
                  </button>
                ))}
              </div>
              {clipPlane !== 'none' && (
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.02}
                  value={clipOffset}
                  onChange={(e) => setClipOffset(parseFloat(e.target.value))}
                  className="w-20 accent-cyan-400 h-1.5"
                  aria-label="Cross-section depth"
                />
              )}
            </div>
          </div>

          {/* Secondary Action Buttons Row */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-zinc-800 pt-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => setActiveDrawer((d) => (d === 'systems' ? 'none' : 'systems'))}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                  activeDrawer === 'systems'
                    ? 'bg-sky-500 text-zinc-950 font-semibold'
                    : isolatedSystemId !== null
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                      : 'bg-zinc-900 border border-zinc-800 text-zinc-200 hover:border-zinc-600'
                }`}
              >
                <FolderTree className="w-3.5 h-3.5" />
                12 Systems
              </button>
              <button
                onClick={() => setActiveDrawer((d) => (d === 'layers' ? 'none' : 'layers'))}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                  activeDrawer === 'layers'
                    ? 'bg-sky-500 text-zinc-950 font-semibold'
                    : 'bg-zinc-900 border border-zinc-800 text-zinc-200 hover:border-zinc-600'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Layers
              </button>
              <button
                onClick={() => setActiveDrawer((d) => (d === 'organs' ? 'none' : 'organs'))}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                  activeDrawer === 'organs' || organFocus !== 'none'
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                    : 'bg-zinc-900 border border-zinc-800 text-zinc-200 hover:border-zinc-600'
                }`}
              >
                <Heart className="w-3.5 h-3.5" />
                Organs
              </button>
              <button
                onClick={handlePeelLayer}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-900 border border-zinc-800 hover:border-zinc-600 text-zinc-200 flex items-center gap-1.5 whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Peel Layer
              </button>
              <button
                onClick={() => setDissectOnClick((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                  dissectOnClick
                    ? 'bg-amber-500 text-zinc-950 font-semibold'
                    : 'bg-zinc-900 border border-zinc-800 text-zinc-200 hover:border-zinc-600'
                }`}
              >
                <Scissors className="w-3.5 h-3.5" />
                {dissectOnClick ? 'Tap Mesh to Hide' : 'Click-Hide'}
              </button>
              <button
                onClick={() => setShowLabels((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                  showLabels
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                    : 'bg-zinc-900 border border-zinc-800 text-zinc-300'
                }`}
              >
                <Tag className="w-3.5 h-3.5" />
                Labels
              </button>
              <button
                onClick={() => setActiveDrawer((d) => (d === 'radiology' ? 'none' : 'radiology'))}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                  activeDrawer === 'radiology'
                    ? 'bg-cyan-500 text-zinc-950 font-semibold'
                    : 'bg-zinc-900 border border-zinc-800 text-zinc-200 hover:border-zinc-600'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                Radiology Sync
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={start3DQuiz}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-500 text-white flex items-center gap-1.5 whitespace-nowrap"
              >
                <Target className="w-3.5 h-3.5" />
                3D Quiz
              </button>
              <button
                onClick={() => setActiveDrawer((d) => (d === 'save' ? 'none' : 'save'))}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                  activeDrawer === 'save'
                    ? 'bg-sky-500 text-zinc-950 font-semibold'
                    : 'bg-zinc-900 border border-zinc-800 text-zinc-200 hover:border-zinc-600'
                }`}
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                Save View
              </button>
              <button
                onClick={handleResetView}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-900 border border-zinc-800 hover:border-zinc-600 text-zinc-300 flex items-center gap-1 whitespace-nowrap"
                title="Reset camera & all dissection layers"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>
          </div>
            </div>
          )}
        </div>
      </div>

      {/* Asset Coverage, Licensing & Custom GLB Importer Modal */}
      {assetModalOpen && (
        <AtlasAssetModal
          loadedPackCount={loadedPackCount}
          customMeshCount={customMeshCount}
          onImportCustomGlb={handleImportCustomGlb}
          onClose={() => setAssetModalOpen(false)}
        />
      )}
    </div>
  );
};
