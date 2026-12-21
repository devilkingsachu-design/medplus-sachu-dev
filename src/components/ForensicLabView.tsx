import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Eye,
  FlaskConical,
  Hand,
  RotateCcw,
  Thermometer,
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
  rigorScore: number; // 1 = partial, 2 = established, 3 = full rigid
  rigorDetail: string;
  toxTitle: string;
  toxDetail: string;
  eyeSign: string;
  pupilScale: number;
  frothPresent: boolean;
  lungHex: number;
  lungInflate: number;
  bloodHex: number;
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
    livorHex: 0x4f46a5,
    livorCss: '#6366f1',
    livorFixed: false,
    livorLabel: 'Dark purplish-blue · BLANCHES on pressure (Unfixed, < 6 hrs)',
    rigorGrade: 'Grade 1/3 (Partial)',
    rigorScore: 1,
    rigorDetail: 'Developing in jaw & neck; elbows and knees still flex with minimal resistance.',
    toxTitle: 'Gastric & Blood Toxicology',
    toxDetail:
      'Garlic/kerosene gastric odor · RBC Acetylcholinesterase (AChE) severely depressed (14%) · Malathion metabolites positive.',
    eyeSign: 'Bilateral pinpoint miosis',
    pupilScale: 0.34,
    frothPresent: true,
    lungHex: 0x7c3f4d,
    lungInflate: 1.04,
    bloodHex: 0x7f1d1d,
    examPearl:
      'OP inhibits AChE irreversibly → SLUDGE syndrome + pinpoint pupils + bronchorrhea. Antidote: Atropine (muscarinic) + Pralidoxime (reactivates AChE before aging).',
    camPresets: {
      overview: { pos: [-0.25, 3.25, 5.7], target: [-0.15, 0.35, 0.0] },
      algor: { pos: [1.9, 2.0, 2.7], target: [0.15, 0.48, 0.0] },
      rigor: { pos: [-2.35, 2.25, 2.95], target: [-0.75, 0.55, 0.0] },
      livor: { pos: [-0.2, 1.85, -3.15], target: [-0.35, 0.46, 0.0] },
      tox: { pos: [0.95, 2.65, 2.65], target: [-0.45, 0.52, 0.0] },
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
    livorHex: 0xff4d6d,
    livorCss: '#ff4d6d',
    livorFixed: true,
    livorLabel: 'Classic CHERRY-PINK (#ff4d6d) dependent livor · FIXED (Non-blanching)',
    rigorGrade: 'Grade 2/3 (Established)',
    rigorScore: 2,
    rigorDetail: 'Well-established stiffness across jaw, neck, shoulders, elbows & knees.',
    toxTitle: 'CO-Oximetry & Gastric Screen',
    toxDetail:
      'No ingested toxin in gastric aspirate · Carboxyhemoglobin (COHb) 58% · Bright cherry-red blood, muscles & viscera.',
    eyeSign: 'Neutral mid-dilated pupils',
    pupilScale: 0.72,
    frothPresent: false,
    lungHex: 0xf43f5e,
    lungInflate: 1.0,
    bloodHex: 0xff2a55,
    examPearl:
      'CO has ~240× greater affinity for Hb than O₂, shifting O₂-dissociation curve LEFT. Classic bright cherry-pink livor mortis & viscera are hallmark forensic signs.',
    camPresets: {
      overview: { pos: [-0.25, 3.25, 5.7], target: [-0.15, 0.35, 0.0] },
      algor: { pos: [1.9, 2.0, 2.7], target: [0.15, 0.48, 0.0] },
      rigor: { pos: [-2.35, 2.25, 2.95], target: [-0.75, 0.55, 0.0] },
      livor: { pos: [-0.2, 1.85, -3.15], target: [-0.35, 0.46, 0.0] },
      tox: { pos: [0.95, 2.65, 2.65], target: [-0.45, 0.52, 0.0] },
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
    livorHex: 0x6b5b95,
    livorCss: '#a78bfa',
    livorFixed: true,
    livorLabel: 'Purplish-blue dependent livor (face/anterior) · FIXED (Non-blanching)',
    rigorGrade: 'Grade 3/3 (Full Rigid)',
    rigorScore: 3,
    rigorDetail: 'Fully generalized rigor across all major joints; cadaveric spasm in right hand.',
    toxTitle: 'Diatom Test & Airway Lavage',
    toxDetail:
      'Fine white tenacious "mushroom" froth at mouth/nostrils · Hyperinflated waterlogged lungs · Diatoms POSITIVE in femoral bone marrow.',
    eyeSign: 'Mild conjunctival congestion',
    pupilScale: 0.78,
    frothPresent: true,
    lungHex: 0x64748b,
    lungInflate: 1.18,
    bloodHex: 0x4c1d3d,
    examPearl:
      'Key proof of ANTE-MORTEM drowning vs post-mortem submersion: fine copious white froth, hyperinflated waterlogged lungs, cadaveric spasm & bone-marrow DIATOMS.',
    camPresets: {
      overview: { pos: [-0.25, 3.25, 5.7], target: [-0.15, 0.35, 0.0] },
      algor: { pos: [1.9, 2.0, 2.7], target: [0.15, 0.48, 0.0] },
      rigor: { pos: [-2.35, 2.25, 2.95], target: [-0.75, 0.55, 0.0] },
      livor: { pos: [-0.2, 1.85, -3.15], target: [-0.35, 0.46, 0.0] },
      tox: { pos: [0.95, 2.65, 2.65], target: [-0.45, 0.52, 0.0] },
    },
  },
};

const TOOL_BUTTONS: Array<{ id: ToolId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'algor', label: 'Temp Probe', icon: Thermometer },
  { id: 'rigor', label: 'Rigor Test', icon: Activity },
  { id: 'livor', label: 'Livor Check', icon: Hand },
  { id: 'tox', label: 'Toxicology', icon: FlaskConical },
];

/** Procedural brushed stainless-steel albedo, roughness & grain bump maps. */
function createBrushedSteelMaps(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#a3b0be';
  ctx.fillRect(0, 0, w, h);

  const b = document.createElement('canvas');
  b.width = w;
  b.height = h;
  const bctx = b.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, w, h);

  const r = document.createElement('canvas');
  r.width = w;
  r.height = h;
  const rctx = r.getContext('2d')!;
  rctx.fillStyle = '#404040';
  rctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y++) {
    const shade = 148 + Math.floor(Math.sin(y * 0.45) * 12 + (Math.random() - 0.5) * 26);
    ctx.fillStyle = `rgb(${shade},${shade + 6},${shade + 12})`;
    ctx.fillRect(0, y, w, 1);

    const bv = 100 + Math.floor(Math.random() * 55);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(0, y, w, 1);

    const rv = 48 + Math.floor(Math.random() * 44);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(0, y, w, 1);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  const roughnessMap = new THREE.CanvasTexture(r);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap, roughnessMap };
}

/** Procedural human skin pore/vascular CanvasTexture maps. */
function createHumanSkinMaps(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d8c2b4';
  ctx.fillRect(0, 0, size, size);

  // Subtle pale post-mortem tonal variation & faint dermal capillaries
  for (let i = 0; i < 85; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rad = 16 + Math.random() * 44;
    const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
    g.addColorStop(0, i % 3 === 0 ? 'rgba(162, 148, 152, 0.16)' : 'rgba(228, 206, 192, 0.14)');
    g.addColorStop(1, 'rgba(216, 194, 180, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 24; i++) {
    ctx.strokeStyle = 'rgba(130, 102, 128, 0.08)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + (Math.random() - 0.5) * 60, y + (Math.random() - 0.5) * 60, x + (Math.random() - 0.5) * 90, y + (Math.random() - 0.5) * 90);
    ctx.stroke();
  }

  // Fine skin pore bump & roughness micro-variation
  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 4200; i++) {
    const v = 104 + Math.floor(Math.random() * 44);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }

  const r = document.createElement('canvas');
  r.width = size;
  r.height = size;
  const rctx = r.getContext('2d')!;
  rctx.fillStyle = '#7a7a7a';
  rctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 180; i++) {
    const v = 98 + Math.floor(Math.random() * 58);
    rctx.fillStyle = `rgba(${v},${v},${v},0.3)`;
    rctx.beginPath();
    rctx.arc(Math.random() * size, Math.random() * size, 8 + Math.random() * 20, 0, Math.PI * 2);
    rctx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  const roughnessMap = new THREE.CanvasTexture(r);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap, roughnessMap };
}

/** Sweeps an anatomical human cross-section along the X axis (head -> pelvis). */
function createTorsoLoftGeometry(): THREE.BufferGeometry {
  const segsX = 36;
  const segsRad = 28;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segsX; i++) {
    const t = i / segsX; // 0 = base of neck (-1.28), 1 = lower pelvis (+0.48)
    const x = -1.28 + t * 1.76;

    // Anatomical half-width (Z axis) & half-height (Y axis)
    let halfZ = 0.22;
    let halfY = 0.14;
    let centerY = 0.14;
    if (t < 0.18) {
      // Clavicular/shoulder flare
      const u = t / 0.18;
      halfZ = THREE.MathUtils.lerp(0.16, 0.44, Math.sin(u * Math.PI * 0.5));
      halfY = THREE.MathUtils.lerp(0.12, 0.22, u);
      centerY = 0.15;
    } else if (t < 0.52) {
      // Ribcage / thorax gently tapering to waist
      const u = (t - 0.18) / 0.34;
      halfZ = THREE.MathUtils.lerp(0.44, 0.33, u);
      halfY = THREE.MathUtils.lerp(0.22, 0.18, u);
      centerY = 0.16;
    } else if (t < 0.8) {
      // Abdomen swelling gently into pelvic iliac crest
      const u = (t - 0.52) / 0.28;
      halfZ = THREE.MathUtils.lerp(0.33, 0.37, u);
      halfY = THREE.MathUtils.lerp(0.18, 0.2, Math.sin(u * Math.PI * 0.7));
      centerY = 0.14;
    } else {
      // Lower pelvis cap taper
      const u = (t - 0.8) / 0.2;
      halfZ = THREE.MathUtils.lerp(0.37, 0.21, u * u);
      halfY = THREE.MathUtils.lerp(0.18, 0.11, u * u);
      centerY = 0.11;
    }

    for (let j = 0; j <= segsRad; j++) {
      const a = (j / segsRad) * Math.PI * 2;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      // Slight sternum flatten & pectoral contour on anterior top (+Y)
      const chestRelief = t > 0.16 && t < 0.46 && sinA > 0.25 ? Math.sin(Math.abs(cosA) * Math.PI) * 0.025 : 0;
      const z = cosA * halfZ;
      // Flatten back slightly against the examination table
      const y = centerY + (sinA < 0 ? sinA * halfY * 0.65 : sinA * halfY + chestRelief);
      positions.push(x, y, z);
      uvs.push(t * 2, j / segsRad);
    }
  }

  const row = segsRad + 1;
  for (let i = 0; i < segsX; i++) {
    for (let j = 0; j < segsRad; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const c = (i + 1) * row + j + 1;
      const d = i * row + j + 1;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a tapered anatomical limb segment oriented along +X axis. */
function createLimbSeg(length: number, rStart: number, rEnd: number, mat: THREE.Material): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(rEnd, rStart, length, 16);
  geo.rotateZ(-Math.PI / 2);
  geo.translate(length * 0.5, 0, 0);
  return new THREE.Mesh(geo, mat);
}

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
  sprite.scale.set(1.5, 0.3, 1);
  sprite.renderOrder = 7;
  return sprite;
}

export const ForensicLabView: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [caseId, setCaseId] = useState<CaseId>('organophosphate');
  const [activeTool, setActiveTool] = useState<ToolId>('overview');
  const [cutawayOpen, setCutawayOpen] = useState(false);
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
  const cutawayRef = useRef(cutawayOpen);
  cutawayRef.current = cutawayOpen;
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
    if (tool === 'tox') setCutawayOpen(true);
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
    const score =
      (causeOk ? 60 : 0) +
      (tsdOk ? 30 : Math.max(0, 30 - Math.round(tsdDiff * 5))) +
      Math.round((toolCount / 4) * 10);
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
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(Math.max(container.clientWidth, 1), Math.max(container.clientHeight, 1));
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070b11);
    scene.fog = new THREE.FogExp2(0x070b11, 0.042);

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
    controls.minDistance = 2.1;
    controls.maxDistance = 12.5;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();

    const stopCamAnim = () => {
      camTransitionRef.current = false;
    };
    controls.addEventListener('start', stopCamAnim);

    // Overhead surgical examination spotlight + crisp ambient reflections
    const hemi = new THREE.HemisphereLight(0xe2f0ff, 0x111827, 0.85);
    const surgicalSpot = new THREE.SpotLight(0xf8fbff, 3.2, 16, Math.PI * 0.34, 0.45, 1.2);
    surgicalSpot.position.set(-0.2, 4.4, 0.4);
    surgicalSpot.target.position.set(-0.2, 0.2, 0.0);
    const fill = new THREE.DirectionalLight(0x38bdf8, 0.72);
    fill.position.set(-4.5, 2.2, 3.5);
    const rim = new THREE.DirectionalLight(0xcbd5e1, 0.9);
    rim.position.set(1.2, 2.8, -5.0);
    scene.add(hemi, surgicalSpot, surgicalSpot.target, fill, rim);

    // Subtle Overhead Surgical Lamp Housing Fixture
    const lampFixture = new THREE.Group();
    lampFixture.position.set(-0.2, 3.75, 0);
    const lampDome = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.82, 0.2, 32),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.8 })
    );
    const lampDiffuser = new THREE.Mesh(
      new THREE.CircleGeometry(0.76, 32).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xf1f5f9 })
    );
    lampDiffuser.position.y = -0.105;
    lampFixture.add(lampDome, lampDiffuser);
    scene.add(lampFixture);

    // Clinical Examination Floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x0b1017, roughness: 0.76, metalness: 0.14 })
    );
    floor.position.y = -1.2;
    scene.add(floor);
    const grid = new THREE.GridHelper(16, 16, 0x1e293b, 0x111827);
    grid.position.y = -1.19;
    scene.add(grid);

    // Brushed Stainless-Steel Examination Table (metalness: 0.85, roughness: 0.25)
    const steelMaps = createBrushedSteelMaps();
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xdbe4ee,
      map: steelMaps.map,
      bumpMap: steelMaps.bumpMap,
      bumpScale: 0.008,
      roughnessMap: steelMaps.roughnessMap,
      roughness: 0.25,
      metalness: 0.85,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.34,
      metalness: 0.82,
    });

    const tableDeck = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.16, 1.98), steelMat);
    tableDeck.position.y = 0.0;
    scene.add(tableDeck);

    // Raised hygienic perimeter rails + drainage trough lip
    const rimLongGeo = new THREE.BoxGeometry(5.14, 0.075, 0.075);
    const rimShortGeo = new THREE.BoxGeometry(0.075, 0.075, 1.98);
    const rimF = new THREE.Mesh(rimLongGeo, darkSteelMat);
    rimF.position.set(0, 0.095, 0.96);
    const rimB = new THREE.Mesh(rimLongGeo, darkSteelMat);
    rimB.position.set(0, 0.095, -0.96);
    const rimL = new THREE.Mesh(rimShortGeo, darkSteelMat);
    rimL.position.set(-2.54, 0.095, 0);
    const rimR = new THREE.Mesh(rimShortGeo, darkSteelMat);
    rimR.position.set(2.54, 0.095, 0);
    scene.add(rimF, rimB, rimL, rimR);

    // Twin hydraulic pedestals + bolted floor flanges
    const pedGeo = new THREE.CylinderGeometry(0.24, 0.3, 1.15, 24);
    const baseGeo = new THREE.CylinderGeometry(0.46, 0.48, 0.08, 24);
    [-1.3, 1.3].forEach((px) => {
      const p = new THREE.Mesh(pedGeo, darkSteelMat);
      p.position.set(px, -0.62, 0);
      const base = new THREE.Mesh(baseGeo, steelMat);
      base.position.set(px, -1.16, 0);
      scene.add(p, base);
    });

    // Side Stainless Instrument Tray
    const tray = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.05, 0.72), steelMat);
    tray.position.set(0.0, 0.48, -1.68);
    const trayStand = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.05, 1.68, 12), darkSteelMat);
    trayStand.position.set(0.0, -0.36, -1.68);
    scene.add(tray, trayStand);

    // =========================================================================
    // SCULPTED ANATOMICALLY PROPORTIONED 3D HUMAN BODY
    // =========================================================================
    const skinMaps = createHumanSkinMaps();
    const skinMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: skinMaps.map,
      bumpMap: skinMaps.bumpMap,
      bumpScale: 0.014,
      roughnessMap: skinMaps.roughnessMap,
      roughness: 0.48,
      metalness: 0.0,
      sheen: 0.35,
      sheenColor: new THREE.Color(0xffe4d6),
    });

    const torsoSkinMat = skinMat.clone();
    torsoSkinMat.transparent = true;
    torsoSkinMat.opacity = 1.0;

    const bodyGroup = new THREE.Group();
    bodyGroup.position.set(0, 0.14, 0);
    scene.add(bodyGroup);

    // Anatomical Lofted Thorax/Abdomen/Pelvis
    const torsoMesh = new THREE.Mesh(createTorsoLoftGeometry(), torsoSkinMat);
    bodyGroup.add(torsoMesh);

    // Sculpted Clavicles flanking sternal notch
    const clavGeo = new THREE.CapsuleGeometry(0.028, 0.24, 6, 10).rotateX(Math.PI / 2);
    const clavL = new THREE.Mesh(clavGeo, torsoSkinMat);
    clavL.position.set(-1.14, 0.28, 0.2);
    clavL.rotation.y = 0.22;
    const clavR = new THREE.Mesh(clavGeo, torsoSkinMat);
    clavR.position.set(-1.14, 0.28, -0.2);
    clavR.rotation.y = -0.22;
    bodyGroup.add(clavL, clavR);

    // Articulated Neck Pivot + Sternocleidomastoid Ridges + Head/Facial Contours
    const neckPivot = new THREE.Group();
    neckPivot.position.set(-1.26, 0.16, 0);
    bodyGroup.add(neckPivot);

    const neckMesh = createLimbSeg(0.26, 0.13, 0.115, skinMat);
    neckMesh.rotation.y = Math.PI;
    neckPivot.add(neckMesh);

    // Paired Sternocleidomastoid (SCM) ridges
    const scmGeo = new THREE.CylinderGeometry(0.022, 0.024, 0.24, 10).rotateZ(Math.PI / 2);
    const scmL = new THREE.Mesh(scmGeo, skinMat);
    scmL.position.set(-0.12, 0.06, 0.075);
    scmL.rotation.y = -0.35;
    const scmR = new THREE.Mesh(scmGeo, skinMat);
    scmR.position.set(-0.12, 0.06, -0.075);
    scmR.rotation.y = 0.35;
    neckPivot.add(scmL, scmR);

    // Sculpted Head & Facial Relief
    const headGroup = new THREE.Group();
    headGroup.position.set(-0.38, 0.05, 0);
    neckPivot.add(headGroup);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.245, 32, 24), skinMat);
    cranium.scale.set(1.18, 0.94, 0.86);
    headGroup.add(cranium);

    // Jawline/Chin Pivot (flexes slightly during Rigor Mortis jaw testing!)
    const jawPivot = new THREE.Group();
    jawPivot.position.set(0.08, -0.04, 0);
    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.145, 18, 14), skinMat);
    jaw.scale.set(1.05, 0.65, 1.02);
    jaw.position.set(0.0, 0.12, 0);
    jawPivot.add(jaw);
    headGroup.add(jawPivot);

    // Nose Bridge + Cheekbones + Ears
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.12, 10), skinMat);
    nose.position.set(-0.04, 0.24, 0);
    nose.rotation.x = 0.0;
    nose.rotation.z = -0.15;
    headGroup.add(nose);

    const earGeo = new THREE.TorusGeometry(0.045, 0.014, 8, 14);
    const earL = new THREE.Mesh(earGeo, skinMat);
    earL.position.set(-0.02, 0.02, 0.21);
    const earR = new THREE.Mesh(earGeo, skinMat);
    earR.position.set(-0.02, 0.02, -0.21);
    headGroup.add(earL, earR);

    // Eyes showing Dynamic Pupil Size (Bilateral Pinpoint Miosis in OP Poisoning!)
    const scleraMat = new THREE.MeshPhysicalMaterial({ color: 0xf1f5f9, roughness: 0.15, clearcoat: 0.9 });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x050508 });
    const irisMat = new THREE.MeshBasicMaterial({ color: 0x3b4d5e });
    const eyePosY = 0.205;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 12), scleraMat);
    eyeL.position.set(-0.07, eyePosY, 0.078);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 12), scleraMat);
    eyeR.position.set(-0.07, eyePosY, -0.078);

    const irisL = new THREE.Mesh(new THREE.CircleGeometry(0.019, 18).rotateX(-Math.PI / 2), irisMat);
    irisL.position.set(-0.07, eyePosY + 0.032, 0.078);
    const irisR = new THREE.Mesh(new THREE.CircleGeometry(0.019, 18).rotateX(-Math.PI / 2), irisMat);
    irisR.position.set(-0.07, eyePosY + 0.032, -0.078);

    const pupilL = new THREE.Mesh(new THREE.CircleGeometry(0.013, 18).rotateX(-Math.PI / 2), pupilMat);
    pupilL.position.set(-0.07, eyePosY + 0.034, 0.078);
    const pupilR = new THREE.Mesh(new THREE.CircleGeometry(0.013, 18).rotateX(-Math.PI / 2), pupilMat);
    pupilR.position.set(-0.07, eyePosY + 0.034, -0.078);
    headGroup.add(eyeL, eyeR, irisL, irisR, pupilL, pupilR);

    // Fine Frothy Oral/Nasal Secretions (OP Poisoning & True Wet Drowning)
    const frothMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      roughness: 0.45,
      transparent: true,
      opacity: 0.85,
    });
    const frothGroup = new THREE.Group();
    frothGroup.position.set(0.06, 0.215, 0.0);
    for (let i = 0; i < 6; i++) {
      const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.022 + (i % 3) * 0.008, 10, 8), frothMat);
      bubble.position.set((Math.random() - 0.5) * 0.04, Math.random() * 0.025, (Math.random() - 0.5) * 0.055);
      frothGroup.add(bubble);
    }
    headGroup.add(frothGroup);

    // Clinical Pelvic Modesty Sheet Drape
    const drape = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.34, 0.84),
      new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.88, metalness: 0.02 })
    );
    drape.position.set(0.28, 0.14, 0);
    bodyGroup.add(drape);

    // Articulated Arms (Shoulder -> Upper Arm -> Elbow Pivot -> Forearm -> Wrist -> Hand)
    const buildArm = (side: -1 | 1) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(-0.98, 0.15, side * 0.48);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), skinMat);
      const upper = createLimbSeg(0.56, 0.095, 0.075, skinMat);
      const elbow = new THREE.Group();
      elbow.position.set(0.56, 0, 0);
      const eCap = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), skinMat);
      const fore = createLimbSeg(0.52, 0.07, 0.052, skinMat);
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.048, 0.1), skinMat);
      hand.position.set(0.58, 0, 0);
      elbow.add(eCap, fore, hand);
      shoulder.add(cap, upper, elbow);
      return { shoulder, elbow };
    };
    const armL = buildArm(1);
    const armR = buildArm(-1);
    bodyGroup.add(armL.shoulder, armR.shoulder);

    // Articulated Legs (Hip -> Thigh -> Knee Pivot -> Calf -> Ankle -> Foot)
    const buildLeg = (side: -1 | 1) => {
      const hip = new THREE.Group();
      hip.position.set(0.45, 0.12, side * 0.21);
      const thigh = createLimbSeg(0.76, 0.135, 0.098, skinMat);
      const knee = new THREE.Group();
      knee.position.set(0.76, 0, 0);
      const kCap = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), skinMat);
      const calf = createLimbSeg(0.72, 0.092, 0.062, skinMat);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 0.12), skinMat);
      foot.position.set(0.76, 0.07, 0);
      knee.add(kCap, calf, foot);
      hip.add(thigh, knee);
      return { hip, knee };
    };
    const legL = buildLeg(1);
    const legR = buildLeg(-1);
    bodyGroup.add(legL.hip, legR.hip);

    // =========================================================================
    // INTERNAL ORGANS (Revealed by Toggleable Translucent Autopsy Cutaway!)
    // =========================================================================
    const organsGroup = new THREE.Group();
    bodyGroup.add(organsGroup);

    const lungMat = new THREE.MeshPhysicalMaterial({
      color: CASES.organophosphate.lungHex,
      roughness: 0.44,
      clearcoat: 0.45,
      emissive: 0x0f172a,
      emissiveIntensity: 0.15,
    });
    const lungL = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 16), lungMat);
    lungL.scale.set(1.45, 0.72, 0.88);
    lungL.position.set(-0.78, 0.21, 0.16);
    const lungR = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 16), lungMat);
    lungR.scale.set(1.45, 0.72, 0.88);
    lungR.position.set(-0.78, 0.21, -0.16);

    const heartMat = new THREE.MeshPhysicalMaterial({
      color: CASES.organophosphate.bloodHex,
      emissive: CASES.organophosphate.bloodHex,
      emissiveIntensity: 0.25,
      roughness: 0.28,
      clearcoat: 0.75,
    });
    const heart = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 16), heartMat);
    heart.scale.set(1.15, 0.85, 0.85);
    heart.position.set(-0.72, 0.22, 0.03);

    const liver = new THREE.Mesh(
      new THREE.SphereGeometry(0.135, 18, 14),
      new THREE.MeshPhysicalMaterial({ color: 0x5c201e, roughness: 0.35, clearcoat: 0.6 })
    );
    liver.scale.set(1.0, 0.62, 1.25);
    liver.position.set(-0.46, 0.2, -0.09);

    const stomachMat = new THREE.MeshPhysicalMaterial({
      color: 0xc08474,
      roughness: 0.4,
      emissive: 0x10b981,
      emissiveIntensity: 0.0,
    });
    const stomach = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 14), stomachMat);
    stomach.scale.set(1.15, 0.65, 0.92);
    stomach.position.set(-0.4, 0.19, 0.1);
    organsGroup.add(lungL, lungR, heart, liver, stomach);

    // =========================================================================
    // POST-MORTEM SIGNS: Livor Pooling Band + Blanching Pressure Disc + Tools
    // =========================================================================
    const livorMat = new THREE.MeshBasicMaterial({
      color: CASES.organophosphate.livorHex,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
    });
    const livorFlank = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.44), livorMat);
    livorFlank.position.set(-0.45, 0.06, -0.42);
    livorFlank.rotation.x = Math.PI * 0.26;
    livorFlank.rotation.y = Math.PI;
    bodyGroup.add(livorFlank);

    // Tactile Blanching Pale Circle + Glass Applicator Disc
    const blanchMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    });
    const blanchDisc = new THREE.Mesh(new THREE.CircleGeometry(0.145, 28), blanchMat);
    blanchDisc.position.set(-0.45, 0.068, -0.435);
    blanchDisc.rotation.y = Math.PI;
    blanchDisc.rotation.x = -Math.PI * 0.26;
    bodyGroup.add(blanchDisc);

    // Digital Algor Mortis Thermometer Probe
    const probeGroup = new THREE.Group();
    const probeShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.78, 12).rotateZ(Math.PI / 2),
      steelMat
    );
    const probeHead = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.12, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.7 })
    );
    probeHead.position.x = 0.48;
    probeGroup.add(probeShaft, probeHead);
    probeGroup.position.set(0.0, 0.56, -1.68);
    scene.add(probeGroup);

    // Toxicology Spectrometer Scan Arc
    const toxScanMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const toxScan = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.14, 32, 1, true), toxScanMat);
    toxScan.position.set(-0.62, 0.36, 0.0);
    toxScan.rotation.z = Math.PI / 2;
    scene.add(toxScan);

    const lblTable = createLabelSprite('AUTOPSY TABLE · FMT', '#38bdf8');
    lblTable.position.set(-0.15, 1.48, 0);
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
      const wantCutaway = cutawayRef.current || curTool === 'tox';

      // Translucent Thoracic/Abdominal Cutaway transition revealing internal organs
      torsoSkinMat.opacity = THREE.MathUtils.damp(torsoSkinMat.opacity, wantCutaway ? 0.24 : 1.0, 5.5, dt);
      torsoSkinMat.depthWrite = torsoSkinMat.opacity > 0.72;
      organsGroup.visible = torsoSkinMat.opacity < 0.96;

      // Update case-specific organ pathology (CO cherry-red vs Drowning hyperinflated waterlogged!)
      lungMat.color.setHex(curCase.lungHex);
      lungL.scale.set(1.45 * curCase.lungInflate, 0.72 * curCase.lungInflate, 0.88 * curCase.lungInflate);
      lungR.scale.set(1.45 * curCase.lungInflate, 0.72 * curCase.lungInflate, 0.88 * curCase.lungInflate);
      heartMat.color.setHex(curCase.bloodHex);
      heartMat.emissive.setHex(curCase.bloodHex);
      stomachMat.emissiveIntensity = curTool === 'tox' ? 0.45 + Math.sin(elapsed * 4.5) * 0.2 : 0.0;

      // Update Pupil Size (pinpoint miosis in Organophosphate Poisoning!)
      pupilL.scale.setScalar(curCase.pupilScale);
      pupilR.scale.setScalar(curCase.pupilScale);

      // Froth oral/nasal secretions (OP & Wet Drowning)
      frothGroup.visible = curCase.frothPresent;
      if (curCase.frothPresent) {
        frothGroup.scale.setScalar(1.0 + Math.sin(elapsed * 2.4) * 0.05);
      }

      // Dependent Livor Mortis color & animated Blanching check
      livorMat.color.setHex(curCase.livorHex);
      const blanchGoal = curTool === 'livor' && !curCase.livorFixed ? 0.88 : 0.0;
      blanchMat.opacity = THREE.MathUtils.damp(blanchMat.opacity, blanchGoal, 6.0, dt);

      // Actual 3D Joint Flexion Resistance animation during Rigor Mortis test!
      if (curTool === 'rigor') {
        const wave = 0.5 + 0.5 * Math.sin(elapsed * 2.2);
        const flexFactor = curCase.rigorScore === 1 ? 0.52 : curCase.rigorScore === 2 ? 0.2 : 0.04;
        const tensionBuzz = curCase.rigorScore === 3 ? Math.sin(elapsed * 28.0) * 0.012 : 0;
        armL.elbow.rotation.z = wave * flexFactor + tensionBuzz;
        legL.knee.rotation.z = -wave * flexFactor * 0.75 - tensionBuzz;
        neckPivot.rotation.z = wave * (curCase.rigorScore === 1 ? 0.08 : 0.02);
        jawPivot.position.y = -0.04 + (curCase.rigorScore === 1 ? wave * 0.018 : 0);
      } else {
        armL.elbow.rotation.z = THREE.MathUtils.damp(armL.elbow.rotation.z, 0.05, 5.0, dt);
        legL.knee.rotation.z = THREE.MathUtils.damp(legL.knee.rotation.z, -0.04, 5.0, dt);
        neckPivot.rotation.z = THREE.MathUtils.damp(neckPivot.rotation.z, 0, 5.0, dt);
        jawPivot.position.y = THREE.MathUtils.damp(jawPivot.position.y, -0.04, 5.0, dt);
      }

      // Digital Temp Probe positioning
      probeGroup.position.x = THREE.MathUtils.damp(probeGroup.position.x, curTool === 'algor' ? 0.72 : 0.0, 5.0, dt);
      probeGroup.position.y = THREE.MathUtils.damp(probeGroup.position.y, curTool === 'algor' ? 0.52 : 0.56, 5.0, dt);
      probeGroup.position.z = THREE.MathUtils.damp(probeGroup.position.z, curTool === 'algor' ? 0.52 : -1.68, 5.0, dt);

      // Toxicology Spectrometer Scan Ring over chest & epigastrium
      if (curTool === 'tox') {
        toxScanMat.opacity = THREE.MathUtils.damp(toxScanMat.opacity, 0.45, 6.0, dt);
        toxScan.position.x = -1.05 + (0.5 + 0.5 * Math.sin(elapsed * 2.0)) * 0.92;
      } else {
        toxScanMat.opacity = THREE.MathUtils.damp(toxScanMat.opacity, 0.0, 6.0, dt);
      }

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
      const disposedSet = new Set<{ dispose: () => void }>([
        envTex,
        steelMaps.map,
        steelMaps.bumpMap,
        steelMaps.roughnessMap,
        skinMaps.map,
        skinMaps.bumpMap,
        skinMaps.roughnessMap,
      ]);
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
      <div className="min-h-[calc(100vh-4rem)] bg-[#070B11] text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md rounded-xl border border-slate-800 bg-[#0C121B] p-6 text-center space-y-2">
          <h1 className="text-lg font-bold">Forensic Lab Unavailable</h1>
          <p className="text-sm text-slate-400">{webglError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-[calc(100vh-4rem)] min-h-[560px] w-full bg-[#070B11] overflow-hidden text-slate-100">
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
              Select the 4 forensic tools below or toggle <span className="text-white font-semibold">Cutaway View</span> to inspect internal organ findings, then submit your report.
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
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[min(1040px,96vw)] w-full pointer-events-none">
        <button
          type="button"
          onClick={() => setHudOpen((v) => !v)}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-[#0B1018]/92 border border-slate-700 text-[11px] font-medium text-slate-300 hover:text-white"
        >
          {hudOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          {hudOpen ? 'Hide Controls' : 'Show Controls'}
        </button>

        {hudOpen && (
          <div className="pointer-events-auto w-full rounded-xl bg-[#0B1018]/95 border border-slate-700/90 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-2xl">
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

            <div className="flex flex-wrap items-center gap-1 border-l border-slate-800 pl-2">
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
              <button
                type="button"
                onClick={() => setCutawayOpen((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                  cutawayOpen
                    ? 'bg-rose-950/70 border-rose-400 text-rose-100'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                Cutaway
              </button>
            </div>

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
