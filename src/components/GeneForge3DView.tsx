import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Pause, Play, RotateCcw } from 'lucide-react';

type GeneMode = 'hba' | 'hbs' | 'trisomy21' | 'philadelphia';

interface GeneModeSpec {
  id: GeneMode;
  shortLabel: string;
  title: string;
  category: string;
  badgeText: string;
  accentHex: string;
  isPathology: boolean;
  codonOrKaryotype: string;
  proteinOrEffect: string;
  examPearl: string;
  summary: string;
  camPos: [number, number, number];
  camTarget: [number, number, number];
}

const GENE_MODES: Record<GeneMode, GeneModeSpec> = {
  hba: {
    id: 'hba',
    shortLabel: 'Normal HbA (GAG)',
    title: 'Normal Adult Hemoglobin (HbA · β-Globin)',
    category: 'Point Mutation Lab',
    badgeText: 'Wild-Type β6 Glu',
    accentHex: '#10b981',
    isPathology: false,
    codonOrKaryotype: 'GAG → Glutamic Acid',
    proteinOrEffect: 'Hydrophilic · Flexible Biconcave RBCs',
    examPearl:
      'Normal HbA (α2β2) accounts for ~97% of adult hemoglobin. Polar glutamate at position 6 prevents β-chain aggregation.',
    summary:
      'Intact DNA double helix on chromosome 11p15.5 codes for Glutamic acid at codon 6, keeping hemoglobin soluble and red blood cells smoothly biconcave.',
    camPos: [0.0, 0.7, 9.2],
    camTarget: [0.0, 0.0, 0.0],
  },
  hbs: {
    id: 'hbs',
    shortLabel: 'Sickle-Cell (GTG)',
    title: 'Sickle-Cell Point Mutation (HbS · Missense)',
    category: 'Point Mutation Lab',
    badgeText: 'β6 Glu → Val',
    accentHex: '#f43f5e',
    isPathology: true,
    codonOrKaryotype: 'GTG → Valine (A→T)',
    proteinOrEffect: 'Hydrophobic Polymer · Crescent Sickle RBCs',
    examPearl:
      'Single-base transversion (A→T) replaces polar Glutamate with nonpolar Valine. Deoxygenated HbS forms rigid polymers causing vaso-occlusive crises, dactylitis & autosplenectomy (Howell–Jolly bodies).',
    summary:
      'Watch codon 6 flip from GAG to GTG: hydrophobic Valine triggers deoxy-HbS polymerization, distorting flexible biconcave discs into rigid crescent sickle cells.',
    camPos: [0.0, 0.7, 9.2],
    camTarget: [0.0, 0.0, 0.0],
  },
  trisomy21: {
    id: 'trisomy21',
    shortLabel: 'Trisomy 21',
    title: 'Down Syndrome (47,XX,+21)',
    category: '3D Karyotype Lab',
    badgeText: 'Nondisjunction (+21)',
    accentHex: '#f59e0b',
    isPathology: true,
    codonOrKaryotype: '47, XX/XY, +21',
    proteinOrEffect: 'Extra Copy of Chr 21 (Meiotic Nondisjunction)',
    examPearl:
      '95% due to maternal meiosis I nondisjunction. High-yield associations: Endocardial cushion defect (AVSD), Duodenal atresia ("double bubble"), Brushfield spots, ALL/AML-M7 risk & early Alzheimer’s (APP gene).',
    summary:
      'Instead of a normal disomic pair of chromosome 21 homologues, three copies segregate into the zygote—amplifying gene dosage on 21q22.',
    camPos: [0.0, 0.3, 8.6],
    camTarget: [0.0, 0.0, 0.0],
  },
  philadelphia: {
    id: 'philadelphia',
    shortLabel: 'Philadelphia t(9;22)',
    title: 'Philadelphia Chromosome · CML',
    category: 'Translocation Lab',
    badgeText: 't(9;22)(q34;q11)',
    accentHex: '#38bdf8',
    isPathology: true,
    codonOrKaryotype: 'BCR–ABL1 Fusion Gene',
    proteinOrEffect: 'Constitutive Tyrosine Kinase (p210)',
    examPearl:
      'Reciprocal translocation fuses BCR (Chr 22) with ABL1 (Chr 9), creating a shortened derivative Chr 22 (Philadelphia chromosome). Treat with Imatinib (BCR-ABL tyrosine kinase inhibitor). Low LAP score distinguishes CML from leukemoid reaction.',
    summary:
      'Long-arm tips break off Chromosomes 9 and 22 and swap reciprocally, forming the chimeric BCR–ABL1 oncogene driving uncontrolled myeloid proliferation.',
    camPos: [0.0, 0.35, 8.8],
    camTarget: [0.0, 0.0, 0.0],
  },
};

function createLabelSprite(title: string, subtitle: string, accentHex: string, widthPx = 300): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = 84;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(6, 9, 15, 0.84)';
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
    ctx.font = 'bold 24px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(title, canvas.width / 2, 30);
    ctx.font = '600 17px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = accentHex;
    ctx.fillText(subtitle, canvas.width / 2, 58);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set((widthPx / 300) * 1.9, 0.53, 1);
  sprite.renderOrder = 6;
  return sprite;
}

function createBandingTexture(baseHex: string, bandHex: string, highlightBand?: { yStart: number; yEnd: number; color: string }): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Classic G-banding dark horizontal stripes
    const stripes = [
      [18, 22], [58, 16], [92, 24], [142, 18], [178, 28], [220, 14],
    ];
    ctx.fillStyle = bandHex;
    for (const [y, h] of stripes) {
      ctx.fillRect(0, y, canvas.width, h);
    }
    if (highlightBand) {
      ctx.fillStyle = highlightBand.color;
      ctx.fillRect(0, highlightBand.yStart * 256, canvas.width, (highlightBand.yEnd - highlightBand.yStart) * 256);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChromatidArm(
  length: number,
  radius: number,
  tex: THREE.CanvasTexture,
  emissiveHex = 0x000000,
  emissiveIntensity = 0.0
): THREE.Mesh {
  const geo = new THREE.CapsuleGeometry(radius, length, 8, 18);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.42,
    metalness: 0.14,
    emissive: emissiveHex,
    emissiveIntensity,
  });
  return new THREE.Mesh(geo, mat);
}

function buildXChromosome(
  pLen: number,
  qLen: number,
  radius: number,
  tex: THREE.CanvasTexture,
  centromereHex: number
): THREE.Group {
  const g = new THREE.Group();
  const splay = 0.22;
  const offset = radius * 1.15;

  // Left & Right p-arms (top, short)
  for (const side of [-1, 1]) {
    const pArm = createChromatidArm(pLen, radius, tex);
    pArm.position.set(side * (offset * 0.85 + Math.sin(splay) * pLen * 0.35), pLen * 0.5 + radius * 0.7, 0);
    pArm.rotation.z = -side * splay;
    g.add(pArm);

    const qArm = createChromatidArm(qLen, radius, tex);
    qArm.position.set(side * (offset * 0.85 + Math.sin(splay) * qLen * 0.35), -(qLen * 0.5 + radius * 0.7), 0);
    qArm.rotation.z = side * splay;
    g.add(qArm);
  }

  // Glowing Centromere Kinetochore Ring
  const cen = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.12, 16, 16),
    new THREE.MeshStandardMaterial({
      color: centromereHex,
      emissive: centromereHex,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.4,
    })
  );
  cen.scale.set(1.5, 0.75, 1.0);
  g.add(cen);

  return g;
}

/** Creates a sphere-derived RBC with morphTargets: [0] = biconcave disc, [1] = crescent sickle cell. */
function createMorphableRbcGeometry(): THREE.BufferGeometry {
  const baseGeo = new THREE.SphereGeometry(0.42, 24, 18);
  const posAttr = baseGeo.attributes.position as THREE.BufferAttribute;
  const count = posAttr.count;

  const discPositions = new Float32Array(count * 3);
  const sicklePositions = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const sx = posAttr.getX(i);
    const sy = posAttr.getY(i);
    const sz = posAttr.getZ(i);

    const rHoriz = Math.hypot(sx, sz);
    const nr = Math.min(1, rHoriz / 0.42);
    // Smooth biconcave discocyte pinch in center (thin center, thick rim)
    const thicknessProfile = 0.22 + 0.58 * Math.pow(nr, 1.8) - 0.26 * Math.pow(nr, 4.0);
    const dx = sx * 1.15;
    const dy = sy * thicknessProfile;
    const dz = sz * 1.15;

    discPositions[i * 3] = dx;
    discPositions[i * 3 + 1] = dy;
    discPositions[i * 3 + 2] = dz;

    // Crescent sickle-cell deformation: bend into sharp C-shape and taper tips
    const u = sx / 0.42; // -1 to +1 along length
    const taper = Math.max(0.14, 1.0 - Math.abs(u) * 0.78);
    const bend = u * u * 0.46;
    sicklePositions[i * 3] = sx * 1.68;
    sicklePositions[i * 3 + 1] = sy * 0.42 * taper + bend - 0.16;
    sicklePositions[i * 3 + 2] = sz * 0.48 * taper;
  }

  baseGeo.setAttribute('position', new THREE.BufferAttribute(discPositions, 3));
  baseGeo.morphAttributes.position = [new THREE.BufferAttribute(sicklePositions, 3)];
  baseGeo.computeVertexNormals();
  return baseGeo;
}

export const GeneForge3DView: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<GeneMode>('hba');
  const [isPlaying, setIsPlaying] = useState(true);
  const [hudOpen, setHudOpen] = useState(true);
  const [translocationProgress, setTranslocationProgress] = useState(0);
  const [webglError, setWebglError] = useState<string | null>(null);

  const modeRef = useRef<GeneMode>(mode);
  modeRef.current = mode;
  const playRef = useRef(isPlaying);
  playRef.current = isPlaying;
  const camTransitionRef = useRef(false);
  const camGoalPosRef = useRef(new THREE.Vector3(...GENE_MODES.hba.camPos));
  const camGoalTargetRef = useRef(new THREE.Vector3(...GENE_MODES.hba.camTarget));
  const spec = GENE_MODES[mode];

  const handleSelectMode = (next: GeneMode) => {
    setMode(next);
    const m = GENE_MODES[next];
    camGoalPosRef.current.set(...m.camPos);
    camGoalTargetRef.current.set(...m.camTarget);
    camTransitionRef.current = true;
  };

  const handleReset = () => {
    const m = GENE_MODES[mode];
    camGoalPosRef.current.set(...m.camPos);
    camGoalTargetRef.current.set(...m.camTarget);
    camTransitionRef.current = true;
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
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(Math.max(container.clientWidth, 1), Math.max(container.clientHeight, 1));
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x06090f);
    scene.fog = new THREE.FogExp2(0x06090f, 0.042);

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
    camera.position.set(...GENE_MODES.hba.camPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...GENE_MODES.hba.camTarget);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 3.2;
    controls.maxDistance = 15.0;
    controls.update();

    const stopCamAnim = () => {
      camTransitionRef.current = false;
    };
    controls.addEventListener('start', stopCamAnim);

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.9);
    const key = new THREE.DirectionalLight(0xfff7ed, 2.0);
    key.position.set(4.5, 6.0, 5.5);
    const fill = new THREE.DirectionalLight(0x38bdf8, 0.95);
    fill.position.set(-5.0, 2.0, 3.0);
    const rim = new THREE.DirectionalLight(0xa855f7, 0.85);
    rim.position.set(0.0, 3.5, -5.5);
    scene.add(hemi, key, fill, rim);

    // =========================================================================
    // STAGE 1: 3D DNA DOUBLE HELIX + MORPHING RBCs (HbA GAG vs HbS GTG)
    // =========================================================================
    const dnaStage = new THREE.Group();
    scene.add(dnaStage);

    const helixGroup = new THREE.Group();
    helixGroup.position.set(-1.35, 0, 0);
    dnaStage.add(helixGroup);

    const R = 0.92;
    const heightSpan = 5.4;
    const turns = 1.65;
    const strandPtsA: THREE.Vector3[] = [];
    const strandPtsB: THREE.Vector3[] = [];
    const sampleCount = 60;
    for (let i = 0; i <= sampleCount; i++) {
      const t = i / sampleCount;
      const y = (t - 0.5) * heightSpan;
      const ang = t * Math.PI * 2 * turns;
      strandPtsA.push(new THREE.Vector3(Math.cos(ang) * R, y, Math.sin(ang) * R));
      strandPtsB.push(new THREE.Vector3(Math.cos(ang + Math.PI) * R, y, Math.sin(ang + Math.PI) * R));
    }

    const backboneMatA = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.28,
      roughness: 0.28,
      metalness: 0.42,
    });
    const backboneMatB = new THREE.MeshStandardMaterial({
      color: 0x818cf8,
      emissive: 0x4f46e5,
      emissiveIntensity: 0.26,
      roughness: 0.28,
      metalness: 0.42,
    });
    helixGroup.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strandPtsA), 72, 0.085, 12, false), backboneMatA));
    helixGroup.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strandPtsB), 72, 0.085, 12, false), backboneMatB));

    // Base pair rungs (highlight Codon 6 center rung #9 for GAG -> GTG point mutation)
    const RUNG_COUNT = 19;
    const MUTANT_RUNG_INDEX = 9;
    const halfRungGeo = new THREE.CylinderGeometry(0.055, 0.055, R * 0.9, 10);
    halfRungGeo.rotateZ(Math.PI / 2);

    const mutantMatA = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.85,
      roughness: 0.22,
      metalness: 0.25,
    });
    const mutantMatB = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.75,
      roughness: 0.22,
      metalness: 0.25,
    });
    const mutantBeaconMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const rungColorsA = [0x22d3ee, 0x34d399, 0xa78bfa, 0xfbbf24];
    const rungColorsB = [0xf472b6, 0xfb923c, 0x38bdf8, 0x10b981];
    let mutantRungGroup: THREE.Group | null = null;
    let mutantBeacon: THREE.Mesh | null = null;

    for (let i = 0; i < RUNG_COUNT; i++) {
      const t = (i + 0.5) / RUNG_COUNT;
      const y = (t - 0.5) * heightSpan;
      const ang = t * Math.PI * 2 * turns;
      const rg = new THREE.Group();
      rg.position.y = y;
      rg.rotation.y = -ang;

      const isMut = i === MUTANT_RUNG_INDEX;
      const matLeft = isMut
        ? mutantMatA
        : new THREE.MeshStandardMaterial({
            color: rungColorsA[i % 4],
            roughness: 0.35,
            metalness: 0.18,
          });
      const matRight = isMut
        ? mutantMatB
        : new THREE.MeshStandardMaterial({
            color: rungColorsB[i % 4],
            roughness: 0.35,
            metalness: 0.18,
          });

      const leftHalf = new THREE.Mesh(halfRungGeo, matLeft);
      leftHalf.position.x = -R * 0.48;
      const rightHalf = new THREE.Mesh(halfRungGeo, matRight);
      rightHalf.position.x = R * 0.48;
      rg.add(leftHalf, rightHalf);

      // Hydrogen bond gap node
      const bond = new THREE.Mesh(
        new THREE.SphereGeometry(isMut ? 0.11 : 0.068, 12, 12),
        new THREE.MeshBasicMaterial({ color: isMut ? 0xffffff : 0xcbd5e1 })
      );
      rg.add(bond);

      if (isMut) {
        mutantRungGroup = rg;
        mutantBeacon = new THREE.Mesh(
          new THREE.TorusGeometry(1.18, 0.045, 10, 36).rotateX(Math.PI / 2),
          mutantBeaconMat
        );
        rg.add(mutantBeacon);
      }

      helixGroup.add(rg);
    }

    const lblHelix = createLabelSprite('β-Globin DNA', 'Chr 11p15.5 · Codon 6', '#10b981', 320);
    lblHelix.position.set(-1.35, 3.15, 0);
    dnaStage.add(lblHelix);

    // Floating Morphable Red Blood Cells (Biconcave -> Crescent Sickle)
    const rbcGeo = createMorphableRbcGeometry();
    const rbcMat = new THREE.MeshPhysicalMaterial({
      color: 0xdc2626,
      roughness: 0.36,
      metalness: 0.04,
      clearcoat: 0.45,
      clearcoatRoughness: 0.2,
    });
    const rbcList = [
      { pos: [2.05, 1.35, 0.4], scale: 1.45, speed: 0.7 },
      { pos: [2.75, -0.1, -0.5], scale: 1.7, speed: 0.55 },
      { pos: [1.85, -1.4, 0.55], scale: 1.35, speed: 0.8 },
      { pos: [3.2, 1.65, -1.1], scale: 1.15, speed: 0.65 },
      { pos: [3.1, -1.55, -0.9], scale: 1.25, speed: 0.75 },
    ].map((cfg, idx) => {
      const m = new THREE.Mesh(rbcGeo, rbcMat);
      m.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      m.scale.setScalar(cfg.scale);
      m.morphTargetInfluences = [0];
      dnaStage.add(m);
      return { mesh: m, baseY: cfg.pos[1], idx, speed: cfg.speed };
    });

    const lblRbc = createLabelSprite('RBC Morphology', 'HbA Biconcave ↔ HbS Sickle', '#f43f5e', 340);
    lblRbc.position.set(2.45, 2.7, 0);
    dnaStage.add(lblRbc);

    // =========================================================================
    // STAGE 2: TRISOMY 21 (Down Syndrome — Extra 3rd Chromosome 21)
    // =========================================================================
    const trisomyStage = new THREE.Group();
    trisomyStage.visible = false;
    scene.add(trisomyStage);

    const chr21Tex = createBandingTexture('#64748b', '#1e293b', { yStart: 0.65, yEnd: 0.74, color: '#f59e0b' });
    const chr21ExtraTex = createBandingTexture('#b45309', '#451a03', { yStart: 0.65, yEnd: 0.74, color: '#fde047' });

    const c21a = buildXChromosome(0.42, 1.15, 0.16, chr21Tex, 0x38bdf8);
    c21a.position.set(-2.05, 0, 0);
    const c21b = buildXChromosome(0.42, 1.15, 0.16, chr21Tex, 0x38bdf8);
    c21b.position.set(0.0, 0, 0);
    const c21Extra = buildXChromosome(0.42, 1.15, 0.16, chr21ExtraTex, 0xf59e0b);
    c21Extra.position.set(2.05, 0, 0);
    trisomyStage.add(c21a, c21b, c21Extra);

    const lbl21a = createLabelSprite('Chr 21 (Maternal)', 'Normal Copy #1', '#38bdf8', 290);
    lbl21a.position.set(-2.05, -2.05, 0);
    const lbl21b = createLabelSprite('Chr 21 (Paternal)', 'Normal Copy #2', '#38bdf8', 290);
    lbl21b.position.set(0.0, -2.05, 0);
    const lbl21Extra = createLabelSprite('EXTRA Chr 21 (+21)', 'Nondisjunction Copy #3', '#f59e0b', 330);
    lbl21Extra.position.set(2.05, -2.05, 0);
    const lblDownTitle = createLabelSprite('47, XX/XY, +21', 'Down Syndrome · Trisomy 21', '#f59e0b', 340);
    lblDownTitle.position.set(0.0, 2.25, 0);
    trisomyStage.add(lbl21a, lbl21b, lbl21Extra, lblDownTitle);

    // =========================================================================
    // STAGE 3: PHILADELPHIA CHROMOSOME t(9;22)(q34;q11) — CML
    // =========================================================================
    const philaStage = new THREE.Group();
    philaStage.visible = false;
    scene.add(philaStage);

    const chr9Tex = createBandingTexture('#1e40af', '#0f172a');
    const chr22Tex = createBandingTexture('#0f766e', '#042f2e');
    const ablTipMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xf43f5e,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.25,
    });
    const bcrTipMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.25,
    });

    // Chr 9 Base (long) + detachable ABL1 tip on bottom
    const chr9Body = new THREE.Group();
    chr9Body.position.set(-1.95, 0.25, 0);
    const c9 = buildXChromosome(0.62, 1.45, 0.16, chr9Tex, 0x60a5fa);
    chr9Body.add(c9);
    philaStage.add(chr9Body);

    const ablTip = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.42, 8, 16), ablTipMat);
    const ablTipPosNormal = new THREE.Vector3(-1.95, -1.72, 0.18);
    const ablTipPosSwapped = new THREE.Vector3(1.95, -1.1, 0.18);
    ablTip.position.copy(ablTipPosNormal);
    philaStage.add(ablTip);

    // Chr 22 Base (short) + detachable BCR tip on bottom
    const chr22Body = new THREE.Group();
    chr22Body.position.set(1.95, 0.05, 0);
    const c22 = buildXChromosome(0.35, 0.78, 0.15, chr22Tex, 0x2dd4bf);
    chr22Body.add(c22);
    philaStage.add(chr22Body);

    const bcrTip = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.68, 8, 16), bcrTipMat);
    const bcrTipPosNormal = new THREE.Vector3(1.95, -1.18, 0.18);
    const bcrTipPosSwapped = new THREE.Vector3(-1.95, -1.78, 0.18);
    bcrTip.position.copy(bcrTipPosNormal);
    philaStage.add(bcrTip);

    // Glowing BCR-ABL1 fusion halo on derivative Chr 22 (Philadelphia chromosome)
    const fusionHaloMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const fusionHalo = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.56, 32), fusionHaloMat);
    fusionHalo.position.set(1.95, -0.78, 0.25);
    philaStage.add(fusionHalo);

    const lblC9 = createLabelSprite('Derivative Chr 9', '9q+ (ABL1 lost)', '#60a5fa', 290);
    lblC9.position.set(-1.95, 2.15, 0);
    const lblC22 = createLabelSprite('Philadelphia Chr 22', 'BCR–ABL1 Fusion (t9;22)', '#fde047', 340);
    lblC22.position.set(1.95, 2.15, 0);
    const lblSwap = createLabelSprite('ABL1 (9q34) ↔ BCR (22q11)', 'Constitutive Tyrosine Kinase', '#f43f5e', 380);
    lblSwap.position.set(0, -2.55, 0);
    philaStage.add(lblC9, lblC22, lblSwap);

    let sickleMorph = 0;
    let philaT = 0;
    let lastReportAt = 0;
    let elapsed = 0;
    let rafId = 0;
    let lastTime = performance.now();
    let disposed = false;

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const curMode = modeRef.current;
      if (playRef.current) {
        elapsed += dt;
      }

      dnaStage.visible = curMode === 'hba' || curMode === 'hbs';
      trisomyStage.visible = curMode === 'trisomy21';
      philaStage.visible = curMode === 'philadelphia';

      // Animate DNA Double Helix & Sickle-Cell Morph
      if (dnaStage.visible) {
        const isSickle = curMode === 'hbs';
        sickleMorph = THREE.MathUtils.damp(sickleMorph, isSickle ? 1.0 : 0.0, 3.2, dt);

        if (playRef.current) {
          helixGroup.rotation.y += dt * (isSickle ? 0.42 : 0.55);
        }

        // Flip codon 6 base pair color & beacon from HbA green (GAG) -> HbS crimson (GTG)
        mutantMatA.color.setHex(isSickle ? 0xf43f5e : 0x10b981);
        mutantMatA.emissive.setHex(isSickle ? 0xf43f5e : 0x10b981);
        mutantMatB.color.setHex(isSickle ? 0xfb7185 : 0xf59e0b);
        mutantMatB.emissive.setHex(isSickle ? 0xe11d48 : 0xf59e0b);
        mutantBeaconMat.color.setHex(isSickle ? 0xf43f5e : 0x10b981);
        if (mutantBeacon) {
          const pulse = 1.0 + Math.sin(elapsed * 4.5) * 0.08;
          mutantBeacon.scale.setScalar(pulse);
        }
        if (mutantRungGroup) {
          mutantRungGroup.scale.setScalar(1.0 + sickleMorph * 0.14);
        }

        // Morph red blood cells cleanly between smooth biconcave & sharp crescent sickle
        rbcList.forEach((entry) => {
          entry.mesh.morphTargetInfluences![0] = sickleMorph;
          if (playRef.current) {
            entry.mesh.rotation.x += dt * entry.speed * (isSickle ? 0.55 : 0.4);
            entry.mesh.rotation.y += dt * entry.speed * 0.65;
          }
          entry.mesh.position.y = entry.baseY + Math.sin(elapsed * 1.4 + entry.idx) * 0.14;
        });
        rbcMat.color.setHex(isSickle ? 0x991b1b : 0xdc2626);
      }

      // Animate Trisomy 21 Extra Homologue Entrance
      if (trisomyStage.visible) {
        c21a.rotation.y = Math.sin(elapsed * 0.7) * 0.25;
        c21b.rotation.y = Math.sin(elapsed * 0.7 + 1.0) * 0.25;
        c21Extra.rotation.y = Math.sin(elapsed * 1.05 + 2.0) * 0.35;
        c21Extra.position.y = Math.sin(elapsed * 1.8) * 0.12;
      }

      // Animate Reciprocal Translocation t(9;22) Arm Swap Cycle
      if (philaStage.visible) {
        const targetCycle = playRef.current ? (0.5 - 0.5 * Math.cos(elapsed * 0.78)) : 1.0;
        philaT = THREE.MathUtils.damp(philaT, targetCycle, 4.0, dt);

        // Smooth arc path so swapped tips gracefully cross without colliding
        ablTip.position.lerpVectors(ablTipPosNormal, ablTipPosSwapped, philaT);
        ablTip.position.z = 0.18 + Math.sin(philaT * Math.PI) * 0.95;

        bcrTip.position.lerpVectors(bcrTipPosNormal, bcrTipPosSwapped, philaT);
        bcrTip.position.z = 0.18 - Math.sin(philaT * Math.PI) * 0.85;

        fusionHaloMat.opacity = Math.max(0, (philaT - 0.65) / 0.35) * 0.65;
        fusionHalo.scale.setScalar(1.0 + Math.sin(elapsed * 5.0) * 0.1);
        fusionHalo.lookAt(camera.position);

        if (now - lastReportAt > 140) {
          lastReportAt = now;
          setTranslocationProgress(Math.round(philaT * 100));
        }
      } else {
        philaT = 0;
      }

      if (camTransitionRef.current) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, camGoalPosRef.current.x, 5.2, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, camGoalPosRef.current.y, 5.2, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, camGoalPosRef.current.z, 5.2, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, camGoalTargetRef.current.x, 5.2, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, camGoalTargetRef.current.y, 5.2, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, camGoalTargetRef.current.z, 5.2, dt);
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
      <div className="min-h-[calc(100vh-4rem)] bg-[#06090F] text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md rounded-xl border border-slate-800 bg-[#0C121B] p-6 text-center space-y-2">
          <h1 className="text-lg font-bold">Gene-Forge 3D Unavailable</h1>
          <p className="text-sm text-slate-400">{webglError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-[calc(100vh-4rem)] min-h-[540px] w-full bg-[#06090F] overflow-hidden text-slate-100">
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Top Molecular Telemetry Ribbon */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-10 flex flex-wrap items-start justify-between gap-3">
        <div className="pointer-events-auto rounded-xl bg-[#0A0F18]/92 border border-slate-800 px-4 py-2.5 max-w-md">
          <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
            <span>Gene-Forge 3D</span>
            <span aria-hidden="true">·</span>
            <span style={{ color: spec.accentHex }}>{spec.badgeText}</span>
          </div>
          <h1 className="text-sm sm:text-base font-bold text-white mt-0.5">{spec.title}</h1>
          <p className="text-[11px] text-slate-300 leading-snug mt-1">{spec.summary}</p>
        </div>

        {/* High-Yield Codon / Karyotype Readout */}
        <div className="pointer-events-auto rounded-xl bg-[#0A0F18]/92 border border-slate-800 px-4 py-2.5 max-w-sm space-y-1.5">
          <div className="flex items-center justify-between gap-4 font-mono">
            <div>
              <div className="text-[10px] text-slate-400">GENOTYPE / LOCUS</div>
              <div className="text-sm font-bold" style={{ color: spec.accentHex }}>
                {spec.codonOrKaryotype}
              </div>
            </div>
            {mode === 'philadelphia' && (
              <div className="text-right">
                <div className="text-[10px] text-slate-400">FUSION</div>
                <div className="text-sm font-bold text-amber-300 tabular-nums">
                  {translocationProgress}%
                </div>
              </div>
            )}
          </div>
          <div className="text-[11px] text-slate-300 border-t border-slate-800 pt-1.5">
            <span className="font-mono text-[10px] text-amber-300 mr-1.5">MBBS PEARL</span>
            {spec.examPearl}
          </div>
        </div>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[min(920px,95vw)] w-full pointer-events-none">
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
            <div className="flex flex-wrap items-center gap-1.5">
              {(Object.keys(GENE_MODES) as GeneMode[]).map((id) => {
                const m = GENE_MODES[id];
                const active = id === mode;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectMode(id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-800 text-white'
                        : 'bg-transparent border-slate-800 text-slate-400 hover:text-white hover:border-slate-600'
                    }`}
                    style={active ? { borderColor: m.accentHex } : undefined}
                  >
                    {m.shortLabel}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsPlaying((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-medium text-white whitespace-nowrap"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? 'Pause' : 'Animate'}
              </button>
              <button
                type="button"
                onClick={handleReset}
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
