import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Flashlight, RotateCcw } from 'lucide-react';

type LesionId = 'normal' | 'left_cn2' | 'left_cn3' | 'horner';
type PenlightAim = 'left' | 'off' | 'right' | 'swing';

interface LesionSpec {
  id: LesionId;
  label: string;
  shortLabel: string;
  rapdLabel: string;
  eyelidLeftDroop: number; // 0 = open, 1 = severe ptosis
  leftGazeYaw: number; // radians (+ outward left-eye exotropia negative X side)
  leftGazePitch: number;
  summary: string;
  classicFinding: string;
}

const LESIONS: Record<LesionId, LesionSpec> = {
  normal: {
    id: 'normal',
    label: 'Normal Pupillary Pathway',
    shortLabel: 'Normal',
    rapdLabel: 'No RAPD',
    eyelidLeftDroop: 0.0,
    leftGazeYaw: 0.0,
    leftGazePitch: 0.0,
    summary:
      'Both optic nerves (CN II), pretectal nuclei, Edinger–Westphal nuclei, and oculomotor nerves (CN III) are intact. Shining light in either eye briskly constricts both pupils equally.',
    classicFinding: 'Direct = Consensual in both eyes.',
  },
  left_cn2: {
    id: 'left_cn2',
    label: 'Left CN II Optic Nerve Lesion (Marcus Gunn Pupil)',
    shortLabel: 'Left CN II (RAPD)',
    rapdLabel: 'Left RAPD Positive',
    eyelidLeftDroop: 0.0,
    leftGazeYaw: 0.0,
    leftGazePitch: 0.0,
    summary:
      'Impaired afferent conduction in the left optic nerve. Light in the right eye constricts BOTH pupils normally; swinging light to the left eye causes BOTH pupils to paradoxically dilate.',
    classicFinding: 'Swinging flashlight sign: paradoxical dilation of Left eye.',
  },
  left_cn3: {
    id: 'left_cn3',
    label: 'Left CN III Oculomotor Palsy',
    shortLabel: 'Left CN III Palsy',
    rapdLabel: 'Efferent Defect (OS)',
    eyelidLeftDroop: 0.72,
    leftGazeYaw: -0.32,
    leftGazePitch: -0.22,
    summary:
      'Severed left oculomotor efferent leaves the left pupil fixed & blown (7.2 mm), causes severe ptosis, and pulls the left eye "down and out" via unopposed LR6 & SO4.',
    classicFinding: 'Down-and-out gaze · Ptosis · Blown non-reactive pupil.',
  },
  horner: {
    id: 'horner',
    label: "Left Horner's Syndrome",
    shortLabel: "Horner's (OS)",
    rapdLabel: 'Sympathetic Defect',
    eyelidLeftDroop: 0.28,
    leftGazeYaw: 0.0,
    leftGazePitch: 0.0,
    summary:
      'Disrupted oculosympathetic supply to the left eye causes mild ptosis, persistent miosis (smaller left pupil — anisocoria worse in the dark), and intact light reflex.',
    classicFinding: 'Triad: Ptosis · Miosis · Anhidrosis.',
  },
};

function computeExpectedPupilsMm(
  lesion: LesionId,
  aimedEye: 'left' | 'right' | 'none'
): { leftMm: number; rightMm: number; activeAfferent: 'left' | 'right' | 'none'; leftEfferentOk: boolean } {
  if (lesion === 'normal') {
    const constricted = aimedEye !== 'none';
    return {
      leftMm: constricted ? 2.3 : 5.2,
      rightMm: constricted ? 2.3 : 5.2,
      activeAfferent: aimedEye,
      leftEfferentOk: true,
    };
  }
  if (lesion === 'left_cn2') {
    if (aimedEye === 'right') {
      return { leftMm: 2.4, rightMm: 2.4, activeAfferent: 'right', leftEfferentOk: true };
    }
    if (aimedEye === 'left') {
      // Marcus Gunn paradoxical dilation on swinging to damaged optic nerve!
      return { leftMm: 5.5, rightMm: 5.5, activeAfferent: 'none', leftEfferentOk: true };
    }
    return { leftMm: 5.4, rightMm: 5.4, activeAfferent: 'none', leftEfferentOk: true };
  }
  if (lesion === 'left_cn3') {
    const lightPresent = aimedEye !== 'none';
    return {
      leftMm: 7.2, // Fixed, blown, non-reactive!
      rightMm: lightPresent ? 2.3 : 5.2,
      activeAfferent: aimedEye,
      leftEfferentOk: false,
    };
  }
  // Horner's syndrome (OS)
  const constricted = aimedEye !== 'none';
  return {
    leftMm: constricted ? 1.9 : 2.7, // Miotic baseline; anisocoria greater in dark!
    rightMm: constricted ? 2.3 : 5.2,
    activeAfferent: aimedEye,
    leftEfferentOk: true,
  };
}

function createScleraTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f2f0ec';
    ctx.fillRect(0, 0, size, size);
    // Delicate radial episcleral vessels
    for (let i = 0; i < 24; i++) {
      const y = Math.random() * size;
      ctx.strokeStyle = `rgba(185, 72, 72, ${0.12 + Math.random() * 0.14})`;
      ctx.lineWidth = 1.2 + Math.random() * 1.4;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(
        size * 0.3,
        y + (Math.random() - 0.5) * 35,
        size * 0.7,
        y + (Math.random() - 0.5) * 35,
        size,
        y + (Math.random() - 0.5) * 20
      );
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createIrisTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const grad = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.5);
    grad.addColorStop(0, '#5c3a1f');
    grad.addColorStop(0.28, '#2b6a82');
    grad.addColorStop(0.75, '#1b4965');
    grad.addColorStop(0.95, '#0b1e2d');
    grad.addColorStop(1, '#091520');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Stroma fibers
    for (let i = 0; i < 160; i++) {
      const a = (i / 160) * Math.PI * 2;
      ctx.strokeStyle =
        i % 3 === 0 ? 'rgba(130, 195, 225, 0.25)' : 'rgba(195, 145, 85, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * size * 0.14, cy + Math.sin(a) * size * 0.14);
      ctx.lineTo(
        cx + Math.cos(a + (Math.random() - 0.5) * 0.06) * size * 0.46,
        cy + Math.sin(a + (Math.random() - 0.5) * 0.06) * size * 0.46
      );
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLabelSprite(text: string, subText?: string, accentColor = '#94a3b8'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = subText ? 84 : 56;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(6, 9, 15, 0.78)';
    ctx.strokeStyle = accentColor;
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

    ctx.font = 'bold 26px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(text, canvas.width / 2, subText ? 30 : canvas.height / 2);
    if (subText) {
      ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = accentColor;
      ctx.fillText(subText, canvas.width / 2, 58);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.45, subText ? 0.48 : 0.32, 1);
  sprite.renderOrder = 6;
  return sprite;
}

function createCompositeEye(
  scleraTex: THREE.CanvasTexture,
  irisTex: THREE.CanvasTexture
): {
  root: THREE.Group;
  globePivot: THREE.Group;
  pupilMesh: THREE.Mesh;
  eyelidMesh: THREE.Mesh;
} {
  const root = new THREE.Group();
  const globePivot = new THREE.Group();
  root.add(globePivot);

  const scleraMat = new THREE.MeshPhysicalMaterial({
    map: scleraTex,
    roughness: 0.22,
    metalness: 0.0,
    clearcoat: 0.75,
    clearcoatRoughness: 0.12,
  });
  const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.82, 32, 32), scleraMat);
  globePivot.add(sclera);

  // Colored Iris disc sitting cleanly in front of the anterior sclera pole
  const irisMat = new THREE.MeshStandardMaterial({
    map: irisTex,
    roughness: 0.32,
    metalness: 0.05,
  });
  const iris = new THREE.Mesh(new THREE.CircleGeometry(0.39, 44), irisMat);
  iris.position.z = 0.822;
  globePivot.add(iris);

  // Dark limbal ring wrapping the iris-sclera junction for crisp anatomical contrast
  const limbus = new THREE.Mesh(
    new THREE.TorusGeometry(0.39, 0.02, 10, 44),
    new THREE.MeshBasicMaterial({ color: 0x0b1623 })
  );
  limbus.position.z = 0.821;
  globePivot.add(limbus);

  // Dynamic Pupil disc (scales cleanly from miotic ~1.8 mm -> blown ~7.8 mm)
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x020305 });
  const pupilMesh = new THREE.Mesh(new THREE.CircleGeometry(0.34, 40), pupilMat);
  pupilMesh.position.z = 0.832;
  globePivot.add(pupilMesh);

  // Subtle anterior corneal specular dome arching over the iris
  const corneaMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    roughness: 0.04,
    metalness: 0.0,
    transparent: true,
    opacity: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    depthWrite: false,
  });
  const cornea = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.42),
    corneaMat
  );
  cornea.rotation.x = Math.PI / 2;
  cornea.position.z = 0.59;
  cornea.renderOrder = 3;
  globePivot.add(cornea);

  // Subtle dark orbital rim ring framing the eyeball
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.92, 0.068, 14, 44),
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.72,
      metalness: 0.25,
    })
  );
  rim.position.z = 0.2;
  root.add(rim);

  // Articulated Upper Eyelid shell for Ptosis (normal: retracted high above iris; CN III/Horner's: droops forward/down)
  const lidGeo = new THREE.SphereGeometry(0.89, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const lidMat = new THREE.MeshStandardMaterial({
    color: 0x4b3b38,
    roughness: 0.76,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const eyelidMesh = new THREE.Mesh(lidGeo, lidMat);
  eyelidMesh.rotation.x = -0.62;
  root.add(eyelidMesh);

  return { root, globePivot, pupilMesh, eyelidMesh };
}

function createPenlightGroup(): { group: THREE.Group; beamMat: THREE.MeshBasicMaterial; bulbMat: THREE.MeshBasicMaterial } {
  const group = new THREE.Group();
  const barrelMat = new THREE.MeshStandardMaterial({
    color: 0x1f2937,
    roughness: 0.32,
    metalness: 0.85,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.92,
  });
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 1.05, 18), barrelMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.z = 0.62;

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.14, 18), accentMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.z = 0.08;

  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 14), bulbMat);
  bulb.position.z = 0.02;

  // Additive light beam cone aimed forward (-Z toward the eyes)
  const beamGeo = new THREE.ConeGeometry(0.68, 2.2, 24, 1, true);
  beamGeo.rotateX(Math.PI / 2);
  beamGeo.translate(0, 0, -1.1);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfef9c3,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.renderOrder = 4;

  group.add(barrel, collar, bulb, beam);
  return { group, beamMat, bulbMat };
}

export const NeuroReflexView: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [lesion, setLesion] = useState<LesionId>('normal');
  const [penlightAim, setPenlightAim] = useState<PenlightAim>('right');
  const [hudOpen, setHudOpen] = useState(true);
  const [liveReadout, setLiveReadout] = useState({
    leftMm: 2.3,
    rightMm: 2.3,
    aimed: 'right' as 'left' | 'right' | 'none',
  });
  const [webglError, setWebglError] = useState<string | null>(null);

  const lesionRef = useRef<LesionId>(lesion);
  lesionRef.current = lesion;
  const aimRef = useRef<PenlightAim>(penlightAim);
  aimRef.current = penlightAim;
  const draggingPenlightRef = useRef(false);
  const dragTargetXRef = useRef(1.65);

  const activeLesion = LESIONS[lesion];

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
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(Math.max(container.clientWidth, 1), Math.max(container.clientHeight, 1));
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x06090f);
    scene.fog = new THREE.FogExp2(0x06090f, 0.045);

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
    camera.position.set(0.0, 0.55, 7.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.0, -0.5);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 3.2;
    controls.maxDistance = 13.0;
    controls.update();

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.9);
    const key = new THREE.DirectionalLight(0xfff7ed, 1.9);
    key.position.set(3.2, 5.2, 5.6);
    const fill = new THREE.DirectionalLight(0x38bdf8, 0.85);
    fill.position.set(-4.2, 1.8, 3.5);
    const rim = new THREE.DirectionalLight(0x818cf8, 0.9);
    rim.position.set(0, 2.0, -5.0);
    scene.add(hemi, key, fill, rim);

    const disposables: Array<{ dispose: () => void }> = [envTex];
    const track = <T extends { dispose: () => void }>(res: T): T => {
      disposables.push(res);
      return res;
    };

    const scleraTex = track(createScleraTexture());
    const irisTex = track(createIrisTexture());

    // Two Composite 3D Eyes (Right Eye OD at x=-1.65 viewer's left, Left Eye OS at x=+1.65 viewer's right!)
    // Anatomical patient facing the examiner: Patient's Right (OD) is on viewer's LEFT; Patient's Left (OS) is on viewer's RIGHT.
    const eyeRightOD = createCompositeEye(scleraTex, irisTex);
    eyeRightOD.root.position.set(-1.62, 0.95, 0.35);
    scene.add(eyeRightOD.root);

    const eyeLeftOS = createCompositeEye(scleraTex, irisTex);
    eyeLeftOS.root.position.set(1.62, 0.95, 0.35);
    scene.add(eyeLeftOS.root);

    // Subtle Brainstem Silhouette below/behind the globes
    const brainstemMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x334155,
        roughness: 0.65,
        metalness: 0.05,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      })
    );
    const midbrain = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.72, 2.2, 24), brainstemMat);
    midbrain.position.set(0, -1.55, -1.35);
    midbrain.scale.set(1.25, 1.0, 0.68);
    scene.add(midbrain);

    // Optic Nerves (CN II) → Chiasm → Pretectal → Edinger-Westphal → Oculomotor (CN III)
    const cn2RightCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.62, 0.95, -0.42),
      new THREE.Vector3(-1.05, 0.2, -0.85),
      new THREE.Vector3(0.0, -0.35, -1.05),
    ]);
    const cn2LeftCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.62, 0.95, -0.42),
      new THREE.Vector3(1.05, 0.2, -0.85),
      new THREE.Vector3(0.0, -0.35, -1.05),
    ]);
    const cn3RightCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.42, -1.25, -1.25),
      new THREE.Vector3(-1.45, -0.35, -0.8),
      new THREE.Vector3(-1.72, 0.72, -0.22),
    ]);
    const cn3LeftCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.42, -1.25, -1.25),
      new THREE.Vector3(1.45, -0.35, -0.8),
      new THREE.Vector3(1.72, 0.72, -0.22),
    ]);
    const sympLeftCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.95, -2.25, -1.2),
      new THREE.Vector3(1.95, -1.15, -0.7),
      new THREE.Vector3(1.98, 0.55, -0.05),
    ]);

    const makeTube = (curve: THREE.CatmullRomCurve3, color: number, radius = 0.068) => {
      const mat = track(
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.22,
          roughness: 0.35,
          metalness: 0.2,
        })
      );
      const mesh = new THREE.Mesh(track(new THREE.TubeGeometry(curve, 24, radius, 10, false)), mat);
      scene.add(mesh);
      return { mesh, mat };
    };

    const cn2Right = makeTube(cn2RightCurve, 0x38bdf8);
    const cn2Left = makeTube(cn2LeftCurve, 0x38bdf8);
    const cn3Right = makeTube(cn3RightCurve, 0x10b981);
    const cn3Left = makeTube(cn3LeftCurve, 0x10b981);
    const sympLeft = makeTube(sympLeftCurve, 0xf59e0b, 0.045);

    // Key Brainstem Relay Nodes (Chiasm, Pretectal, Edinger-Westphal)
    const makeNode = (pos: [number, number, number], hex: number, r = 0.16) => {
      const mat = track(
        new THREE.MeshStandardMaterial({
          color: hex,
          emissive: hex,
          emissiveIntensity: 0.35,
          roughness: 0.24,
          metalness: 0.28,
        })
      );
      const mesh = new THREE.Mesh(track(new THREE.SphereGeometry(r, 16, 16)), mat);
      mesh.position.set(...pos);
      scene.add(mesh);
      return mat;
    };
    const chiasmMat = makeNode([0, -0.35, -1.05], 0x38bdf8, 0.18);
    const ewRightMat = makeNode([-0.42, -1.25, -1.25], 0x10b981, 0.15);
    const ewLeftMat = makeNode([0.42, -1.25, -1.25], 0x10b981, 0.15);

    // Crisp 3D Anatomical Labels for Eyes & Cranial Nerve Relays
    const lblOD = createLabelSprite('RIGHT (OD)', 'Patient Right', '#38bdf8');
    lblOD.position.set(-1.62, 2.15, 0.35);
    const lblOS = createLabelSprite('LEFT (OS)', 'Patient Left', '#10b981');
    lblOS.position.set(1.62, 2.15, 0.35);
    const lblChiasm = createLabelSprite('Optic Chiasm', 'CN II', '#38bdf8');
    lblChiasm.scale.set(1.18, 0.39, 1);
    lblChiasm.position.set(0, -0.02, -0.85);
    const lblEW = createLabelSprite('E–W Nuclei', 'CN III Efferent', '#10b981');
    lblEW.scale.set(1.24, 0.4, 1);
    lblEW.position.set(0, -1.82, -1.0);
    const lblSymp = createLabelSprite('Sympathetic', 'Horner Chain', '#f59e0b');
    lblSymp.scale.set(1.18, 0.38, 1);
    lblSymp.position.set(2.45, -1.2, -0.5);
    scene.add(lblOD, lblOS, lblChiasm, lblEW, lblSymp);

    // Traveling neural impulse beads
    const pulseGeo = track(new THREE.SphereGeometry(0.085, 12, 12));
    const pulseMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const pulseA = new THREE.Mesh(pulseGeo, pulseMat);
    const pulseB = new THREE.Mesh(pulseGeo, pulseMat);
    const pulseC = new THREE.Mesh(pulseGeo, pulseMat);
    scene.add(pulseA, pulseB, pulseC);

    // Draggable Virtual Swinging Penlight
    const penlight = createPenlightGroup();
    penlight.group.position.set(-1.62, 0.95, 2.35);
    scene.add(penlight.group);
    const penLightSrc = new THREE.PointLight(0xfef08a, 0.0, 6.0);
    penlight.group.add(penLightSrc);

    // Pointer drag / direct click on Left or Right eye to aim the penlight
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -2.35);
    const intersectPt = new THREE.Vector3();

    const setPointerNDC = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const isDescendantOf = (obj: THREE.Object3D | null, ancestor: THREE.Object3D): boolean => {
      let cur = obj;
      while (cur) {
        if (cur === ancestor) return true;
        cur = cur.parent;
      }
      return false;
    };

    const onPointerDown = (e: PointerEvent) => {
      setPointerNDC(e);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects([penlight.group, eyeRightOD.root, eyeLeftOS.root], true);
      if (hits.length > 0) {
        // Ignore the translucent additive light cone when clicking an eye behind it
        const solidHit = hits.find((h) => h.object.renderOrder < 4) ?? hits[0];
        const hitObj = solidHit.object;
        if (isDescendantOf(hitObj, eyeRightOD.root)) {
          setPenlightAim('right');
          aimRef.current = 'right';
        } else if (isDescendantOf(hitObj, eyeLeftOS.root)) {
          setPenlightAim('left');
          aimRef.current = 'left';
        } else if (isDescendantOf(hitObj, penlight.group)) {
          dragTargetXRef.current = penlight.group.position.x;
          draggingPenlightRef.current = true;
          controls.enabled = false;
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!draggingPenlightRef.current) return;
      setPointerNDC(e);
      raycaster.setFromCamera(pointer, camera);
      if (raycaster.ray.intersectPlane(dragPlane, intersectPt)) {
        const clampedX = THREE.MathUtils.clamp(intersectPt.x, -2.2, 2.2);
        dragTargetXRef.current = clampedX;
        if (clampedX < -0.55) aimRef.current = 'right';
        else if (clampedX > 0.55) aimRef.current = 'left';
        else aimRef.current = 'off';
      }
    };

    const onPointerUp = () => {
      if (draggingPenlightRef.current) {
        draggingPenlightRef.current = false;
        controls.enabled = true;
        setPenlightAim(aimRef.current);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    let smoothLeftMm = 2.3;
    let smoothRightMm = 2.3;
    let smoothDroop = 0;
    let smoothYaw = 0;
    let smoothPitch = 0;
    let lastReportAt = 0;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let disposed = false;

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const curLesion = lesionRef.current;
      const spec = LESIONS[curLesion];
      const curAim = aimRef.current;

      // Determine penlight target X & aimed eye
      let desiredPenX = 0;
      let aimedEye: 'left' | 'right' | 'none' = 'none';
      if (draggingPenlightRef.current) {
        desiredPenX = dragTargetXRef.current;
        aimedEye = desiredPenX < -0.55 ? 'right' : desiredPenX > 0.55 ? 'left' : 'none';
      } else if (curAim === 'swing') {
        const sw = Math.sin(elapsed * 1.4);
        desiredPenX = sw * 1.62;
        aimedEye = sw < -0.3 ? 'right' : sw > 0.3 ? 'left' : 'none';
      } else if (curAim === 'right') {
        desiredPenX = -1.62;
        aimedEye = 'right';
      } else if (curAim === 'left') {
        desiredPenX = 1.62;
        aimedEye = 'left';
      } else {
        desiredPenX = 0;
        aimedEye = 'none';
      }

      penlight.group.position.x = THREE.MathUtils.damp(penlight.group.position.x, desiredPenX, 7.5, dt);
      penlight.group.position.y = 0.95;
      penlight.group.position.z = 2.35;
      const beamOn = aimedEye !== 'none';
      penlight.beamMat.opacity = THREE.MathUtils.damp(penlight.beamMat.opacity, beamOn ? 0.28 : 0.0, 9.0, dt);
      penlight.bulbMat.color.setHex(beamOn ? 0xfef08a : 0x334155);
      penLightSrc.intensity = THREE.MathUtils.damp(penLightSrc.intensity, beamOn ? 5.5 : 0.0, 8.0, dt);

      // Compute exact physiological pupil sizes & lesion conduction states
      const physiology = computeExpectedPupilsMm(curLesion, aimedEye);
      smoothLeftMm = THREE.MathUtils.damp(smoothLeftMm, physiology.leftMm, 6.2, dt);
      smoothRightMm = THREE.MathUtils.damp(smoothRightMm, physiology.rightMm, 6.2, dt);

      // Map 1.8 mm -> 7.8 mm into pupil disc scale
      const leftScale = THREE.MathUtils.clamp((smoothLeftMm - 0.6) / 7.2, 0.16, 1.0);
      const rightScale = THREE.MathUtils.clamp((smoothRightMm - 0.6) / 7.2, 0.16, 1.0);
      eyeLeftOS.pupilMesh.scale.setScalar(leftScale);
      eyeRightOD.pupilMesh.scale.setScalar(rightScale);

      // Eyelid ptosis & CN III down-and-out gaze deviation on Left Eye (OS)
      smoothDroop = THREE.MathUtils.damp(smoothDroop, spec.eyelidLeftDroop, 5.5, dt);
      smoothYaw = THREE.MathUtils.damp(smoothYaw, spec.leftGazeYaw, 4.8, dt);
      smoothPitch = THREE.MathUtils.damp(smoothPitch, spec.leftGazePitch, 4.8, dt);
      // Normal eye: lid retracted back (-0.62 rad); severe ptosis: lid droops forward down over pupil (~+0.02 rad)
      eyeLeftOS.eyelidMesh.rotation.x = -0.62 + smoothDroop * 0.72;
      eyeLeftOS.globePivot.rotation.set(smoothPitch, smoothYaw, 0);

      // Highlight intact vs lesioned brainstem neural tracts
      cn2Right.mat.color.setHex(0x38bdf8);
      cn2Right.mat.emissive.setHex(0x38bdf8);
      cn2Right.mat.emissiveIntensity = physiology.activeAfferent === 'right' ? 1.1 : 0.22;

      cn2Left.mat.color.setHex(curLesion === 'left_cn2' ? 0xf43f5e : 0x38bdf8);
      cn2Left.mat.emissive.setHex(curLesion === 'left_cn2' ? 0xf43f5e : 0x38bdf8);
      cn2Left.mat.emissiveIntensity =
        curLesion === 'left_cn2' ? 0.85 : physiology.activeAfferent === 'left' ? 1.1 : 0.22;

      cn3Right.mat.color.setHex(0x10b981);
      cn3Right.mat.emissiveIntensity = physiology.activeAfferent !== 'none' ? 0.95 : 0.2;

      cn3Left.mat.color.setHex(curLesion === 'left_cn3' ? 0xf43f5e : 0x10b981);
      cn3Left.mat.emissive.setHex(curLesion === 'left_cn3' ? 0xf43f5e : 0x10b981);
      cn3Left.mat.emissiveIntensity =
        curLesion === 'left_cn3' ? 0.85 : physiology.activeAfferent !== 'none' ? 0.95 : 0.2;

      sympLeft.mat.color.setHex(curLesion === 'horner' ? 0xf43f5e : 0xf59e0b);
      sympLeft.mat.emissive.setHex(curLesion === 'horner' ? 0xf43f5e : 0xf59e0b);
      sympLeft.mat.emissiveIntensity = curLesion === 'horner' ? 0.85 : 0.25;

      chiasmMat.emissiveIntensity = physiology.activeAfferent !== 'none' ? 1.0 : 0.2;
      ewRightMat.emissiveIntensity = physiology.activeAfferent !== 'none' ? 1.0 : 0.2;
      ewLeftMat.emissiveIntensity =
        physiology.activeAfferent !== 'none' && physiology.leftEfferentOk ? 1.0 : 0.2;

      // Animate traveling neural action potential pulses
      const pulseT = (elapsed * 1.1) % 1;
      if (physiology.activeAfferent !== 'none') {
        const affCurve = physiology.activeAfferent === 'right' ? cn2RightCurve : cn2LeftCurve;
        affCurve.getPointAt(pulseT, pulseA.position);
        pulseA.visible = true;
        cn3RightCurve.getPointAt(pulseT, pulseB.position);
        pulseB.visible = true;
        if (physiology.leftEfferentOk) {
          cn3LeftCurve.getPointAt(pulseT, pulseC.position);
          pulseC.visible = true;
        } else {
          pulseC.visible = false;
        }
      } else {
        pulseA.visible = false;
        pulseB.visible = false;
        pulseC.visible = false;
      }

      if (now - lastReportAt > 120) {
        lastReportAt = now;
        setLiveReadout({
          leftMm: smoothLeftMm,
          rightMm: smoothRightMm,
          aimed: aimedEye,
        });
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
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      const disposedSet = new Set<{ dispose: () => void }>(disposables);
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
          <h1 className="text-lg font-bold">Neuro-Reflex Lab Unavailable</h1>
          <p className="text-sm text-slate-400">{webglError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-[calc(100vh-4rem)] min-h-[540px] w-full bg-[#06090F] overflow-hidden text-slate-100">
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Top Neuro-Ophthalmology Readout Ribbon */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-10 flex flex-wrap items-start justify-between gap-3">
        <div className="pointer-events-auto rounded-xl bg-[#0A0F18]/92 border border-slate-800 px-4 py-2.5 max-w-md">
          <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
            <span>Neuro-Reflex Lab</span>
            <span aria-hidden="true">·</span>
            <span className={lesion === 'normal' ? 'text-emerald-400' : 'text-rose-400'}>
              {activeLesion.rapdLabel}
            </span>
          </div>
          <h1 className="text-sm sm:text-base font-bold text-white mt-0.5">
            {activeLesion.label}
          </h1>
          <p className="text-[11px] text-slate-300 leading-snug mt-1">
            {activeLesion.summary}
          </p>
        </div>

        <div className="pointer-events-auto rounded-xl bg-[#0A0F18]/92 border border-slate-800 px-4 py-2.5 flex items-center gap-5 font-mono tabular-nums">
          <div>
            <div className="text-[10px] text-slate-400">RIGHT (OD)</div>
            <div className="text-lg font-bold text-sky-400">
              {liveReadout.rightMm.toFixed(1)} <span className="text-[11px] text-slate-400">mm</span>
            </div>
          </div>
          <div className="h-7 w-px bg-slate-800" />
          <div>
            <div className="text-[10px] text-slate-400">LEFT (OS)</div>
            <div
              className={`text-lg font-bold ${
                lesion === 'left_cn3' ? 'text-rose-400' : 'text-emerald-400'
              }`}
            >
              {liveReadout.leftMm.toFixed(1)} <span className="text-[11px] text-slate-400">mm</span>
            </div>
          </div>
          <div className="h-7 w-px bg-slate-800 hidden sm:block" />
          <div className="hidden sm:block">
            <div className="text-[10px] text-slate-400">PENLIGHT</div>
            <div className="text-sm font-bold text-amber-300 uppercase">
              {liveReadout.aimed === 'none'
                ? 'Ambient Dark'
                : liveReadout.aimed === 'right'
                  ? 'Right Eye'
                  : 'Left Eye'}
            </div>
          </div>
        </div>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[min(960px,95vw)] w-full pointer-events-none">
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
            {/* Lesion Selector */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(Object.keys(LESIONS) as LesionId[]).map((id) => {
                const active = id === lesion;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setLesion(id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                      active
                        ? id === 'normal'
                          ? 'bg-emerald-950/70 border-emerald-400 text-emerald-100'
                          : 'bg-rose-950/70 border-rose-400 text-rose-100'
                        : 'bg-transparent border-slate-800 text-slate-400 hover:text-white hover:border-slate-600'
                    }`}
                  >
                    {LESIONS[id].shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Virtual Swinging Penlight Aim */}
            <div className="flex items-center gap-1 border-l border-slate-800 pl-2.5">
              <Flashlight className="w-3.5 h-3.5 text-amber-300 mr-0.5 shrink-0" />
              {([
                ['right', 'Right OD'],
                ['off', 'Dark'],
                ['left', 'Left OS'],
                ['swing', 'Auto Swing'],
              ] as Array<[PenlightAim, string]>).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setPenlightAim(mode)}
                  className={`px-2.5 py-1 rounded text-[11px] font-mono whitespace-nowrap ${
                    penlightAim === mode
                      ? 'bg-amber-400 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setLesion('normal');
                  setPenlightAim('right');
                }}
                className="ml-1 p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300"
                title="Reset to Normal Pathway"
                aria-label="Reset to Normal Pathway"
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
