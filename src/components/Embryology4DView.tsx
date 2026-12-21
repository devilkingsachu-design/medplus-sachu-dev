import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AlertTriangle, ChevronDown, ChevronUp, Pause, Play, RotateCcw } from 'lucide-react';

type TeratogenId = 'none' | 'valproate' | 'thalidomide' | 'rubella';

interface TeratogenSpec {
  id: TeratogenId;
  label: string;
  defectTitle: string;
  windowLabel: string;
  accentHex: string;
  pearl: string;
}

const TERATOGENS: Record<TeratogenId, TeratogenSpec> = {
  none: {
    id: 'none',
    label: 'None (Normal)',
    defectTitle: 'Normal Organogenesis',
    windowLabel: 'Weeks 1–38',
    accentHex: '#10b981',
    pearl:
      'Normal craniocaudal neural tube closure completes by Day 28. Heart begins rhythmic peristaltic beating at ~Day 22.',
  },
  valproate: {
    id: 'valproate',
    label: 'Valproate',
    defectTitle: 'Neural Tube Defect (Spina Bifida)',
    windowLabel: 'Critical: Weeks 3–4',
    accentHex: '#f43f5e',
    pearl:
      'Sodium valproate inhibits folate metabolism & histone deacetylases, blocking posterior neuropore closure → Spina bifida / Meningomyelocele. Prevent with 4 mg/day folic acid.',
  },
  thalidomide: {
    id: 'thalidomide',
    label: 'Thalidomide',
    defectTitle: 'Phocomelia (Limb Reduction)',
    windowLabel: 'Critical: Weeks 4–7',
    accentHex: '#f59e0b',
    pearl:
      'Disrupts angiogenesis and cereblon signaling in developing limb buds during Weeks 4–7, producing severely shortened "seal-like" flipper limbs.',
  },
  rubella: {
    id: 'rubella',
    label: 'Rubella',
    defectTitle: 'Classic Triad: PDA · Cataract · SNHL',
    windowLabel: 'Critical: Weeks 4–12',
    accentHex: '#38bdf8',
    pearl:
      'Transplacental TORCH infection causes Congenital Rubella Syndrome: Patent Ductus Arteriosus (PDA), milky-white bilateral cataracts & sensorineural hearing loss.',
  },
};

function getGestationStage(week: number): {
  stageName: string;
  keyMilestone: string;
  crlCm: number;
  weightG: number;
  fhrBpm: number;
} {
  if (week <= 2) {
    return {
      stageName: 'Zygote Cleavage & Blastocyst',
      keyMilestone: 'Mitotic divisions form morula (16 cells) & implanting blastocyst.',
      crlCm: Number((0.02 + week * 0.02).toFixed(2)),
      weightG: 1,
      fhrBpm: 0,
    };
  }
  if (week <= 4) {
    return {
      stageName: 'Neural Tube Folding & Pharyngeal Arches',
      keyMilestone: 'C-curved somite embryo folds neural groove & forms 4 branchial arches.',
      crlCm: Number((0.15 + (week - 2) * 0.25).toFixed(2)),
      weightG: 1,
      fhrBpm: week === 3 ? 85 : 112,
    };
  }
  if (week <= 8) {
    return {
      stageName: 'Heart Tube, Eyelids & Digital Rays',
      keyMilestone: 'Beating looped heart at ~140 BPM, emerging eyelids & webbed finger rays.',
      crlCm: Number((0.6 + (week - 4) * 0.55).toFixed(1)),
      weightG: Math.round(1 + (week - 4) * 1.2),
      fhrBpm: Math.round(126 + (week - 4) * 8),
    };
  }
  if (week <= 18) {
    return {
      stageName: 'Limb Sculpting & Organogenesis',
      keyMilestone: 'Sculpted face, subtle limb movements & coiled umbilical cord perfusion.',
      crlCm: Number((3.0 + (week - 8) * 1.15).toFixed(1)),
      weightG: Math.round(8 + (week - 8) * 19),
      fhrBpm: Math.round(164 - (week - 8) * 1.6),
    };
  }
  return {
    stageName: 'Full Fetal Circulation (Womb-to-Birth)',
    keyMilestone: 'Practice breathing motions, fetal limb kicks & placental O₂ shunts.',
    crlCm: Number((14.5 + (week - 18) * 1.05).toFixed(1)),
    weightG: Math.round(200 + Math.pow((week - 18) / 20, 1.45) * 3200),
    fhrBpm: Math.round(148 - (week - 18) * 0.55),
  };
}

/** Procedural translucent fetal skin texture with delicate branching capillary network & bump/roughness maps. */
function createFetalSkinMaps(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext('2d')!;

  // Warm pinkish-peach subsurface base (#f4a29e)
  const bg = actx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#f4a29e');
  bg.addColorStop(0.5, '#f7b7b1');
  bg.addColorStop(1, '#e89390');
  actx.fillStyle = bg;
  actx.fillRect(0, 0, size, size);

  // Subtle subsurface blotches
  for (let i = 0; i < 65; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 18 + Math.random() * 52;
    const g = actx.createRadialGradient(x, y, 2, x, y, r);
    const warm = i % 2 === 0;
    g.addColorStop(0, warm ? 'rgba(225, 112, 112, 0.14)' : 'rgba(255, 220, 212, 0.18)');
    g.addColorStop(1, 'rgba(244, 162, 158, 0)');
    actx.fillStyle = g;
    actx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Delicate superficial fetal capillaries
  const drawBranch = (x: number, y: number, ang: number, len: number, width: number, depth: number) => {
    if (depth <= 0 || len < 4) return;
    const nx = x + Math.cos(ang) * len;
    const ny = y + Math.sin(ang) * len;
    actx.strokeStyle = depth > 2 ? 'rgba(155, 58, 86, 0.18)' : 'rgba(190, 72, 92, 0.12)';
    actx.lineWidth = width;
    actx.lineCap = 'round';
    actx.beginPath();
    actx.moveTo(x, y);
    actx.quadraticCurveTo(
      (x + nx) * 0.5 + (Math.random() - 0.5) * 8,
      (y + ny) * 0.5 + (Math.random() - 0.5) * 8,
      nx,
      ny
    );
    actx.stroke();
    drawBranch(nx, ny, ang + 0.35 + Math.random() * 0.25, len * 0.72, width * 0.65, depth - 1);
    if (Math.random() > 0.35) {
      drawBranch(nx, ny, ang - 0.35 - Math.random() * 0.25, len * 0.68, width * 0.62, depth - 1);
    }
  };
  for (let i = 0; i < 18; i++) {
    drawBranch(
      Math.random() * size,
      Math.random() * size,
      Math.random() * Math.PI * 2,
      26 + Math.random() * 20,
      1.8,
      3
    );
  }

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1800; i++) {
    const v = 112 + Math.floor(Math.random() * 36);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.beginPath();
    bctx.arc(Math.random() * size, Math.random() * size, 1 + Math.random() * 2.5, 0, Math.PI * 2);
    bctx.fill();
  }

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#626262';
  rctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 200; i++) {
    const v = 70 + Math.floor(Math.random() * 55);
    rctx.fillStyle = `rgba(${v},${v},${v},0.25)`;
    rctx.beginPath();
    rctx.arc(Math.random() * size, Math.random() * size, 8 + Math.random() * 24, 0, Math.PI * 2);
    rctx.fill();
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap, roughnessMap };
}

/** Procedural vascularized placental disc texture. */
function createPlacentaMaps(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#6e1923';
  ctx.fillRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, size * 0.5);
  grad.addColorStop(0, '#9f2a38');
  grad.addColorStop(0.65, '#6d1620');
  grad.addColorStop(1, '#3b0b12');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Cotyledon lobules
  for (let i = 0; i < 28; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = Math.random() * size * 0.38;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    const g = ctx.createRadialGradient(x, y, 4, x, y, 36);
    g.addColorStop(0, 'rgba(170, 48, 62, 0.35)');
    g.addColorStop(1, 'rgba(55, 8, 16, 0.1)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 36, 0, Math.PI * 2);
    ctx.fill();
  }

  // Radiating chorionic surface vessels
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(220, 68, 92, 0.72)' : 'rgba(92, 118, 210, 0.58)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    const midX = cx + Math.cos(a + 0.15) * size * 0.22;
    const midY = cy + Math.sin(a + 0.15) * size * 0.22;
    const endX = cx + Math.cos(a) * size * 0.44;
    const endY = cy + Math.sin(a) * size * 0.44;
    ctx.quadraticCurveTo(midX, midY, endX, endY);
    ctx.stroke();
  }

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bctx = bump.getContext('2d')!;
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 120; i++) {
    const v = 90 + Math.floor(Math.random() * 80);
    bctx.fillStyle = `rgba(${v},${v},${v},0.45)`;
    bctx.beginPath();
    bctx.arc(Math.random() * size, Math.random() * size, 8 + Math.random() * 20, 0, Math.PI * 2);
    bctx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bump);
  return { map, bumpMap };
}

/** Creates a soft radial glow dot texture for floating vernix/amniotic micro-particles. */
function createParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0, 'rgba(255, 245, 232, 0.92)');
  g.addColorStop(0.45, 'rgba(244, 198, 190, 0.35)');
  g.addColorStop(1, 'rgba(244, 198, 190, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Sweeps an organic tapered lofted tube along a 3D curve with custom radius & oval aspect profile. */
function createOrganicLoftGeometry(
  curve: THREE.Curve<THREE.Vector3>,
  radiusFn: (t: number) => { rx: number; rz: number },
  tubularSegs = 40,
  radialSegs = 22
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, p);
    const { rx, rz } = radiusFn(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radialSegs; j++) {
      const v = (j / radialSegs) * Math.PI * 2;
      const cosV = Math.cos(v);
      const sinV = Math.sin(v);
      n.copy(N).multiplyScalar(cosV * rx).addScaledVector(B, sinV * rz);
      positions.push(p.x + n.x, p.y + n.y, p.z + n.z);
      uvs.push(j / radialSegs, t);
    }
  }

  const row = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const c = (i + 1) * row + j + 1;
      const d = i * row + j + 1;
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a sculpted multi-segment fetal arm or leg with joints and fanned digital rays. */
function buildFetalLimb(
  mat: THREE.Material,
  isArm: boolean,
  side: -1 | 1
): {
  root: THREE.Group;
  distalPivot: THREE.Group;
  handFoot: THREE.Group;
} {
  const root = new THREE.Group();
  const proxLen = isArm ? 0.42 : 0.5;
  const distLen = isArm ? 0.36 : 0.46;
  const rTop = isArm ? 0.115 : 0.145;
  const rMid = isArm ? 0.088 : 0.105;

  const proxGeo = new THREE.CylinderGeometry(rMid, rTop, proxLen, 14);
  proxGeo.translate(0, -proxLen * 0.5, 0);
  const prox = new THREE.Mesh(proxGeo, mat);
  const jointCap = new THREE.Mesh(new THREE.SphereGeometry(rTop * 0.96, 12, 10), mat);
  root.add(jointCap, prox);

  const distalPivot = new THREE.Group();
  distalPivot.position.set(0, -proxLen, 0);
  const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(rMid * 0.95, 12, 10), mat);
  const distGeo = new THREE.CylinderGeometry(rMid * 0.72, rMid * 0.92, distLen, 14);
  distGeo.translate(0, -distLen * 0.5, 0);
  const dist = new THREE.Mesh(distGeo, mat);
  distalPivot.add(elbowCap, dist);
  root.add(distalPivot);

  // Palm/Foot + 5 fanned digital rays/fingers
  const handFoot = new THREE.Group();
  handFoot.position.set(0, -distLen, 0);
  const palm = new THREE.Mesh(new THREE.SphereGeometry(isArm ? 0.085 : 0.105, 12, 10), mat);
  palm.scale.set(isArm ? 1.15 : 1.0, isArm ? 0.95 : 0.55, isArm ? 0.55 : 1.55);
  palm.position.set(0, -0.05, isArm ? 0 : 0.06);
  handFoot.add(palm);

  const fingerGeo = new THREE.CapsuleGeometry(isArm ? 0.016 : 0.019, isArm ? 0.09 : 0.06, 4, 8);
  for (let i = 0; i < 5; i++) {
    const spread = ((i - 2) / 2) * (isArm ? 0.52 : 0.36);
    const f = new THREE.Mesh(fingerGeo, mat);
    if (isArm) {
      f.position.set(Math.sin(spread) * 0.085, -0.145, side * 0.015);
      f.rotation.z = Math.sin(spread) * 0.55;
    } else {
      f.position.set(Math.sin(spread) * 0.075, -0.05, 0.19);
      f.rotation.x = Math.PI / 2;
      f.rotation.z = -spread * 0.28;
    }
    handFoot.add(f);
  }
  distalPivot.add(handFoot);

  return { root, distalPivot, handFoot };
}

function createLabelSprite(title: string, sub: string, accentHex: string, widthPx = 300): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = 78;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(5, 8, 15, 0.82)';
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
    ctx.font = 'bold 23px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(title, canvas.width / 2, 28);
    ctx.font = '600 16px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = accentHex;
    ctx.fillText(sub, canvas.width / 2, 54);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set((widthPx / 300) * 1.75, 0.46, 1);
  sprite.renderOrder = 7;
  return sprite;
}

export const Embryology4DView: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [week, setWeek] = useState(6);
  const [teratogen, setTeratogen] = useState<TeratogenId>('none');
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [hudOpen, setHudOpen] = useState(true);
  const [webglError, setWebglError] = useState<string | null>(null);

  const weekRef = useRef(week);
  weekRef.current = week;
  const teratogenRef = useRef<TeratogenId>(teratogen);
  teratogenRef.current = teratogen;

  useEffect(() => {
    if (!isAutoPlaying) return;
    const id = window.setInterval(() => {
      setWeek((prev) => (prev >= 38 ? 1 : prev + 1));
    }, 650);
    return () => window.clearInterval(id);
  }, [isAutoPlaying]);

  const stage = getGestationStage(week);
  const activeTeratogen = TERATOGENS[teratogen];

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
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(Math.max(container.clientWidth, 1), Math.max(container.clientHeight, 1));
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07050b);
    scene.fog = new THREE.FogExp2(0x07050b, 0.04);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      38,
      Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
      0.1,
      60
    );
    camera.position.set(0.35, 0.85, 8.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0.15, 0.0, 0.0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.8;
    controls.maxDistance = 14.0;
    controls.update();

    // Warm amniotic backlit studio lighting rig (ultrasound-inspired golden/rose translucency)
    const hemi = new THREE.HemisphereLight(0xffe7d6, 0x261224, 1.0);
    const key = new THREE.DirectionalLight(0xfff1e6, 2.2);
    key.position.set(4.5, 5.2, 5.4);
    const subsurfaceBack = new THREE.DirectionalLight(0xff7e6e, 1.45);
    subsurfaceBack.position.set(-2.5, 1.2, -5.2);
    const fill = new THREE.DirectionalLight(0x7dd3fc, 0.65);
    fill.position.set(-4.5, 1.8, 3.4);
    scene.add(hemi, key, subsurfaceBack, fill);

    // Procedural PBR Textures
    const fetalMaps = createFetalSkinMaps();
    const placentaMaps = createPlacentaMaps();
    const vernixTex = createParticleTexture();

    const skinMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: fetalMaps.map,
      bumpMap: fetalMaps.bumpMap,
      bumpScale: 0.015,
      roughnessMap: fetalMaps.roughnessMap,
      roughness: 0.42,
      metalness: 0.0,
      clearcoat: 0.65,
      clearcoatRoughness: 0.24,
      sheen: 0.45,
      sheenColor: new THREE.Color(0xffcbc2),
      emissive: new THREE.Color(0x5a181e),
      emissiveIntensity: 0.14,
    });

    const translucentSkinMat = skinMat.clone();
    translucentSkinMat.transparent = true;
    translucentSkinMat.opacity = 0.86;

    // Translucent Amniotic Sac Sphere (genuine transmission on hardware GPUs, clean blend on SwiftShader)
    const sacMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4c6be,
      roughness: 0.15,
      metalness: 0.0,
      ior: 1.36,
      thickness: 0.42,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
      ...(isSoftwareGl
        ? { transparent: true, opacity: 0.12 }
        : { transmission: 0.72, transparent: true, opacity: 0.95 }),
    });
    const amnioticSac = new THREE.Mesh(new THREE.SphereGeometry(3.25, 48, 36), sacMat);
    amnioticSac.renderOrder = 2;
    scene.add(amnioticSac);

    // Subtle floating vernix / amniotic micro-particles inside the sac
    const PARTICLE_COUNT = 160;
    const pPos = new Float32Array(PARTICLE_COUNT * 3);
    const pVel = new Float32Array(PARTICLE_COUNT);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const r = 1.45 + Math.random() * 1.55;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pPos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      pPos[i * 3 + 2] = r * Math.cos(phi);
      pVel[i] = 0.4 + Math.random() * 0.8;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      map: vernixTex,
      size: 0.12,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const vernixParticles = new THREE.Points(pGeo, pMat);
    scene.add(vernixParticles);

    // =========================================================================
    // PHASE A (Weeks 1-2): Morula / Blastocyst Cleavage Spheres
    // =========================================================================
    const cleavageGroup = new THREE.Group();
    scene.add(cleavageGroup);

    const zona = new THREE.Mesh(
      new THREE.SphereGeometry(1.48, 36, 28),
      new THREE.MeshPhysicalMaterial({
        color: 0xfde68a,
        transparent: true,
        opacity: 0.2,
        roughness: 0.14,
        clearcoat: 1.0,
        depthWrite: false,
      })
    );
    cleavageGroup.add(zona);

    const blastomereGeo = new THREE.SphereGeometry(0.42, 24, 20);
    const blastomeres: THREE.Mesh[] = [];
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(blastomereGeo, skinMat);
      const y = 1 - (i / 15) * 2;
      const rad = Math.sqrt(1 - y * y);
      const theta = goldenAngle * i;
      m.userData.dir = new THREE.Vector3(Math.cos(theta) * rad, y, Math.sin(theta) * rad);
      cleavageGroup.add(m);
      blastomeres.push(m);
    }
    const lblCleavage = createLabelSprite('Morula / Blastocyst', 'Weeks 1–2 Cleavage', '#fbbf24', 320);
    lblCleavage.position.set(0, 2.05, 0);
    cleavageGroup.add(lblCleavage);

    // =========================================================================
    // PHASE B (Weeks 3-4): C-Curved Somite Embryo + Folding Neural Groove + Arches
    // =========================================================================
    const neurulaGroup = new THREE.Group();
    scene.add(neurulaGroup);

    const neurulaSpine = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 0.95, 0.45),
      new THREE.Vector3(-0.35, 0.55, -0.15),
      new THREE.Vector3(-0.42, -0.25, -0.25),
      new THREE.Vector3(0.05, -0.95, 0.25),
    ]);
    const neurulaBodyGeo = createOrganicLoftGeometry(
      neurulaSpine,
      (t) => ({
        rx: 0.36 + Math.sin(t * Math.PI) * 0.24 - t * 0.12,
        rz: 0.32 + Math.sin(t * Math.PI) * 0.2,
      }),
      36,
      20
    );
    const neurulaBody = new THREE.Mesh(neurulaBodyGeo, skinMat);
    neurulaGroup.add(neurulaBody);

    // Paired elevated neural groove ridges along dorsal curve
    const neuralMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.1,
    });
    const leftFoldPts: THREE.Vector3[] = [];
    const rightFoldPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const p = neurulaSpine.getPointAt(i / 14);
      leftFoldPts.push(new THREE.Vector3(p.x - 0.14, p.y, p.z + 0.38));
      rightFoldPts.push(new THREE.Vector3(p.x + 0.14, p.y, p.z + 0.38));
    }
    const leftFold = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leftFoldPts), 24, 0.09, 12, false), neuralMat);
    const rightFold = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rightFoldPts), 24, 0.09, 12, false), neuralMat);
    neurulaGroup.add(leftFold, rightFold);

    // 4 sculpted ventral pharyngeal arches
    const archMat = new THREE.MeshPhysicalMaterial({
      color: 0xf48c8a,
      roughness: 0.38,
      clearcoat: 0.55,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.15,
    });
    for (let i = 0; i < 4; i++) {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(0.28 - i * 0.032, 0.048, 12, 24, Math.PI),
        archMat
      );
      arch.rotation.set(Math.PI / 2, 0, -Math.PI / 2);
      arch.position.set(0.16 - i * 0.04, 0.48 - i * 0.12, 0.22);
      neurulaGroup.add(arch);
    }

    // Paired somite segments
    const somiteGeo = new THREE.SphereGeometry(0.13, 12, 10);
    for (let i = 0; i < 7; i++) {
      const t = 0.2 + i * 0.095;
      const p = neurulaSpine.getPointAt(t);
      const sl = new THREE.Mesh(somiteGeo, skinMat);
      sl.position.set(p.x - 0.18, p.y, p.z - 0.26);
      sl.scale.set(1.0, 0.72, 0.75);
      const sr = new THREE.Mesh(somiteGeo, skinMat);
      sr.position.set(p.x + 0.18, p.y, p.z - 0.26);
      sr.scale.set(1.0, 0.72, 0.75);
      neurulaGroup.add(sl, sr);
    }

    const ntdSacMat = new THREE.MeshPhysicalMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 0.85,
      roughness: 0.22,
      clearcoat: 0.8,
      transparent: true,
      opacity: 0.9,
    });
    const ntdSacNeurula = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 18), ntdSacMat);
    ntdSacNeurula.position.set(-0.42, -0.15, -0.58);
    neurulaGroup.add(ntdSacNeurula);

    const lblNeurula = createLabelSprite('Neural Groove', 'Weeks 3–4 · 4 Arches', '#38bdf8', 320);
    lblNeurula.position.set(0, 1.55, 0);
    neurulaGroup.add(lblNeurula);

    // =========================================================================
    // PHASE C (Weeks 5-38): Sculpted Organic Fetus + Beating Heart + Placenta
    // =========================================================================
    const fetusRoot = new THREE.Group();
    scene.add(fetusRoot);

    // Tapered Anatomical Lofted Fetal Torso (chest swell -> waist -> rounded gluteal pelvis)
    const spineCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.08, 0.96, 0.14),  // cervical base
      new THREE.Vector3(-0.44, 0.56, -0.08), // upper thoracic curve
      new THREE.Vector3(-0.56, 0.0, -0.16),  // lumbar curve
      new THREE.Vector3(-0.34, -0.68, -0.1), // lower back
      new THREE.Vector3(0.08, -1.16, 0.14),  // rounded pelvis
    ]);
    const torsoGeo = createOrganicLoftGeometry(
      spineCurve,
      (t) => {
        // Organic human fetal silhouette: narrower neck, broad thorax/abdomen, tapered breech
        const swell = Math.sin(t * Math.PI);
        const rx = 0.24 + swell * 0.34 + (t > 0.35 && t < 0.78 ? 0.08 : 0);
        const rz = 0.26 + swell * 0.3;
        return { rx, rz };
      },
      44,
      24
    );
    const torsoMesh = new THREE.Mesh(torsoGeo, translucentSkinMat);
    fetusRoot.add(torsoMesh);

    // Sculpted Fetal Head & Facial Features
    const headPivot = new THREE.Group();
    headPivot.position.set(0.2, 1.28, 0.16);
    fetusRoot.add(headPivot);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.76, 36, 28), skinMat);
    cranium.scale.set(0.98, 1.08, 1.04);
    headPivot.add(cranium);

    // Delicate facial mounds (forehead/brow, cheeks, chin, nose bridge)
    const cheekL = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 14), skinMat);
    cheekL.position.set(0.56, -0.18, 0.26);
    const cheekR = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 14), skinMat);
    cheekR.position.set(0.56, -0.18, -0.26);
    const chin = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 14), skinMat);
    chin.position.set(0.52, -0.44, 0);
    chin.scale.set(1.05, 0.78, 1.15);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), skinMat);
    nose.position.set(0.76, -0.12, 0);
    nose.scale.set(1.25, 0.9, 0.92);
    headPivot.add(cheekL, cheekR, chin, nose);

    // Sculpted Eye Sockets, Lenses (turn milky-white for Rubella Cataracts!) & Eyelids
    const eyeLensMat = new THREE.MeshPhysicalMaterial({
      color: 0x162235,
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1.0,
    });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.115, 18, 16), eyeLensMat);
    eyeL.position.set(0.62, 0.02, 0.3);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.115, 18, 16), eyeLensMat);
    eyeR.position.set(0.62, 0.02, -0.3);
    const eyelidGeo = new THREE.SphereGeometry(0.132, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.45);
    const lidL = new THREE.Mesh(eyelidGeo, skinMat);
    lidL.position.copy(eyeL.position);
    lidL.rotation.z = -0.35;
    const lidR = new THREE.Mesh(eyelidGeo, skinMat);
    lidR.position.copy(eyeR.position);
    lidR.rotation.z = -0.35;
    headPivot.add(eyeL, eyeR, lidL, lidR);

    // Sculpted Ear Pinnae + Rubella Inner-Ear Warning Glow
    const earMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.0,
      roughness: 0.3,
    });
    const earL = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.036, 10, 18), skinMat);
    earL.position.set(-0.08, -0.1, 0.72);
    earL.scale.set(0.72, 1.15, 0.65);
    const earR = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.036, 10, 18), skinMat);
    earR.position.set(-0.08, -0.1, -0.72);
    earR.scale.set(0.72, 1.15, 0.65);
    const snhlGlowL = new THREE.Mesh(new THREE.RingGeometry(0.13, 0.19, 24), earMat);
    snhlGlowL.position.copy(earL.position);
    snhlGlowL.position.z += 0.03;
    const snhlGlowR = new THREE.Mesh(new THREE.RingGeometry(0.13, 0.19, 24), earMat);
    snhlGlowR.position.copy(earR.position);
    snhlGlowR.position.z -= 0.03;
    snhlGlowR.rotation.y = Math.PI;
    headPivot.add(earL, earR, snhlGlowL, snhlGlowR);

    // 4 Pharyngeal Arches visible Weeks 5–8 folding into neck
    const archesGroup = new THREE.Group();
    archesGroup.position.set(0.24, 0.6, 0.1);
    for (let i = 0; i < 4; i++) {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(0.32 - i * 0.036, 0.048, 10, 22, Math.PI),
        archMat
      );
      arch.rotation.set(Math.PI / 2, 0, -Math.PI / 2);
      arch.position.set(0.05 - i * 0.03, -i * 0.11, 0);
      archesGroup.add(arch);
    }
    fetusRoot.add(archesGroup);

    // Visible Translucent Cardiac Window & Beating Multi-Chambered Fetal Heart (~140 BPM)
    const heartGroup = new THREE.Group();
    heartGroup.position.set(0.18, 0.16, 0.22);
    const heartMat = new THREE.MeshPhysicalMaterial({
      color: 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 0.58,
      roughness: 0.24,
      clearcoat: 0.85,
    });
    const ventricle = new THREE.Mesh(new THREE.SphereGeometry(0.24, 22, 18), heartMat);
    ventricle.scale.set(1.12, 0.96, 0.88);
    const atrium = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 14), heartMat);
    atrium.position.set(-0.08, 0.18, 0.08);
    const septalGlowMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const septalGlow = new THREE.Mesh(new THREE.SphereGeometry(0.38, 20, 16), septalGlowMat);
    heartGroup.add(ventricle, atrium, septalGlow);
    fetusRoot.add(heartGroup);

    // Articulated Multi-Segment Limbs with Digital Rays/Fingers
    const armL = buildFetalLimb(skinMat, true, 1);
    armL.root.position.set(-0.08, 0.42, 0.44);
    armL.root.rotation.set(0.18, 0.2, 0.72);
    armL.distalPivot.rotation.set(-0.2, 0.0, 0.88);

    const armR = buildFetalLimb(skinMat, true, -1);
    armR.root.position.set(-0.08, 0.42, -0.44);
    armR.root.rotation.set(-0.18, -0.2, 0.72);
    armR.distalPivot.rotation.set(0.2, 0.0, 0.88);

    const legL = buildFetalLimb(skinMat, false, 1);
    legL.root.position.set(0.06, -0.82, 0.34);
    legL.root.rotation.set(0.12, 0.1, 1.05);
    legL.distalPivot.rotation.set(0.0, 0.0, -1.25);

    const legR = buildFetalLimb(skinMat, false, -1);
    legR.root.position.set(0.06, -0.82, -0.34);
    legR.root.rotation.set(-0.12, -0.1, 1.05);
    legR.distalPivot.rotation.set(0.0, 0.0, -1.25);

    fetusRoot.add(armL.root, armR.root, legL.root, legR.root);

    // Open Dorsal Lumbar Neural Tube Defect (Valproate Spina Bifida)
    const spinaBifidaSac = new THREE.Mesh(new THREE.SphereGeometry(0.35, 22, 18), ntdSacMat);
    spinaBifidaSac.position.set(-0.95, -0.35, 0);
    spinaBifidaSac.scale.set(0.9, 1.25, 0.82);
    fetusRoot.add(spinaBifidaSac);

    // Vascularized Discoid Placenta + Twisted Helical Umbilical Cord
    const placentaGroup = new THREE.Group();
    placentaGroup.position.set(2.38, -0.22, -0.28);
    const placentaDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.04, 0.36, 36).rotateZ(Math.PI / 2),
      new THREE.MeshStandardMaterial({
        map: placentaMaps.map,
        bumpMap: placentaMaps.bumpMap,
        bumpScale: 0.04,
        roughness: 0.56,
        metalness: 0.05,
      })
    );
    placentaGroup.add(placentaDisc);
    fetusRoot.add(placentaGroup);

    // Main umbilical curve (Wharton's jelly translucent outer sheath + 2 helical vessels!)
    const cordSpinePts = [
      new THREE.Vector3(0.34, -0.58, 0.08),
      new THREE.Vector3(1.05, -0.92, 0.25),
      new THREE.Vector3(1.68, -0.38, -0.05),
      new THREE.Vector3(2.3, -0.22, -0.26),
    ];
    const umbilicalCurve = new THREE.CatmullRomCurve3(cordSpinePts);
    const jellyMat = new THREE.MeshPhysicalMaterial({
      color: 0xf7d2cb,
      roughness: 0.16,
      clearcoat: 0.85,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const jellySheath = new THREE.Mesh(new THREE.TubeGeometry(umbilicalCurve, 36, 0.115, 14, false), jellyMat);
    fetusRoot.add(jellySheath);

    const buildHelicalVessel = (phaseOffset: number, colorHex: number, radius: number) => {
      const pts: THREE.Vector3[] = [];
      const frames = umbilicalCurve.computeFrenetFrames(44, false);
      const p = new THREE.Vector3();
      for (let i = 0; i <= 44; i++) {
        const t = i / 44;
        umbilicalCurve.getPointAt(t, p);
        const ang = t * Math.PI * 10 + phaseOffset;
        p.addScaledVector(frames.normals[i], Math.cos(ang) * 0.055);
        p.addScaledVector(frames.binormals[i], Math.sin(ang) * 0.055);
        pts.push(p.clone());
      }
      return new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 44, radius, 8, false),
        new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: colorHex,
          emissiveIntensity: 0.28,
          roughness: 0.3,
        })
      );
    };
    const umbVein = buildHelicalVessel(0, 0xef4444, 0.036);
    const umbArtA = buildHelicalVessel(Math.PI * 0.8, 0x3b82f6, 0.025);
    const umbArtB = buildHelicalVessel(Math.PI * 1.45, 0x6366f1, 0.025);
    fetusRoot.add(umbVein, umbArtA, umbArtB);

    const flowBeadGeo = new THREE.SphereGeometry(0.068, 10, 10);
    const flowBeadMat = new THREE.MeshBasicMaterial({ color: 0xff6b81 });
    const flowBeads = Array.from({ length: 7 }, () => {
      const b = new THREE.Mesh(flowBeadGeo, flowBeadMat);
      fetusRoot.add(b);
      return b;
    });

    const lblFetus = createLabelSprite('Placenta & Cord', '2 Arteries · 1 Vein', '#f43f5e', 300);
    lblFetus.position.set(2.3, 1.18, -0.25);
    fetusRoot.add(lblFetus);

    const lblDefect = createLabelSprite('TERATOGEN ALERT', 'Morphology Affected', '#f43f5e', 310);
    lblDefect.position.set(-1.35, 1.98, 0.3);
    lblDefect.visible = false;
    scene.add(lblDefect);

    let elapsed = 0;
    let rafId = 0;
    let lastTime = performance.now();
    let disposed = false;

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const w = weekRef.current;
      const ter = teratogenRef.current;

      cleavageGroup.visible = w <= 2;
      neurulaGroup.visible = w === 3 || w === 4;
      fetusRoot.visible = w >= 5;

      // Gentle vernix micro-particle drift
      vernixParticles.rotation.y += dt * 0.035;
      vernixParticles.rotation.x = Math.sin(elapsed * 0.25) * 0.08;

      // Phase A: Cleavage Divisions (Weeks 1–2)
      if (cleavageGroup.visible) {
        cleavageGroup.rotation.y += dt * 0.32;
        const activeCells = w === 1 ? 4 : 16;
        const spread = w === 1 ? 0.36 : 0.72;
        blastomeres.forEach((b, i) => {
          b.visible = i < activeCells;
          const dir = b.userData.dir as THREE.Vector3;
          const pulse = 1.0 + Math.sin(elapsed * 2.2 + i) * 0.04;
          b.position.copy(dir).multiplyScalar(spread);
          b.scale.setScalar((w === 1 ? 1.18 : 0.72) * pulse);
        });
      }

      // Phase B: Neural Groove Folding (Weeks 3–4)
      if (neurulaGroup.visible) {
        neurulaGroup.rotation.y = Math.sin(elapsed * 0.42) * 0.32;
        const isValp = ter === 'valproate';
        const closeFactor = w === 3 ? 0.25 : isValp ? 0.15 : 1.0;
        const spreadX = THREE.MathUtils.lerp(0.18, 0.0, closeFactor);
        leftFold.position.x = -spreadX;
        rightFold.position.x = spreadX;
        neuralMat.color.setHex(isValp ? 0xf43f5e : 0x38bdf8);
        neuralMat.emissive.setHex(isValp ? 0xe11d48 : 0x0284c7);
        ntdSacNeurula.visible = isValp;
        if (isValp) {
          ntdSacNeurula.scale.setScalar(1.0 + Math.sin(elapsed * 5.0) * 0.1);
        }
      }

      // Phase C: Sculpted Fetus (Weeks 5–38)
      if (fetusRoot.visible) {
        const growth = THREE.MathUtils.clamp((w - 5) / 33, 0, 1);
        const baseScale = THREE.MathUtils.lerp(0.76, 1.22, growth);
        fetusRoot.scale.setScalar(baseScale);
        fetusRoot.position.y = Math.sin(elapsed * 1.05) * 0.07;
        fetusRoot.rotation.y = Math.sin(elapsed * 0.32) * 0.18;

        // Subtle head-to-body ratio evolution (large embryonic head shrinking relatively toward term)
        headPivot.scale.setScalar(THREE.MathUtils.lerp(1.12, 0.88, growth));

        // Subtle chest practice breathing motion (Weeks 16–38)
        const breathAmp = w >= 16 ? 0.032 : 0.0;
        const breath = 1.0 + Math.sin(elapsed * 1.8) * breathAmp;
        torsoMesh.scale.set(breath, 1.0, breath);

        // Pharyngeal arches prominent Weeks 5–8
        archesGroup.visible = w <= 9;
        archesGroup.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.2, THREE.MathUtils.clamp((w - 5) / 4, 0, 1)));

        // Realistic double-pulse beating fetal heart (~140 BPM default)
        const stageInfo = getGestationStage(w);
        const bpm = Math.max(96, stageInfo.fhrBpm || 140);
        const phase = (elapsed * (bpm / 60)) % 1;
        const lub = Math.exp(-Math.pow((phase - 0.12) * 14, 2)) * 0.18;
        const dub = Math.exp(-Math.pow((phase - 0.28) * 18, 2)) * 0.11;
        heartGroup.scale.setScalar((1.0 + lub + dub) * THREE.MathUtils.lerp(0.88, 1.08, growth));

        // Subtle living limb kicks & reaches (normal vs Thalidomide Phocomelia!)
        const isThal = ter === 'thalidomide';
        const limbFactor = isThal
          ? 0.28
          : THREE.MathUtils.lerp(0.45, 1.08, THREE.MathUtils.clamp((w - 5) / 14, 0, 1));
        const moveAmp = w >= 9 && !isThal ? 0.14 : 0.02;

        armL.root.scale.setScalar(limbFactor);
        armR.root.scale.setScalar(limbFactor);
        legL.root.scale.setScalar(limbFactor);
        legR.root.scale.setScalar(limbFactor);

        armL.root.rotation.z = 0.72 + Math.sin(elapsed * 1.3) * moveAmp;
        armR.root.rotation.z = 0.72 + Math.sin(elapsed * 1.3 + 1.8) * moveAmp;
        legL.root.rotation.z = 1.05 + Math.sin(elapsed * 1.6 + 0.6) * moveAmp * 1.25;
        legR.root.rotation.z = 1.05 + Math.sin(elapsed * 1.6 + 2.4) * moveAmp * 1.25;

        // Valproate Spina Bifida Lumbar Herniation
        const isValp = ter === 'valproate';
        spinaBifidaSac.visible = isValp;
        if (isValp) {
          spinaBifidaSac.scale.setScalar(0.95 + Math.sin(elapsed * 4.5) * 0.08);
        }

        // Rubella Congenital Triad: Opaque Milky Cataracts + Cardiac Septal Glow + SNHL Inner Ear Rings
        const isRub = ter === 'rubella';
        eyeLensMat.color.setHex(isRub ? 0xf8fafc : 0x162235);
        eyeLensMat.emissive.setHex(isRub ? 0xe2e8f0 : 0x000000);
        eyeLensMat.emissiveIntensity = isRub ? 0.72 : 0.0;
        septalGlowMat.opacity = isRub ? 0.35 + Math.sin(elapsed * 6.0) * 0.2 : 0.0;
        earMat.emissiveIntensity = isRub ? 0.95 + Math.sin(elapsed * 5.0) * 0.3 : 0.0;
        snhlGlowL.visible = isRub;
        snhlGlowR.visible = isRub;

        // Placenta & animated oxygenated umbilical blood pulses
        const showPlacenta = w >= 7;
        placentaGroup.visible = showPlacenta;
        jellySheath.visible = showPlacenta;
        umbVein.visible = showPlacenta;
        umbArtA.visible = showPlacenta;
        umbArtB.visible = showPlacenta;
        lblFetus.visible = showPlacenta;
        flowBeads.forEach((b, i) => {
          b.visible = showPlacenta;
          if (showPlacenta) {
            const t = (elapsed * 0.5 + i / flowBeads.length) % 1;
            umbilicalCurve.getPointAt(1 - t, b.position);
          }
        });
      }

      lblDefect.visible = ter !== 'none';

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
      controls.dispose();
      const disposedSet = new Set<{ dispose: () => void }>([
        envTex,
        fetalMaps.map,
        fetalMaps.bumpMap,
        fetalMaps.roughnessMap,
        placentaMaps.map,
        placentaMaps.bumpMap,
        vernixTex,
      ]);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Sprite) {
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
      <div className="min-h-[calc(100vh-4rem)] bg-[#07050B] text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md rounded-xl border border-slate-800 bg-[#0C121B] p-6 text-center space-y-2">
          <h1 className="text-lg font-bold">Embryology 4D Unavailable</h1>
          <p className="text-sm text-slate-400">{webglError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-[calc(100vh-4rem)] min-h-[540px] w-full bg-[#07050B] overflow-hidden text-slate-100">
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Top Gestation Telemetry Ribbon */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-10 flex flex-wrap items-start justify-between gap-3">
        <div className="pointer-events-auto rounded-xl bg-[#0B0912]/92 border border-slate-800 px-4 py-2.5 max-w-md">
          <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
            <span>Womb-to-Birth 4D</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-300 font-semibold">Week {week} / 38</span>
          </div>
          <h1 className="text-sm sm:text-base font-bold text-white mt-0.5">{stage.stageName}</h1>
          <p className="text-[11px] text-slate-300 leading-snug mt-1">{stage.keyMilestone}</p>
        </div>

        <div className="pointer-events-auto rounded-xl bg-[#0B0912]/92 border border-slate-800 px-4 py-2.5 space-y-1.5 max-w-sm">
          <div className="flex items-center gap-4 font-mono tabular-nums">
            <div>
              <div className="text-[10px] text-slate-400">FHR</div>
              <div className="text-base font-bold text-rose-400">
                {stage.fhrBpm > 0 ? `${stage.fhrBpm} BPM` : '—'}
              </div>
            </div>
            <div className="h-6 w-px bg-slate-800" />
            <div>
              <div className="text-[10px] text-slate-400">LENGTH (CRL)</div>
              <div className="text-base font-bold text-sky-400">{stage.crlCm} cm</div>
            </div>
            <div className="h-6 w-px bg-slate-800" />
            <div>
              <div className="text-[10px] text-slate-400">EST. WT</div>
              <div className="text-base font-bold text-emerald-300">
                {stage.weightG >= 1000 ? `${(stage.weightG / 1000).toFixed(2)} kg` : `${stage.weightG} g`}
              </div>
            </div>
          </div>

          {teratogen !== 'none' && (
            <div
              className="flex items-start gap-1.5 text-[11px] rounded-lg border px-2.5 py-1.5"
              style={{
                borderColor: activeTeratogen.accentHex,
                backgroundColor: 'rgba(15, 23, 42, 0.7)',
              }}
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: activeTeratogen.accentHex }} />
              <div>
                <div className="font-semibold text-white">
                  {activeTeratogen.defectTitle}{' '}
                  <span className="font-mono text-[10px] text-slate-400">
                    ({activeTeratogen.windowLabel})
                  </span>
                </div>
                <p className="text-slate-300 leading-snug">{activeTeratogen.pearl}</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[min(940px,95vw)] w-full pointer-events-none">
        <button
          type="button"
          onClick={() => setHudOpen((v) => !v)}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-[#0B0912]/92 border border-slate-700 text-[11px] font-medium text-slate-300 hover:text-white"
        >
          {hudOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          {hudOpen ? 'Hide Controls' : 'Show Controls'}
        </button>

        {hudOpen && (
          <div className="pointer-events-auto w-full rounded-xl bg-[#0B0912]/95 border border-slate-700/90 px-4 py-3 space-y-2.5 shadow-2xl">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsAutoPlaying((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-medium text-white whitespace-nowrap shrink-0"
              >
                {isAutoPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isAutoPlaying ? 'Pause' : 'Play 4D'}
              </button>

              <div className="flex-1 flex flex-col gap-1 min-w-0">
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>Wk 1 (Cleavage)</span>
                  <span className="text-amber-300 font-bold">Week {week}</span>
                  <span>Wk 38 (Term)</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={38}
                  value={week}
                  onChange={(e) => setWeek(Number(e.target.value))}
                  aria-label="Gestation week slider"
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsAutoPlaying(false);
                  setWeek(6);
                  setTeratogen('none');
                }}
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 shrink-0"
                title="Reset to Week 6 Normal"
                aria-label="Reset to Week 6 Normal"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2">
              <div className="flex flex-wrap items-center gap-1">
                {([
                  [2, 'Wk 2 Zygote'],
                  [4, 'Wk 4 Neural'],
                  [6, 'Wk 6 Heart'],
                  [12, 'Wk 12 Limbs'],
                  [34, 'Wk 34 Fetus'],
                ] as Array<[number, string]>).map(([wk, label]) => (
                  <button
                    key={wk}
                    type="button"
                    onClick={() => setWeek(wk)}
                    className={`px-2 py-1 rounded text-[11px] font-mono whitespace-nowrap ${
                      week === wk ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-mono text-slate-400 uppercase mr-0.5">
                  Teratogen:
                </span>
                {(Object.keys(TERATOGENS) as TeratogenId[]).map((id) => {
                  const t = TERATOGENS[id];
                  const active = teratogen === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setTeratogen(id);
                        if (id === 'valproate' && week < 3) setWeek(4);
                        if (id === 'thalidomide' && week < 6) setWeek(10);
                        if (id === 'rubella' && week < 8) setWeek(14);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-slate-800 text-white'
                          : 'bg-transparent border-slate-800 text-slate-400 hover:text-white hover:border-slate-600'
                      }`}
                      style={active ? { borderColor: t.accentHex } : undefined}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
