import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Pause, Play, RotateCcw } from 'lucide-react';

type DrugId = 'adrenaline' | 'atropine' | 'propofol' | 'propranolol';
type CameraFocusId = 'overview' | 'beta1' | 'm2' | 'gabaa';

interface DrugProfile {
  id: DrugId;
  name: string;
  classLabel: string;
  targetReceptor: 'beta1' | 'm2' | 'gabaa';
  targetLabel: string;
  actionType: 'Agonist' | 'Competitive Antagonist' | 'Positive Allosteric Modulator';
  channelEffect: string;
  hex: number;
  cssHex: string;
  hrBpm: number;
  pupilMm: number;
  pupilLabel: string;
  neuralPct: number;
  neuralLabel: string;
  mechanism: string;
  clinicalNote: string;
  cameraFocus: CameraFocusId;
}

const DRUG_PROFILES: Record<DrugId, DrugProfile> = {
  adrenaline: {
    id: 'adrenaline',
    name: 'IV Adrenaline',
    classLabel: 'Catecholamine Sympathomimetic',
    targetReceptor: 'beta1',
    targetLabel: 'Beta-1 Adrenergic (Gs)',
    actionType: 'Agonist',
    channelEffect: 'L-type Ca²⁺ Channel Open ↑',
    hex: 0x10b981,
    cssHex: '#10b981',
    hrBpm: 142,
    pupilMm: 5.6,
    pupilLabel: 'Mydriasis',
    neuralPct: 92,
    neuralLabel: 'Sympathetic Surge',
    mechanism:
      'Binds Beta-1 GPCR → activates Gs → ↑ cAMP → opens L-type Ca²⁺ channels in SA node and myocardium for rapid chronotropy & inotropy.',
    clinicalNote: 'First-line life-saving agent in anaphylactic shock & ACLS cardiac arrest.',
    cameraFocus: 'beta1',
  },
  atropine: {
    id: 'atropine',
    name: 'Atropine',
    classLabel: 'Anticholinergic Belladonna Alkaloid',
    targetReceptor: 'm2',
    targetLabel: 'Muscarinic M2 (Gi)',
    actionType: 'Competitive Antagonist',
    channelEffect: 'GIRK K⁺ Channel Blocked',
    hex: 0xf59e0b,
    cssHex: '#f59e0b',
    hrBpm: 118,
    pupilMm: 6.8,
    pupilLabel: 'Dilated',
    neuralPct: 78,
    neuralLabel: 'Vagal Tone Blocked',
    mechanism:
      'Competitively blocks acetylcholine at Muscarinic M2 receptors, halting Gi inhibition and closing GIRK K⁺ channels to accelerate SA/AV nodal firing.',
    clinicalNote: 'Used for symptomatic bradycardia and organophosphate poisoning.',
    cameraFocus: 'm2',
  },
  propofol: {
    id: 'propofol',
    name: 'Propofol',
    classLabel: 'IV General Anesthetic',
    targetReceptor: 'gabaa',
    targetLabel: 'GABA-A Pentamer (Cl⁻)',
    actionType: 'Positive Allosteric Modulator',
    channelEffect: 'Cl⁻ Pore Wide Open ↑',
    hex: 0x06b6d4,
    cssHex: '#06b6d4',
    hrBpm: 58,
    pupilMm: 2.4,
    pupilLabel: 'Constricted',
    neuralPct: 22,
    neuralLabel: 'Cortical Sedation',
    mechanism:
      'Potentiates GABA binding at the pentameric GABA-A ionophore, prolonging Cl⁻ channel opening to hyperpolarize CNS neurons and abolish consciousness.',
    clinicalNote: 'Rapid-onset induction agent; causes dose-dependent hypotension & apnea.',
    cameraFocus: 'gabaa',
  },
  propranolol: {
    id: 'propranolol',
    name: 'Propranolol',
    classLabel: 'Non-Selective Beta-Blocker',
    targetReceptor: 'beta1',
    targetLabel: 'Beta-1 Adrenergic (Gs)',
    actionType: 'Competitive Antagonist',
    channelEffect: 'L-type Ca²⁺ Channel Closed',
    hex: 0xf43f5e,
    cssHex: '#f43f5e',
    hrBpm: 52,
    pupilMm: 3.1,
    pupilLabel: 'Neutral',
    neuralPct: 38,
    neuralLabel: 'Sympathetic Blunted',
    mechanism:
      'Occupies the Beta-1 binding cleft without activating Gs, preventing catecholamines from driving cAMP/Ca²⁺ influx and lowering heart rate & contractility.',
    clinicalNote: 'Avoid in asthma/COPD due to non-selective Beta-2 bronchoconstriction.',
    cameraFocus: 'beta1',
  },
};

const CAMERA_PRESETS: Record<CameraFocusId, { pos: [number, number, number]; target: [number, number, number]; label: string }> = {
  overview: { pos: [0.0, 2.35, 8.2], target: [0.0, -0.35, 0.0], label: 'Vessel Overview' },
  beta1: { pos: [-2.35, 0.85, 4.1], target: [-2.35, -0.75, 0.0], label: 'Beta-1' },
  m2: { pos: [0.0, 0.85, 4.1], target: [0.0, -0.75, 0.0], label: 'Muscarinic M2' },
  gabaa: { pos: [2.35, 0.85, 4.1], target: [2.35, -0.75, 0.0], label: 'GABA-A' },
};

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();

function createBiconcaveRbcGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const R = 0.28;
  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const r = Math.max(0.002, Math.abs(Math.cos(t)) * R);
    const nr = r / R;
    // Evans & Fung classic biconcave discocyte profile
    const halfH =
      0.5 *
      R *
      Math.sqrt(Math.max(0, 1 - nr * nr)) *
      (0.207 + 2.003 * nr * nr - 1.123 * nr * nr * nr * nr);
    const y = Math.sin(t) >= 0 ? halfH : -halfH;
    pts.push(new THREE.Vector2(r, y * 1.15));
  }
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.computeVertexNormals();
  return geo;
}

function buildCompositeGpcrReceptor(
  primaryHex: number,
  pocketHex: number,
  channelHex: number,
  gLabel: 'Gs' | 'Gi'
): {
  group: THREE.Group;
  pocketMat: THREE.MeshStandardMaterial;
  gSubunit: THREE.Group;
  gMat: THREE.MeshStandardMaterial;
  channelPetals: THREE.Mesh[];
  channelCenterWorldOffset: THREE.Vector3;
} {
  const group = new THREE.Group();

  // 7-transmembrane alpha-helix barrel
  const helixGeo = new THREE.CylinderGeometry(0.115, 0.125, 1.05, 14);
  const helixMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    roughness: 0.36,
    metalness: 0.18,
  });
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2;
    const mesh = new THREE.Mesh(helixGeo, helixMat);
    mesh.position.set(Math.cos(angle) * 0.31, -0.05, Math.sin(angle) * 0.31);
    mesh.rotation.z = Math.cos(angle) * 0.08;
    mesh.rotation.x = Math.sin(angle) * 0.08;
    group.add(mesh);
  }

  // Sculpted upper extracellular lock-and-key binding cleft collar
  const collarGeo = new THREE.TorusGeometry(0.32, 0.085, 12, 24);
  collarGeo.rotateX(Math.PI / 2);
  const pocketMat = new THREE.MeshStandardMaterial({
    color: pocketHex,
    emissive: pocketHex,
    emissiveIntensity: 0.25,
    roughness: 0.24,
    metalness: 0.35,
  });
  const collar = new THREE.Mesh(collarGeo, pocketMat);
  collar.position.y = 0.48;
  group.add(collar);

  // Inner receptor floor / lock sensor pad
  const padGeo = new THREE.CylinderGeometry(0.24, 0.22, 0.08, 20);
  const pad = new THREE.Mesh(padGeo, pocketMat);
  pad.position.y = 0.34;
  group.add(pad);

  // Intracellular G-protein trimer complex (Gs or Gi)
  const gSubunit = new THREE.Group();
  gSubunit.position.set(0, -0.82, 0);
  const gMat = new THREE.MeshStandardMaterial({
    color: gLabel === 'Gs' ? 0x34d399 : 0x818cf8,
    emissive: gLabel === 'Gs' ? 0x059669 : 0x4f46e5,
    emissiveIntensity: 0.2,
    roughness: 0.32,
    metalness: 0.25,
  });
  const alpha = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 18), gMat);
  alpha.scale.set(1.2, 0.85, 1.0);
  const beta = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 16), helixMat);
  beta.position.set(0.24, -0.05, 0.14);
  const gamma = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 14), helixMat);
  gamma.position.set(-0.22, -0.08, 0.12);
  gSubunit.add(alpha, beta, gamma);
  group.add(gSubunit);

  // Adjacent Voltage/Ligand-Gated Ion Channel (Ca2+ for Beta-1, GIRK K+ for M2)
  const channelGroup = new THREE.Group();
  const channelCenterWorldOffset = new THREE.Vector3(0.88, 0, 0.1);
  channelGroup.position.copy(channelCenterWorldOffset);

  const channelMat = new THREE.MeshStandardMaterial({
    color: channelHex,
    emissive: channelHex,
    emissiveIntensity: 0.22,
    roughness: 0.28,
    metalness: 0.48,
  });
  const petalGeo = new THREE.CapsuleGeometry(0.085, 0.72, 6, 12);
  const channelPetals: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const petal = new THREE.Mesh(petalGeo, channelMat);
    petal.userData.baseAngle = a;
    petal.position.set(Math.cos(a) * 0.14, -0.05, Math.sin(a) * 0.14);
    channelGroup.add(petal);
    channelPetals.push(petal);
  }
  const ringTop = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.04, 10, 24).rotateX(Math.PI / 2),
    channelMat
  );
  ringTop.position.y = 0.34;
  channelGroup.add(ringTop);
  group.add(channelGroup);

  return { group, pocketMat, gSubunit, gMat, channelPetals, channelCenterWorldOffset };
}

function buildPentamericGabaReceptor(): {
  group: THREE.Group;
  pocketMat: THREE.MeshStandardMaterial;
  subunits: THREE.Mesh[];
  channelCenterWorldOffset: THREE.Vector3;
} {
  const group = new THREE.Group();
  const subunitMat = new THREE.MeshStandardMaterial({
    color: 0x164e63,
    roughness: 0.34,
    metalness: 0.28,
  });
  const pocketMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.25,
    roughness: 0.22,
    metalness: 0.36,
  });

  const subunits: THREE.Mesh[] = [];
  const staveGeo = new THREE.CapsuleGeometry(0.14, 0.92, 8, 14);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const mesh = new THREE.Mesh(staveGeo, i % 2 === 0 ? subunitMat : pocketMat);
    mesh.userData.baseAngle = a;
    mesh.position.set(Math.cos(a) * 0.28, -0.02, Math.sin(a) * 0.28);
    group.add(mesh);
    subunits.push(mesh);
  }

  // Extracellular ligand collar
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.36, 0.075, 12, 28).rotateX(Math.PI / 2),
    pocketMat
  );
  collar.position.y = 0.48;
  group.add(collar);

  return {
    group,
    pocketMat,
    subunits,
    channelCenterWorldOffset: new THREE.Vector3(0, 0, 0),
  };
}

function buildDrugMoleculeMesh(hex: number): THREE.Group {
  const g = new THREE.Group();
  const coreMat = new THREE.MeshStandardMaterial({
    color: hex,
    emissive: hex,
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.3,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: hex,
    emissiveIntensity: 0.4,
    roughness: 0.25,
    metalness: 0.5,
  });
  // Aromatic ring + side functional atoms for distinctive drug silhouette
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.028, 8, 16), ringMat);
  g.add(ring);
  const a1 = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 12), coreMat);
  a1.position.set(0.15, 0.05, 0);
  const a2 = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), coreMat);
  a2.position.set(-0.14, -0.06, 0.04);
  const a3 = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), coreMat);
  a3.position.set(0.0, 0.14, -0.05);
  g.add(a1, a2, a3);
  return g;
}

function createReceptorLabelSprite(title: string, subtitle: string, accentHex: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 88;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(6, 9, 15, 0.8)';
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2.5;
    const r = 12;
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

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 26px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(title, canvas.width / 2, 30);
    ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = accentHex;
    ctx.fillText(subtitle, canvas.width / 2, 60);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.68, 0.46, 1);
  sprite.renderOrder = 6;
  return sprite;
}

export const BioFlow3DView: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [selectedDrug, setSelectedDrug] = useState<DrugId>('adrenaline');
  const [cameraFocus, setCameraFocus] = useState<CameraFocusId>('overview');
  const [isPlaying, setIsPlaying] = useState(true);
  const [hudOpen, setHudOpen] = useState(true);
  const [dockedCount, setDockedCount] = useState(0);
  const [webglError, setWebglError] = useState<string | null>(null);

  const drugRef = useRef<DrugId>(selectedDrug);
  drugRef.current = selectedDrug;
  const playRef = useRef(isPlaying);
  playRef.current = isPlaying;
  const camTransitionRef = useRef(false);
  const resetSignalRef = useRef(0);

  const activeDrug = DRUG_PROFILES[selectedDrug];

  const handlePickDrug = (id: DrugId) => {
    setSelectedDrug(id);
    const focusId = DRUG_PROFILES[id].cameraFocus;
    setCameraFocus(focusId);
    const p = CAMERA_PRESETS[focusId];
    _camGoalPos.set(...p.pos);
    _camGoalTarget.set(...p.target);
    camTransitionRef.current = true;
  };

  const handleFocusPreset = (id: CameraFocusId) => {
    setCameraFocus(id);
    const p = CAMERA_PRESETS[id];
    _camGoalPos.set(...p.pos);
    _camGoalTarget.set(...p.target);
    camTransitionRef.current = true;
  };

  const handleReset = () => {
    resetSignalRef.current += 1;
    handleFocusPreset('overview');
  };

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
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(Math.max(container.clientWidth, 1), Math.max(container.clientHeight, 1));
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x06090f);
    scene.fog = new THREE.FogExp2(0x06090f, 0.048);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      42,
      Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
      0.1,
      60
    );
    camera.position.set(...CAMERA_PRESETS.overview.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.overview.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.1;
    controls.maxDistance = 14.0;
    controls.maxPolarAngle = Math.PI * 0.88;
    controls.update();

    const stopCamAnim = () => {
      camTransitionRef.current = false;
    };
    controls.addEventListener('start', stopCamAnim);

    // Three-point warm/cool studio rig
    const hemi = new THREE.HemisphereLight(0xcbe8ff, 0x1a090d, 0.85);
    const key = new THREE.DirectionalLight(0xfff1e6, 2.0);
    key.position.set(4.5, 6.2, 5.0);
    const fill = new THREE.DirectionalLight(0x38bdf8, 0.9);
    fill.position.set(-5.0, 2.2, 3.0);
    const rim = new THREE.DirectionalLight(0xf43f5e, 1.0);
    rim.position.set(0.0, 3.0, -5.5);
    scene.add(hemi, key, fill, rim);

    const disposables: Array<{ dispose: () => void }> = [envTex];
    const track = <T extends { dispose: () => void }>(res: T): T => {
      disposables.push(res);
      return res;
    };

    // Cutaway Endothelial Blood Vessel Arch overhead
    const vesselGeo = track(new THREE.CylinderGeometry(3.45, 3.45, 13.0, 40, 1, true, 0, Math.PI));
    vesselGeo.rotateZ(Math.PI / 2);
    vesselGeo.rotateX(Math.PI);
    const vesselMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x7f1d1d,
        roughness: 0.42,
        metalness: 0.05,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const vesselWall = new THREE.Mesh(vesselGeo, vesselMat);
    vesselWall.position.set(0, 1.05, -0.35);
    vesselWall.renderOrder = 2;
    scene.add(vesselWall);

    // Phospholipid Bilayer Membrane Plane (Instanced hydrophilic heads + hydrophobic tails)
    const MEMBRANE_Y = -1.05;
    const cols = 22;
    const rows = 9;
    const lipidCount = cols * rows * 2;
    const headGeo = track(new THREE.SphereGeometry(0.115, 10, 10));
    const headMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xd9a05b,
        roughness: 0.55,
        metalness: 0.08,
      })
    );
    const lipidHeads = new THREE.InstancedMesh(headGeo, headMat, lipidCount);

    const tailGeo = track(new THREE.CylinderGeometry(0.022, 0.022, 0.38, 6));
    const tailMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x5c4630,
        roughness: 0.72,
        metalness: 0.02,
      })
    );
    const lipidTails = new THREE.InstancedMesh(tailGeo, tailMat, lipidCount);

    let lIdx = 0;
    const colorTmp = new THREE.Color();
    for (let cx = 0; cx < cols; cx++) {
      for (let rz = 0; rz < rows; rz++) {
        const px = -4.8 + (cx / (cols - 1)) * 9.6;
        const pz = -2.2 + (rz / (rows - 1)) * 4.4;
        // Carve gentle spaces around the 3 receptor barrels
        const nearB1 = Math.hypot(px - -2.35, pz) < 0.72 || Math.hypot(px - -1.47, pz - 0.1) < 0.42;
        const nearM2 = Math.hypot(px - 0.0, pz) < 0.72 || Math.hypot(px - 0.88, pz - 0.1) < 0.42;
        const nearGaba = Math.hypot(px - 2.35, pz) < 0.72;
        const hideScale = nearB1 || nearM2 || nearGaba ? 0.001 : 1.0;

        for (let leaflet = 0; leaflet < 2; leaflet++) {
          const sign = leaflet === 0 ? 1 : -1;
          const jitter = Math.sin(cx * 2.1 + rz * 1.7 + leaflet) * 0.04;
          _vecA.set(px, MEMBRANE_Y + sign * 0.36 + jitter, pz);
          _quat.identity();
          _scale.setScalar(hideScale);
          _mat4.compose(_vecA, _quat, _scale);
          lipidHeads.setMatrixAt(lIdx, _mat4);
          colorTmp.setHex(leaflet === 0 ? 0xe5b16c : 0xb37f45);
          lipidHeads.setColorAt(lIdx, colorTmp);

          _vecA.set(px, MEMBRANE_Y + sign * 0.16 + jitter * 0.5, pz);
          _mat4.compose(_vecA, _quat, _scale);
          lipidTails.setMatrixAt(lIdx, _mat4);
          lIdx += 1;
        }
      }
    }
    lipidHeads.instanceMatrix.needsUpdate = true;
    lipidTails.instanceMatrix.needsUpdate = true;
    if (lipidHeads.instanceColor) lipidHeads.instanceColor.needsUpdate = true;
    lipidHeads.computeBoundingSphere();
    lipidTails.computeBoundingSphere();
    scene.add(lipidHeads, lipidTails);

    // Build 3 Composite Lock-and-Key Membrane Receptors
    const beta1 = buildCompositeGpcrReceptor(0x1f6b52, 0x10b981, 0x34d399, 'Gs');
    beta1.group.position.set(-2.35, MEMBRANE_Y, 0);
    scene.add(beta1.group);

    const m2 = buildCompositeGpcrReceptor(0x78350f, 0xf59e0b, 0xfbbf24, 'Gi');
    m2.group.position.set(0.0, MEMBRANE_Y, 0);
    scene.add(m2.group);

    const gabaa = buildPentamericGabaReceptor();
    gabaa.group.position.set(2.35, MEMBRANE_Y, 0);
    scene.add(gabaa.group);

    const receptorWorldDockPos: Record<'beta1' | 'm2' | 'gabaa', THREE.Vector3> = {
      beta1: new THREE.Vector3(-2.35, MEMBRANE_Y + 0.62, 0),
      m2: new THREE.Vector3(0.0, MEMBRANE_Y + 0.62, 0),
      gabaa: new THREE.Vector3(2.35, MEMBRANE_Y + 0.62, 0),
    };

    // Crisp 3D Receptor & Channel Labels
    const lblBeta1 = createReceptorLabelSprite('Beta-1 (Gs)', 'L-type Ca²⁺ Channel', '#10b981');
    lblBeta1.position.set(-2.0, MEMBRANE_Y + 1.38, 0.15);
    const lblM2 = createReceptorLabelSprite('Muscarinic M2', 'GIRK K⁺ Channel', '#f59e0b');
    lblM2.position.set(0.32, MEMBRANE_Y + 1.38, 0.15);
    const lblGaba = createReceptorLabelSprite('GABA-A', 'Cl⁻ Ionophore', '#06b6d4');
    lblGaba.position.set(2.35, MEMBRANE_Y + 1.38, 0.15);
    scene.add(lblBeta1, lblM2, lblGaba);

    // Pulsing Biconcave Red Blood Cells flowing through the vessel lumen
    const RBC_COUNT = 26;
    const rbcGeo = track(createBiconcaveRbcGeometry());
    const rbcMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xc81e3a,
        roughness: 0.38,
        metalness: 0.02,
        clearcoat: 0.4,
      })
    );
    const rbcInst = new THREE.InstancedMesh(rbcGeo, rbcMat, RBC_COUNT);
    rbcInst.frustumCulled = false;
    scene.add(rbcInst);

    const rbcData = Array.from({ length: RBC_COUNT }, (_, i) => ({
      x: -6.5 + (i / RBC_COUNT) * 13.0,
      y: 0.75 + Math.random() * 1.95,
      z: -1.4 + Math.random() * 2.4,
      speed: 1.05 + Math.random() * 0.75,
      rx: Math.random() * Math.PI * 2,
      ry: Math.random() * Math.PI * 2,
      vrx: (Math.random() - 0.5) * 1.4,
      vry: (Math.random() - 0.5) * 1.2,
      scale: 0.85 + Math.random() * 0.32,
    }));

    // Glowing Drug Molecules (8 animated molecules that flow & dock into active target receptor)
    const MOL_COUNT = 8;
    const molecules = Array.from({ length: MOL_COUNT }, (_, i) => {
      const group = buildDrugMoleculeMesh(DRUG_PROFILES.adrenaline.hex);
      scene.add(group);
      return {
        group,
        phase: i / MOL_COUNT,
        x: -5.5 + i * 1.4,
        y: 0.9 + (i % 3) * 0.55,
        z: -0.4 + ((i % 2) * 0.8),
        docked: false,
        dockTimer: 0,
        spin: Math.random() * Math.PI * 2,
      };
    });

    // Live Ion Stream Particles (Ca2+ / K+ / Cl-) pouring through open channels
    const ION_COUNT = 42;
    const ionGeo = track(new THREE.SphereGeometry(0.055, 8, 8));
    const ionMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
      })
    );
    const ionInst = new THREE.InstancedMesh(ionGeo, ionMat, ION_COUNT);
    ionInst.frustumCulled = false;
    scene.add(ionInst);

    const ionData = Array.from({ length: ION_COUNT }, (_, i) => ({
      t: i / ION_COUNT,
      angle: Math.random() * Math.PI * 2,
      rad: Math.random() * 0.08,
      channel: (i % 3) as 0 | 1 | 2,
    }));

    let lastDrugSeen: DrugId = drugRef.current;
    let lastResetSeen = resetSignalRef.current;
    let lastReportedDocked = -1;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let disposed = false;

    const refreshMoleculeColors = (hex: number) => {
      molecules.forEach((m) => {
        m.group.traverse((child) => {
          if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
            child.material.emissive.setHex(hex);
            if (child.geometry instanceof THREE.SphereGeometry) {
              child.material.color.setHex(hex);
            }
          }
        });
      });
    };

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const curDrugId = drugRef.current;
      const profile = DRUG_PROFILES[curDrugId];

      if (curDrugId !== lastDrugSeen || resetSignalRef.current !== lastResetSeen) {
        lastDrugSeen = curDrugId;
        lastResetSeen = resetSignalRef.current;
        refreshMoleculeColors(profile.hex);
        molecules.forEach((m, i) => {
          m.docked = false;
          m.dockTimer = 0;
          m.x = -5.4 + i * 1.15;
          m.y = 0.65 + (i % 3) * 0.55;
        });
      }

      if (playRef.current) {
        elapsed += dt;
      }

      const flowFactor = playRef.current ? profile.hrBpm / 75 : 0;
      const heartPulse = 1.0 + Math.sin(elapsed * (profile.hrBpm / 60) * Math.PI * 2) * 0.045;

      // Update pulsing RBCs flowing through vessel lumen
      for (let i = 0; i < RBC_COUNT; i++) {
        const r = rbcData[i];
        r.x += dt * r.speed * flowFactor;
        if (r.x > 6.6) r.x = -6.6;
        r.rx += dt * r.vrx * Math.max(0.15, flowFactor * 0.6);
        r.ry += dt * r.vry * Math.max(0.15, flowFactor * 0.6);
        _vecA.set(r.x, r.y + Math.sin(elapsed * 1.6 + i) * 0.05, r.z);
        _euler.set(r.rx, r.ry, 0);
        _quat.setFromEuler(_euler);
        _scale.setScalar(r.scale * heartPulse);
        _mat4.compose(_vecA, _quat, _scale);
        rbcInst.setMatrixAt(i, _mat4);
      }
      rbcInst.instanceMatrix.needsUpdate = true;

      // Animate Drug Molecules flowing and docking into active lock-and-key receptor
      const dockPos = receptorWorldDockPos[profile.targetReceptor];
      let dockedNow = 0;
      molecules.forEach((m, i) => {
        if (playRef.current) {
          m.spin += dt * 1.8;
          const shouldBeDocker = i < 3;
          if (shouldBeDocker) {
            if (!m.docked) {
              const targetX = dockPos.x + (i - 1) * 0.14;
              const targetY = dockPos.y + (i === 1 ? 0.0 : 0.18);
              const targetZ = dockPos.z + (i - 1) * 0.08;
              m.x = THREE.MathUtils.damp(m.x, targetX, 2.2, dt);
              m.y = THREE.MathUtils.damp(m.y, targetY, 2.2, dt);
              m.z = THREE.MathUtils.damp(m.z, targetZ, 2.2, dt);
              if (Math.hypot(m.x - targetX, m.y - targetY, m.z - targetZ) < 0.12) {
                m.docked = true;
              }
            } else {
              m.dockTimer += dt;
              m.y = dockPos.y + (i === 1 ? 0.0 : 0.18) + Math.sin(elapsed * 4 + i) * 0.025;
              if (m.dockTimer > 7.5) {
                m.docked = false;
                m.dockTimer = 0;
                m.x = -5.5;
                m.y = 1.0 + (i % 2) * 0.5;
              }
            }
            if (m.docked) dockedNow += 1;
          } else {
            m.x += dt * 1.45 * Math.max(0.4, flowFactor);
            if (m.x > 6.2) m.x = -6.2;
            m.y = 0.55 + (i % 3) * 0.45 + Math.sin(elapsed * 2.1 + i) * 0.16;
          }
        }
        m.group.position.set(m.x, m.y, m.z);
        m.group.rotation.set(m.spin * 0.6, m.spin, 0);
      });

      if (dockedNow !== lastReportedDocked) {
        lastReportedDocked = dockedNow;
        setDockedCount(dockedNow);
      }

      // Animate Receptor Pockets, G-Proteins & Ion Channels based on active drug mechanism
      const b1Open = curDrugId === 'adrenaline' ? 1.0 : curDrugId === 'propranolol' ? 0.0 : 0.25;
      const m2Blocked = curDrugId === 'atropine';
      const gabaOpen = curDrugId === 'propofol' ? 1.0 : 0.15;

      beta1.pocketMat.emissiveIntensity = curDrugId === 'adrenaline' ? 0.95 : curDrugId === 'propranolol' ? 0.65 : 0.2;
      beta1.pocketMat.emissive.setHex(curDrugId === 'propranolol' ? 0xf43f5e : 0x10b981);
      beta1.gSubunit.position.y = THREE.MathUtils.damp(
        beta1.gSubunit.position.y,
        curDrugId === 'adrenaline' ? -1.04 : -0.82,
        4.0,
        dt
      );
      beta1.gMat.emissiveIntensity = curDrugId === 'adrenaline' ? 0.95 : 0.15;
      beta1.channelPetals.forEach((p) => {
        const a = p.userData.baseAngle as number;
        const r = THREE.MathUtils.damp(Math.hypot(p.position.x, p.position.z), 0.13 + b1Open * 0.13, 4.5, dt);
        p.position.set(Math.cos(a) * r, -0.05, Math.sin(a) * r);
      });

      m2.pocketMat.emissiveIntensity = m2Blocked ? 0.95 : 0.22;
      m2.gSubunit.position.y = THREE.MathUtils.damp(
        m2.gSubunit.position.y,
        m2Blocked ? -0.78 : -0.92,
        4.0,
        dt
      );
      m2.channelPetals.forEach((p) => {
        const a = p.userData.baseAngle as number;
        const targetR = m2Blocked ? 0.11 : 0.21;
        const r = THREE.MathUtils.damp(Math.hypot(p.position.x, p.position.z), targetR, 4.5, dt);
        p.position.set(Math.cos(a) * r, -0.05, Math.sin(a) * r);
      });

      gabaa.pocketMat.emissiveIntensity = curDrugId === 'propofol' ? 1.15 : 0.2;
      gabaa.subunits.forEach((s) => {
        const a = s.userData.baseAngle as number;
        const targetR = 0.25 + gabaOpen * 0.14;
        const r = THREE.MathUtils.damp(Math.hypot(s.position.x, s.position.z), targetR, 4.2, dt);
        s.position.set(Math.cos(a) * r, -0.02, Math.sin(a) * r);
        s.rotation.y = gabaOpen * 0.25;
      });

      // Animate Glowing Ion Streams pouring through active open channels
      const cBetaPos = _vecB.set(-2.35 + 0.88, MEMBRANE_Y, 0.1);
      for (let i = 0; i < ION_COUNT; i++) {
        const ion = ionData[i];
        const ch = ion.channel;
        let activeSpeed = 0.12;
        let cx = cBetaPos.x;
        let cz = cBetaPos.z;
        let ionHex = 0x34d399;

        if (ch === 0) {
          activeSpeed = curDrugId === 'adrenaline' ? 1.15 : curDrugId === 'propranolol' ? 0.0 : 0.15;
          cx = -2.35 + 0.88;
          cz = 0.1;
          ionHex = 0x34d399;
        } else if (ch === 1) {
          activeSpeed = m2Blocked ? 0.0 : 0.28;
          cx = 0.0 + 0.88;
          cz = 0.1;
          ionHex = 0xfbbf24;
        } else {
          activeSpeed = curDrugId === 'propofol' ? 1.35 : 0.12;
          cx = 2.35;
          cz = 0.0;
          ionHex = 0x22d3ee;
        }

        if (playRef.current && activeSpeed > 0.02) {
          ion.t = (ion.t + dt * activeSpeed) % 1;
        }
        const py = MEMBRANE_Y + 0.52 - ion.t * 2.15;
        const spread = ion.t > 0.65 ? (ion.t - 0.65) * 0.85 : 0.02;
        _vecA.set(cx + Math.cos(ion.angle) * (ion.rad + spread), py, cz + Math.sin(ion.angle) * (ion.rad + spread));
        _quat.identity();
        _scale.setScalar(activeSpeed > 0.02 ? 1.0 - ion.t * 0.3 : 0.001);
        _mat4.compose(_vecA, _quat, _scale);
        ionInst.setMatrixAt(i, _mat4);
        colorTmp.setHex(ionHex);
        ionInst.setColorAt(i, colorTmp);
      }
      ionInst.instanceMatrix.needsUpdate = true;
      if (ionInst.instanceColor) ionInst.instanceColor.needsUpdate = true;

      if (camTransitionRef.current) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoalPos.x, 5.2, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoalPos.y, 5.2, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoalPos.z, 5.2, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _camGoalTarget.x, 5.2, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _camGoalTarget.y, 5.2, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _camGoalTarget.z, 5.2, dt);
        if (
          camera.position.distanceTo(_camGoalPos) < 0.02 &&
          controls.target.distanceTo(_camGoalTarget) < 0.02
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
      const disposedSet = new Set<{ dispose: () => void }>(disposables);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh || obj instanceof THREE.Sprite) {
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
      <div className="min-h-[calc(100vh-4rem)] bg-[#06090F] text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md rounded-xl border border-slate-800 bg-[#0C121B] p-6 text-center space-y-2">
          <h1 className="text-lg font-bold">Bio-Flow 3D Unavailable</h1>
          <p className="text-sm text-slate-400">{webglError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-[calc(100vh-4rem)] min-h-[540px] w-full bg-[#06090F] overflow-hidden text-slate-100">
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Top Precision Telemetry Ribbon (non-occluding, no backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-10 flex flex-wrap items-start justify-between gap-3">
        <div className="pointer-events-auto rounded-xl bg-[#0A0F18]/92 border border-slate-800 px-4 py-2.5 max-w-md">
          <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
            <span>Bio-Flow 3D</span>
            <span aria-hidden="true">·</span>
            <span style={{ color: activeDrug.cssHex }}>{activeDrug.actionType}</span>
          </div>
          <h1 className="text-sm sm:text-base font-bold text-white mt-0.5">
            {activeDrug.name} → {activeDrug.targetLabel}
          </h1>
          <p className="text-[11px] text-slate-300 leading-snug mt-1">
            {activeDrug.mechanism}
          </p>
        </div>

        {/* Live Physiological Telemetry */}
        <div className="pointer-events-auto rounded-xl bg-[#0A0F18]/92 border border-slate-800 px-4 py-2.5 flex items-center gap-5 font-mono tabular-nums">
          <div>
            <div className="text-[10px] text-slate-400">HEART RATE</div>
            <div className="text-lg font-bold" style={{ color: activeDrug.cssHex }}>
              {activeDrug.hrBpm} <span className="text-[11px] text-slate-400">BPM</span>
            </div>
          </div>
          <div className="h-7 w-px bg-slate-800" />
          <div>
            <div className="text-[10px] text-slate-400">PUPIL</div>
            <div className="text-lg font-bold text-white">
              {activeDrug.pupilMm.toFixed(1)} <span className="text-[11px] text-slate-400">mm</span>
            </div>
            <div className="text-[10px] text-slate-400 leading-none">{activeDrug.pupilLabel}</div>
          </div>
          <div className="h-7 w-px bg-slate-800 hidden sm:block" />
          <div className="hidden sm:block">
            <div className="text-[10px] text-slate-400">NEURAL DRIVE</div>
            <div className="text-lg font-bold text-cyan-300">{activeDrug.neuralPct}%</div>
            <div className="text-[10px] text-slate-400 leading-none">{activeDrug.channelEffect}</div>
          </div>
          <div className="h-7 w-px bg-slate-800 hidden md:block" />
          <div className="hidden md:block">
            <div className="text-[10px] text-slate-400">DOCKED</div>
            <div className="text-lg font-bold text-emerald-300">{dockedCount}/3</div>
          </div>
        </div>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[min(940px,94vw)] w-full pointer-events-none">
        <button
          type="button"
          onClick={() => setHudOpen((v) => !v)}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-[#0A0F18]/92 border border-slate-700 text-[11px] font-medium text-slate-300 hover:text-white"
        >
          {hudOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          {hudOpen ? 'Hide Controls' : 'Show Controls'}
        </button>

        {hudOpen && (
          <div className="pointer-events-auto w-full rounded-xl bg-[#0A0F18]/95 border border-slate-700/90 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-2xl">
            {/* Drug Selector */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(Object.keys(DRUG_PROFILES) as DrugId[]).map((id) => {
                const d = DRUG_PROFILES[id];
                const active = id === selectedDrug;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handlePickDrug(id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-800 text-white'
                        : 'bg-transparent border-slate-800 text-slate-400 hover:text-white hover:border-slate-600'
                    }`}
                    style={active ? { borderColor: d.cssHex } : undefined}
                  >
                    {d.name}
                  </button>
                );
              })}
            </div>

            {/* Camera Receptor Focus */}
            <div className="flex items-center gap-1 border-l border-slate-800 pl-2.5">
              {(Object.keys(CAMERA_PRESETS) as CameraFocusId[]).map((fid) => (
                <button
                  key={fid}
                  type="button"
                  onClick={() => handleFocusPreset(fid)}
                  className={`px-2 py-1 rounded text-[11px] font-mono whitespace-nowrap ${
                    cameraFocus === fid
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {CAMERA_PRESETS[fid].label}
                </button>
              ))}
            </div>

            {/* Playback Controls */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsPlaying((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-medium text-white whitespace-nowrap"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? 'Pause' : 'Flow'}
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300"
                title="Reset camera and molecule positions"
                aria-label="Reset camera and molecule positions"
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
