import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  FlaskConical,
  Hand,
  RotateCcw,
  Thermometer,
  Activity,
  XCircle,
} from 'lucide-react';

type CaseId = 'organophosphate' | 'carbon_monoxide' | 'drowning';
type ToolId = 'overview' | 'algor' | 'rigor' | 'livor' | 'tox';
type CauseOptionId =
  | 'organophosphate'
  | 'carbon_monoxide'
  | 'antemortem_drowning'
  | 'postmortem_submersion';

interface ForensicCase {
  id: CaseId;
  code: string;
  title: string;
  brief: string;
  ambientC: number;
  rectalC: number;
  coolingRateNote: string;
  trueTsdHours: number;
  correctCause: CauseOptionId;
  livorHex: number;
  livorCss: string;
  livorFixed: boolean;
  livorLabel: string;
  rigorGrade: string;
  rigorDetail: string;
  toxTitle: string;
  toxDetail: string;
  eyeSign: string;
  frothPresent: boolean;
  examPearl: string;
  camPresets: Record<ToolId, { pos: [number, number, number]; target: [number, number, number] }>;
}

const CAUSE_OPTIONS: Array<{ id: CauseOptionId; label: string }> = [
  { id: 'organophosphate', label: 'Organophosphate Poisoning (Cholinergic Crisis)' },
  { id: 'carbon_monoxide', label: 'Carbon Monoxide Toxicity (COHb Asphyxia)' },
  { id: 'antemortem_drowning', label: 'Ante-Mortem Drowning (True Wet Drowning)' },
  { id: 'postmortem_submersion', label: 'Post-Mortem Submersion (Body Dumped After Death)' },
];

const CASES: Record<CaseId, ForensicCase> = {
  organophosphate: {
    id: 'organophosphate',
    code: 'CASE 01',
    title: 'Agricultural Worker · Found Unresponsive',
    brief:
      '34-year-old farmer found unresponsive in a poorly ventilated storage shed with damp clothing and a faint chemical odor.',
    ambientC: 24.0,
    rectalC: 33.8,
    coolingRateNote: 'Standard air cooling ~0.8 °C/hr → (37.0 − 33.8) ÷ 0.8 ≈ 4.0 hrs',
    trueTsdHours: 4.0,
    correctCause: 'organophosphate',
    livorHex: 0x4338ca,
    livorCss: '#6366f1',
    livorFixed: false,
    livorLabel: 'Dark blue-purple · BLANCHES on thumb pressure (Unfixed, < 6 hrs)',
    rigorGrade: 'Grade 1/3 (Partial)',
    rigorDetail: 'Developing in jaw, neck & upper extremities; lower limbs remain flaccid.',
    toxTitle: 'Gastric & Blood Toxicology',
    toxDetail:
      'Garlic/kerosene gastric odor · RBC Acetylcholinesterase (AChE) severely depressed (14%) · Malathion metabolites positive.',
    eyeSign: 'Bilateral pinpoint miosis',
    frothPresent: true,
    examPearl:
      'OP inhibits AChE irreversibly → SLUDGE syndrome + pinpoint pupils + bronchorrhea. Antidote: Atropine (muscarinic) + Pralidoxime (reactivates AChE before aging).',
    camPresets: {
      overview: { pos: [0.0, 3.85, 6.2], target: [0.0, 0.35, 0.0] },
      algor: { pos: [2.2, 2.2, 2.8], target: [0.1, 0.55, 0.0] },
      rigor: { pos: [-2.8, 2.4, 3.0], target: [-0.9, 0.75, 0.0] },
      livor: { pos: [0.3, 1.8, -3.5], target: [0.0, 0.6, 0.0] },
      tox: { pos: [1.6, 3.0, 2.8], target: [-0.35, 0.75, 0.0] },
    },
  },
  carbon_monoxide: {
    id: 'carbon_monoxide',
    code: 'CASE 02',
    title: 'Winter Bedroom · Faulty Heater',
    brief:
      '42-year-old adult discovered supine in a closed apartment room with an unvented gas space heater running overnight.',
    ambientC: 22.0,
    rectalC: 30.2,
    coolingRateNote: 'Standard air cooling ~0.8 °C/hr → (37.0 − 30.2) ÷ 0.8 ≈ 8.5 hrs',
    trueTsdHours: 8.5,
    correctCause: 'carbon_monoxide',
    livorHex: 0xef4444,
    livorCss: '#f43f5e',
    livorFixed: true,
    livorLabel: 'Classic CHERRY-RED dependent livor · FIXED (Does NOT blanch)',
    rigorGrade: 'Grade 2/3 (Established)',
    rigorDetail: 'Well-established stiffness across jaw, neck, shoulders, elbows & knees.',
    toxTitle: 'CO-Oximetry & Gastric Screen',
    toxDetail:
      'No ingested toxin in gastric aspirate · Carboxyhemoglobin (COHb) 58% · Bright cherry-red blood, lungs & viscera.',
    eyeSign: 'Neutral mid-dilated pupils',
    frothPresent: false,
    examPearl:
      'CO has ~240× greater affinity for Hb than O₂, shifting O₂-dissociation curve LEFT. Classic bright cherry-red livor mortis is the hallmark forensic sign (differential: cyanide, cold exposure).',
    camPresets: {
      overview: { pos: [0.0, 3.85, 6.2], target: [0.0, 0.35, 0.0] },
      algor: { pos: [2.2, 2.2, 2.8], target: [0.1, 0.55, 0.0] },
      rigor: { pos: [-2.8, 2.4, 3.0], target: [-0.9, 0.75, 0.0] },
      livor: { pos: [0.3, 1.8, -3.5], target: [0.0, 0.6, 0.0] },
      tox: { pos: [1.6, 3.0, 2.8], target: [-0.35, 0.75, 0.0] },
    },
  },
  drowning: {
    id: 'drowning',
    code: 'CASE 03',
    title: 'Riverbank Recovery · Wet Clothing',
    brief:
      '27-year-old recovered from a cold freshwater canal. Assess whether death occurred BY drowning or after post-mortem dumping.',
    ambientC: 18.0,
    rectalC: 24.8,
    coolingRateNote: 'Freshwater immersion cools faster (~0.87–1.0 °C/hr) → ≈ 13–14 hrs',
    trueTsdHours: 14.0,
    correctCause: 'antemortem_drowning',
    livorHex: 0xc084fc,
    livorCss: '#c084fc',
    livorFixed: true,
    livorLabel: 'Pale pink-violet dependent livor (face/anterior) · FIXED (Non-blanching)',
    rigorGrade: 'Grade 3/3 (Full + Early Spasm)',
    rigorDetail: 'Fully generalized rigor across all major joints; subtle cadaveric spasm in right hand.',
    toxTitle: 'Diatom Test & Airway Lavage',
    toxDetail:
      'Fine white tenacious "mushroom" froth at mouth/nostrils · Silt & algae in stomach/duodenum · Diatoms POSITIVE in femoral bone marrow (matching canal water!).',
    eyeSign: 'Mild conjunctival congestion',
    frothPresent: true,
    examPearl:
      'Key proof of ANTE-MORTEM drowning vs post-mortem submersion: fine copious white froth, cadaveric spasm, water/silt in distal airways & duodenum, and bone-marrow DIATOMS (require beating heart to enter systemic circulation!).',
    camPresets: {
      overview: { pos: [0.0, 3.85, 6.2], target: [0.0, 0.35, 0.0] },
      algor: { pos: [2.2, 2.2, 2.8], target: [0.1, 0.55, 0.0] },
      rigor: { pos: [-2.8, 2.4, 3.0], target: [-0.9, 0.75, 0.0] },
      livor: { pos: [0.3, 1.8, -3.5], target: [0.0, 0.6, 0.0] },
      tox: { pos: [1.6, 3.0, 2.8], target: [-0.35, 0.75, 0.0] },
    },
  },
};

const TOOL_BUTTONS: Array<{ id: ToolId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'algor', label: 'Temp Probe', icon: Thermometer },
  { id: 'rigor', label: 'Rigor Test', icon: Activity },
  { id: 'livor', label: 'Livor Check', icon: Hand },
  { id: 'tox', label: 'Toxicology', icon: FlaskConical },
];

function createLabelSprite(title: string, accentHex: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 280;
  canvas.height = 56;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(8, 12, 18, 0.85)';
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2.5;
    const r = 10;
    const w = canvas.width - 8;
    const h = canvas.height - 8;
    ctx.beginPath();
    ctx.moveTo(4 + r, 4);
    ctx.lineTo(4 + w - r, 4);
    ctx.quadraticCurveTo(4 + w, 4, 4 + w, 4 + r);
    ctx.lineTo(4 + w, 4 + h - r);
    ctx.quadraticCurveTo(4 + w, 4 + h, 4 + w - r, 4 + h);
    ctx.lineTo(4 + r, 4 + h);
    ctx.quadraticCurveTo(4, 4 + h, 4, 4 + h - r);
    ctx.lineTo(4, 4 + r);
    ctx.quadraticCurveTo(4, 4, 4 + r, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.font = 'bold 21px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(title, canvas.width / 2, canvas.height / 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.45, 0.3, 1);
  sprite.renderOrder = 7;
  return sprite;
}

export const ForensicLabView: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [caseId, setCaseId] = useState<CaseId>('organophosphate');
  const [activeTool, setActiveTool] = useState<ToolId>('overview');
  const [inspectedTools, setInspectedTools] = useState<Record<ToolId, boolean>>({
    overview: true,
    algor: false,
    rigor: false,
    livor: false,
    tox: false,
  });
  const [reportOpen, setReportOpen] = useState(false);
  const [tsdGuess, setTsdGuess] = useState<number>(6.0);
  const [causeGuess, setCauseGuess] = useState<CauseOptionId>('organophosphate');
  const [submittedGrade, setSubmittedGrade] = useState<{
    score: number;
    tsdOk: boolean;
    causeOk: boolean;
  } | null>(null);
  const [hudOpen, setHudOpen] = useState(true);
  const [webglError, setWebglError] = useState<string | null>(null);

  const caseRef = useRef<CaseId>(caseId);
  caseRef.current = caseId;
  const toolRef = useRef<ToolId>(activeTool);
  toolRef.current = activeTool;
  const camTransitionRef = useRef(false);
  const camGoalPosRef = useRef(new THREE.Vector3(...CASES.organophosphate.camPresets.overview.pos));
  const camGoalTargetRef = useRef(new THREE.Vector3(...CASES.organophosphate.camPresets.overview.target));

  const currentCase = CASES[caseId];

  const handleSelectCase = (next: CaseId) => {
    setCaseId(next);
    setActiveTool('overview');
    setInspectedTools({ overview: true, algor: false, rigor: false, livor: false, tox: false });
    setSubmittedGrade(null);
    setReportOpen(false);
    setTsdGuess(6.0);
    setCauseGuess('organophosphate');
    const p = CASES[next].camPresets.overview;
    camGoalPosRef.current.set(...p.pos);
    camGoalTargetRef.current.set(...p.target);
    camTransitionRef.current = true;
  };

  const handleUseTool = (tool: ToolId) => {
    setActiveTool(tool);
    setInspectedTools((prev) => ({ ...prev, [tool]: true }));
    const p = currentCase.camPresets[tool];
    camGoalPosRef.current.set(...p.pos);
    camGoalTargetRef.current.set(...p.target);
    camTransitionRef.current = true;
  };

  const handleSubmitReport = () => {
    const tsdDiff = Math.abs(tsdGuess - currentCase.trueTsdHours);
    const tsdOk = tsdDiff <= 2.0;
    const causeOk = causeGuess === currentCase.correctCause;
    const toolCount = ['algor', 'rigor', 'livor', 'tox'].filter(
      (t) => inspectedTools[t as ToolId]
    ).length;
    const score = (causeOk ? 60 : 0) + (tsdOk ? 30 : Math.max(0, 30 - Math.round(tsdDiff * 5))) + Math.round((toolCount / 4) * 10);
    setSubmittedGrade({ score, tsdOk, causeOk });
  };

  const inspectedCount = ['algor', 'rigor', 'livor', 'tox'].filter(
    (t) => inspectedTools[t as ToolId]
  ).length;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2') || probe.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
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
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL hardware context is unavailable in this browser.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(Math.max(container.clientWidth, 1), Math.max(container.clientHeight, 1));
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x080c12);
    scene.fog = new THREE.FogExp2(0x080c12, 0.045);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      40,
      Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
      0.1,
      60
    );
    camera.position.set(...CASES.organophosphate.camPresets.overview.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CASES.organophosphate.camPresets.overview.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.4;
    controls.maxDistance = 12.5;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();

    const stopCamAnim = () => {
      camTransitionRef.current = false;
    };
    controls.addEventListener('start', stopCamAnim);

    // Cool clinical examination lighting rig
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x111827, 0.85);
    const overhead = new THREE.DirectionalLight(0xf8fafc, 2.2);
    overhead.position.set(1.2, 7.0, 2.6);
    const fill = new THREE.DirectionalLight(0x38bdf8, 0.75);
    fill.position.set(-4.5, 2.4, 3.0);
    const rim = new THREE.DirectionalLight(0x94a3b8, 0.85);
    rim.position.set(0.0, 2.6, -5.0);
    scene.add(hemi, overhead, fill, rim);

    // Floor Grid Plane
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: 0x0b1017,
        roughness: 0.78,
        metalness: 0.15,
      })
    );
    floor.position.y = -1.2;
    scene.add(floor);
    const grid = new THREE.GridHelper(16, 16, 0x1e293b, 0x111827);
    grid.position.y = -1.19;
    scene.add(grid);

    // Brushed Stainless Steel Autopsy Examination Table
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.28,
      metalness: 0.88,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.36,
      metalness: 0.78,
    });

    const tableDeck = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.16, 1.95), steelMat);
    tableDeck.position.y = 0.0;
    scene.add(tableDeck);

    // Raised hygienic rim rails around autopsy table
    const rimLongGeo = new THREE.BoxGeometry(5.24, 0.08, 0.08);
    const rimFront = new THREE.Mesh(rimLongGeo, darkSteelMat);
    rimFront.position.set(0, 0.09, 0.94);
    const rimBack = new THREE.Mesh(rimLongGeo, darkSteelMat);
    rimBack.position.set(0, 0.09, -0.94);
    scene.add(rimFront, rimBack);

    // Twin central pedestal columns
    const pedGeo = new THREE.CylinderGeometry(0.28, 0.34, 1.15, 20);
    const pedL = new THREE.Mesh(pedGeo, darkSteelMat);
    pedL.position.set(-1.35, -0.62, 0);
    const pedR = new THREE.Mesh(pedGeo, darkSteelMat);
    pedR.position.set(1.35, -0.62, 0);
    scene.add(pedL, pedR);

    // Side Steel Instrument Tray
    const tray = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.72), steelMat);
    tray.position.set(0.0, 0.45, -1.65);
    scene.add(tray);
    const trayStand = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.65, 12), darkSteelMat);
    trayStand.position.set(0.0, -0.38, -1.65);
    scene.add(trayStand);

    // Dignified, Stylized Clinical Anatomical Supine Model
    const bodyGroup = new THREE.Group();
    bodyGroup.position.set(0, 0.35, 0);
    scene.add(bodyGroup);

    const skinMat = new THREE.MeshPhysicalMaterial({
      color: 0xcbd5e1,
      roughness: 0.62,
      metalness: 0.02,
      clearcoat: 0.08,
    });
    const drapeMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a5f,
      roughness: 0.85,
      metalness: 0.02,
    });

    // Head + Neck
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 20), skinMat);
    head.scale.set(1.16, 0.92, 0.92);
    head.position.set(-1.82, 0.16, 0);
    bodyGroup.add(head);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.28, 16).rotateZ(Math.PI / 2), skinMat);
    neck.position.set(-1.46, 0.1, 0);
    bodyGroup.add(neck);

    // Torso (Chest + Abdomen)
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1.25, 10, 20).rotateZ(Math.PI / 2), skinMat);
    torso.scale.set(1.0, 0.62, 1.18);
    torso.position.set(-0.52, 0.1, 0);
    bodyGroup.add(torso);

    // Clinical Pelvic Modesty Drape
    const drape = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.38, 0.88), drapeMat);
    drape.position.set(0.28, 0.12, 0);
    bodyGroup.add(drape);

    // Arms & Legs (with articulated shoulder/knee pivots for visual joint testing)
    const armGeo = new THREE.CapsuleGeometry(0.095, 1.05, 8, 14).rotateZ(Math.PI / 2);
    const armL = new THREE.Mesh(armGeo, skinMat);
    armL.position.set(-0.62, 0.08, 0.56);
    const armR = new THREE.Mesh(armGeo, skinMat);
    armR.position.set(-0.62, 0.08, -0.56);
    bodyGroup.add(armL, armR);

    const legGeo = new THREE.CapsuleGeometry(0.125, 1.38, 8, 14).rotateZ(Math.PI / 2);
    const legL = new THREE.Mesh(legGeo, skinMat);
    legL.position.set(1.38, 0.06, 0.22);
    const legR = new THREE.Mesh(legGeo, skinMat);
    legR.position.set(1.38, 0.06, -0.22);
    bodyGroup.add(legL, legR);

    // Forensic Sign Overlay 1: Dependent Livor Mortis Band along posterior/flank
    const livorMat = new THREE.MeshBasicMaterial({
      color: CASES.organophosphate.livorHex,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
    });
    const livorPatch = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.55), livorMat);
    livorPatch.position.set(-0.55, -0.04, -0.44);
    livorPatch.rotation.x = Math.PI * 0.22;
    bodyGroup.add(livorPatch);

    // Blanching circle indicator when Livor Check presses posterior zone
    const blanchMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    });
    const blanchDisc = new THREE.Mesh(new THREE.CircleGeometry(0.16, 24), blanchMat);
    blanchDisc.position.set(-0.55, -0.02, -0.455);
    blanchDisc.rotation.y = Math.PI;
    blanchDisc.rotation.x = -Math.PI * 0.22;
    bodyGroup.add(blanchDisc);

    // Forensic Sign Overlay 2: Froth Marker Halo at mouth/airway (OP & Drowning)
    const frothMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.72,
    });
    const frothHalo = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 14), frothMat);
    frothHalo.scale.set(0.85, 0.55, 1.1);
    frothHalo.position.set(-1.74, 0.42, 0.0);
    bodyGroup.add(frothHalo);

    // Interactive 3D Tool Prop 1: Digital Algor Mortis Temp Probe
    const probeGroup = new THREE.Group();
    const probeShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.85, 12).rotateZ(Math.PI / 2),
      steelMat
    );
    const probeHead = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.14, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.65 })
    );
    probeHead.position.x = 0.52;
    probeGroup.add(probeShaft, probeHead);
    probeGroup.position.set(0.9, 0.7, 0.85);
    scene.add(probeGroup);

    // Interactive 3D Tool Prop 2: Rigor Mortis Joint Ring
    const rigorRingMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    });
    const rigorRing = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.032, 10, 32), rigorRingMat);
    rigorRing.position.set(-1.05, 0.55, 0.0);
    rigorRing.rotation.y = Math.PI / 2;
    scene.add(rigorRing);

    // Interactive 3D Tool Prop 3: Toxicology Spectrometer Scan Arc
    const toxScanMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const toxScan = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.14, 28, 1, true), toxScanMat);
    toxScan.position.set(-0.52, 0.72, 0.0);
    toxScan.rotation.z = Math.PI / 2;
    scene.add(toxScan);

    // Crisp 3D Floating Label
    const lblTable = createLabelSprite('AUTOPSY STAGE · FMT', '#38bdf8');
    lblTable.position.set(0, 1.55, 0);
    scene.add(lblTable);

    let elapsed = 0;
    let rafId = 0;
    let lastTime = performance.now();
    let disposed = false;

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const curCase = CASES[caseRef.current];
      const curTool = toolRef.current;

      // Update Livor Mortis color & blanching sign
      livorMat.color.setHex(curCase.livorHex);
      const blanchTarget = curTool === 'livor' && !curCase.livorFixed ? 0.85 : 0.0;
      blanchMat.opacity = THREE.MathUtils.damp(blanchMat.opacity, blanchTarget, 6.0, dt);

      // Update Froth marker visibility (present in OP & Ante-Mortem Drowning)
      frothHalo.visible = curCase.frothPresent;
      if (curCase.frothPresent) {
        frothHalo.scale.setScalar(1.0 + Math.sin(elapsed * 2.5) * 0.06);
      }

      // Animate Digital Temp Probe when Algor Mortis tool active
      const probeGoalX = curTool === 'algor' ? 0.72 : 0.0;
      const probeGoalY = curTool === 'algor' ? 0.76 : 0.56;
      const probeGoalZ = curTool === 'algor' ? 0.55 : -1.65;
      probeGroup.position.x = THREE.MathUtils.damp(probeGroup.position.x, probeGoalX, 5.0, dt);
      probeGroup.position.y = THREE.MathUtils.damp(probeGroup.position.y, probeGoalY, 5.0, dt);
      probeGroup.position.z = THREE.MathUtils.damp(probeGroup.position.z, probeGoalZ, 5.0, dt);

      // Animate Rigor Mortis Joint Ring sweeping head -> jaw -> limb
      if (curTool === 'rigor') {
        rigorRingMat.opacity = THREE.MathUtils.damp(rigorRingMat.opacity, 0.85, 6.0, dt);
        rigorRing.position.x = -1.7 + (0.5 + 0.5 * Math.sin(elapsed * 1.4)) * 3.1;
      } else {
        rigorRingMat.opacity = THREE.MathUtils.damp(rigorRingMat.opacity, 0.0, 6.0, dt);
      }

      // Animate Toxicology Spectrometer Scan Ring over chest & epigastrium
      if (curTool === 'tox') {
        toxScanMat.opacity = THREE.MathUtils.damp(toxScanMat.opacity, 0.45, 6.0, dt);
        toxScan.position.x = -1.15 + (0.5 + 0.5 * Math.sin(elapsed * 2.0)) * 1.25;
      } else {
        toxScanMat.opacity = THREE.MathUtils.damp(toxScanMat.opacity, 0.0, 6.0, dt);
      }

      // Smooth Camera Transition
      if (camTransitionRef.current) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, camGoalPosRef.current.x, 5.0, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, camGoalPosRef.current.y, 5.0, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, camGoalPosRef.current.z, 5.0, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, camGoalTargetRef.current.x, 5.0, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, camGoalTargetRef.current.y, 5.0, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, camGoalTargetRef.current.z, 5.0, dt);
        if (
          camera.position.distanceTo(camGoalPosRef.current) < 0.02 &&
          controls.target.distanceTo(camGoalTargetRef.current) < 0.02
        ) {
          camTransitionRef.current = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush?.();
        const poll = () => {
          if (disposed) {
            try {
              if (sync) gl.deleteSync(sync);
            } catch {
              // ignore
            }
            return;
          }
          if (!sync || gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.UNSIGNALED) {
            try {
              if (sync) gl.deleteSync(sync);
            } catch {
              // ignore
            }
            rafId = window.setTimeout(() => tick(performance.now()), 80);
          } else {
            rafId = window.setTimeout(poll, 5);
          }
        };
        rafId = window.setTimeout(poll, 5);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    const ro = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(rafId);
      ro.disconnect();
      controls.removeEventListener('start', stopCamAnim);
      controls.dispose();
      const disposedSet = new Set<{ dispose: () => void }>([envTex]);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
          if ('geometry' in obj && obj.geometry) {
            disposedSet.add(obj.geometry);
          }
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (mat) {
              if ('map' in mat && mat.map) {
                disposedSet.add(mat.map as THREE.Texture);
              }
              disposedSet.add(mat);
            }
          }
        }
      });
      disposedSet.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglError) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-[#080C12] text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md rounded-xl border border-slate-800 bg-[#0C121B] p-6 text-center space-y-2">
          <h1 className="text-lg font-bold">Forensic Lab Unavailable</h1>
          <p className="text-sm text-slate-400">{webglError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-[calc(100vh-4rem)] min-h-[560px] w-full bg-[#080C12] overflow-hidden text-slate-100">
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Top Case Brief & Active Tool Findings Ribbon */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-10 flex flex-wrap items-start justify-between gap-3">
        <div className="pointer-events-auto rounded-xl bg-[#0B1018]/92 border border-slate-800 px-4 py-2.5 max-w-md">
          <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
            <span>Forensic Lab · FMT</span>
            <span aria-hidden="true">·</span>
            <span className="text-sky-400">{currentCase.code}</span>
          </div>
          <h1 className="text-sm sm:text-base font-bold text-white mt-0.5">{currentCase.title}</h1>
          <p className="text-[11px] text-slate-300 leading-snug mt-1">{currentCase.brief}</p>
        </div>

        {/* Live Tool Finding Panel */}
        <div className="pointer-events-auto rounded-xl bg-[#0B1018]/92 border border-slate-800 px-4 py-2.5 max-w-sm space-y-1.5">
          <div className="flex items-center justify-between gap-3 text-[10px] font-mono text-slate-400">
            <span>
              {activeTool === 'algor' && 'ALGOR MORTIS PROBE'}
              {activeTool === 'rigor' && 'RIGOR MORTIS TEST'}
              {activeTool === 'livor' && 'LIVOR MORTIS BLANCH'}
              {activeTool === 'tox' && currentCase.toxTitle.toUpperCase()}
              {activeTool === 'overview' && 'EXAMINATION CHECKLIST'}
            </span>
            <span className="text-emerald-400">{inspectedCount}/4 Tools</span>
          </div>

          {activeTool === 'overview' && (
            <p className="text-xs text-slate-300 leading-snug">
              Select the 4 forensic tools below to measure rectal temperature, joint rigor, livor blanching, and toxicology, then open <span className="text-white font-semibold">Submit Report</span>.
            </p>
          )}

          {activeTool === 'algor' && (
            <div className="space-y-1 text-xs">
              <div className="flex items-center gap-4 font-mono">
                <span className="text-sky-300 font-bold">Core: {currentCase.rectalC.toFixed(1)} °C</span>
                <span className="text-slate-400">Ambient: {currentCase.ambientC.toFixed(1)} °C</span>
              </div>
              <p className="text-[11px] text-slate-300">{currentCase.coolingRateNote}</p>
            </div>
          )}

          {activeTool === 'rigor' && (
            <div className="space-y-0.5 text-xs">
              <div className="font-semibold text-amber-300">{currentCase.rigorGrade}</div>
              <p className="text-[11px] text-slate-300">{currentCase.rigorDetail}</p>
            </div>
          )}

          {activeTool === 'livor' && (
            <div className="space-y-0.5 text-xs">
              <div className="font-semibold" style={{ color: currentCase.livorCss }}>
                {currentCase.livorFixed ? 'FIXED (Non-Blanching)' : 'UNFIXED (Blanchable)'}
              </div>
              <p className="text-[11px] text-slate-300">{currentCase.livorLabel}</p>
            </div>
          )}

          {activeTool === 'tox' && (
            <div className="space-y-0.5 text-xs">
              <div className="font-semibold text-emerald-300">{currentCase.eyeSign}</div>
              <p className="text-[11px] text-slate-300">{currentCase.toxDetail}</p>
            </div>
          )}
        </div>
      </div>

      {/* Assessment / Submit Autopsy Report Modal Overlay */}
      {reportOpen && (
        <div className="absolute right-3 top-28 z-30 w-[min(390px,92vw)] rounded-xl bg-[#0B1018]/98 border border-slate-700 shadow-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white flex items-center gap-1.5">
              <ClipboardCheck className="w-4 h-4 text-sky-400" />
              Autopsy Report & Grading
            </h2>
            <button
              type="button"
              onClick={() => setReportOpen(false)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Close
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono">
              <label htmlFor="tsd-slider" className="text-slate-300">
                Estimated Time Since Death
              </label>
              <span className="text-amber-300 font-bold">{tsdGuess.toFixed(1)} hrs</span>
            </div>
            <input
              id="tsd-slider"
              type="range"
              min={1}
              max={20}
              step={0.5}
              value={tsdGuess}
              onChange={(e) => setTsdGuess(Number(e.target.value))}
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-mono text-slate-300">Select Cause of Death</div>
            <div className="space-y-1.5">
              {CAUSE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCauseGuess(opt.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs border transition-colors ${
                    causeGuess === opt.id
                      ? 'bg-sky-950/70 border-sky-400 text-white font-semibold'
                      : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleSubmitReport}
            className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
          >
            Submit Autopsy Report
          </button>

          {submittedGrade && (
            <div className="rounded-lg border border-slate-700 bg-slate-900/90 p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono text-slate-300">GRADE</span>
                <span className="text-base font-bold text-emerald-400">{submittedGrade.score}/100</span>
              </div>
              <div className="flex items-center gap-1.5">
                {submittedGrade.causeOk ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                )}
                <span>
                  Cause: {submittedGrade.causeOk ? 'Correct!' : `Actual: ${CAUSE_OPTIONS.find((o) => o.id === currentCase.correctCause)?.label}`}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {submittedGrade.tsdOk ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                )}
                <span>
                  TSD: Yours {tsdGuess.toFixed(1)}h · Actual ~{currentCase.trueTsdHours.toFixed(1)}h
                </span>
              </div>
              <p className="text-[11px] text-slate-300 border-t border-slate-800 pt-1.5">
                <span className="font-mono text-amber-300 mr-1">PEARL:</span>
                {currentCase.examPearl}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[min(980px,95vw)] w-full pointer-events-none">
        <button
          type="button"
          onClick={() => setHudOpen((v) => !v)}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-[#0B1018]/92 border border-slate-700 text-[11px] font-medium text-slate-300 hover:text-white"
        >
          {hudOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          {hudOpen ? 'Hide Controls' : 'Show Controls'}
        </button>

        {hudOpen && (
          <div className="pointer-events-auto w-full rounded-xl bg-[#0B1018]/95 border border-slate-700/90 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-2xl">
            {/* Case Selector */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(Object.keys(CASES) as CaseId[]).map((id) => {
                const c = CASES[id];
                const active = caseId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectCase(id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-sky-950/70 border-sky-400 text-white'
                        : 'bg-transparent border-slate-800 text-slate-400 hover:text-white hover:border-slate-600'
                    }`}
                  >
                    {c.code}: {id === 'organophosphate' ? 'OP Poison' : id === 'carbon_monoxide' ? 'CO Toxicity' : 'Drowning'}
                  </button>
                );
              })}
            </div>

            {/* Forensic Tools */}
            <div className="flex flex-wrap items-center gap-1 border-l border-slate-800 pl-2.5">
              {TOOL_BUTTONS.map(({ id, label, icon: Icon }) => {
                const active = activeTool === id;
                const done = inspectedTools[id];
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleUseTool(id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-amber-400 text-slate-950 border-amber-300 font-bold'
                        : done
                          ? 'bg-slate-800 border-emerald-500/50 text-emerald-200'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                );
              })}
            </div>

            {/* Report & Reset */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setReportOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                Submit Report
              </button>
              <button
                type="button"
                onClick={() => handleUseTool('overview')}
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300"
                title="Reset camera angle"
                aria-label="Reset camera angle"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
