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
  jumpWeek: number;
} {
  if (week <= 2) {
    return {
      stageName: 'Zygote Cleavage & Blastocyst',
      keyMilestone: 'Mitotic divisions form morula (16 cells) & implanting blastocyst.',
      crlCm: Number((0.02 + week * 0.02).toFixed(2)),
      weightG: 1,
      fhrBpm: 0,
      jumpWeek: 2,
    };
  }
  if (week <= 4) {
    return {
      stageName: 'Neural Tube Folding',
      keyMilestone: 'Notochord induces neural plate edges to elevate & fuse dorsally.',
      crlCm: Number((0.15 + (week - 2) * 0.25).toFixed(2)),
      weightG: 1,
      fhrBpm: week === 3 ? 85 : 112,
      jumpWeek: 4,
    };
  }
  if (week <= 8) {
    return {
      stageName: 'Heart Tube & Pharyngeal Arches',
      keyMilestone: 'Beating looped heart tube, 4 branchial arches & emerging limb buds.',
      crlCm: Number((0.6 + (week - 4) * 0.55).toFixed(1)),
      weightG: Math.round(1 + (week - 4) * 1.2),
      fhrBpm: Math.round(115 + (week - 4) * 14),
      jumpWeek: 6,
    };
  }
  if (week <= 18) {
    return {
      stageName: 'Limb Sculpting & Organogenesis',
      keyMilestone: 'Rapid head/body growth, lens vesicles, kidneys & umbilical cord.',
      crlCm: Number((3.0 + (week - 8) * 1.15).toFixed(1)),
      weightG: Math.round(8 + (week - 8) * 19),
      fhrBpm: Math.round(168 - (week - 8) * 1.8),
      jumpWeek: 12,
    };
  }
  return {
    stageName: 'Full Fetal Circulation (Womb-to-Birth)',
    keyMilestone: 'Ductus venosus, foramen ovale & ductus arteriosus shunt placental O₂.',
    crlCm: Number((14.5 + (week - 18) * 1.05).toFixed(1)),
    weightG: Math.round(200 + Math.pow((week - 18) / 20, 1.45) * 3200),
    fhrBpm: Math.round(150 - (week - 18) * 0.65),
    jumpWeek: 34,
  };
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

  // Smooth auto-play Week 1 -> 38 time machine progression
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
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(Math.max(container.clientWidth, 1), Math.max(container.clientHeight, 1));
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05080f);
    scene.fog = new THREE.FogExp2(0x05080f, 0.044);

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
    camera.position.set(0.0, 0.9, 8.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0.0, 0.0, 0.0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 3.0;
    controls.maxDistance = 14.0;
    controls.update();

    // Warm amniotic backlit studio lighting
    const hemi = new THREE.HemisphereLight(0xfde68a, 0x1e1b2e, 0.95);
    const key = new THREE.DirectionalLight(0xfff1e6, 2.0);
    key.position.set(4.0, 5.5, 5.2);
    const fill = new THREE.DirectionalLight(0x38bdf8, 0.85);
    fill.position.set(-4.5, 1.5, 3.0);
    const rim = new THREE.DirectionalLight(0xf472b6, 1.0);
    rim.position.set(0.0, 2.8, -5.0);
    scene.add(hemi, key, fill, rim);

    // Translucent Amniotic Sac Bubble framing the developing conceptus
    const sacMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b82f6,
      roughness: 0.14,
      metalness: 0.0,
      transparent: true,
      opacity: 0.075,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const amnioticSac = new THREE.Mesh(new THREE.SphereGeometry(3.15, 36, 28), sacMat);
    amnioticSac.renderOrder = 2;
    scene.add(amnioticSac);

    // =========================================================================
    // PHASE A (Weeks 1-2): Zygote Cleavage / Morula / Blastocyst
    // =========================================================================
    const cleavageGroup = new THREE.Group();
    scene.add(cleavageGroup);

    const zona = new THREE.Mesh(
      new THREE.SphereGeometry(1.45, 28, 22),
      new THREE.MeshPhysicalMaterial({
        color: 0xfde68a,
        transparent: true,
        opacity: 0.18,
        roughness: 0.2,
        depthWrite: false,
      })
    );
    cleavageGroup.add(zona);

    const blastomereGeo = new THREE.SphereGeometry(0.42, 20, 18);
    const blastomereMat = new THREE.MeshPhysicalMaterial({
      color: 0xf5a9b8,
      roughness: 0.35,
      metalness: 0.02,
      clearcoat: 0.35,
    });
    const blastomeres: THREE.Mesh[] = [];
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(blastomereGeo, blastomereMat);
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
    // PHASE B (Weeks 3-4): Dorsal Neural Tube Folding + Notochord
    // =========================================================================
    const neurulaGroup = new THREE.Group();
    scene.add(neurulaGroup);

    const discMat = new THREE.MeshPhysicalMaterial({
      color: 0xf1b2a6,
      roughness: 0.48,
      metalness: 0.02,
      clearcoat: 0.2,
    });
    const discBase = new THREE.Mesh(new THREE.CapsuleGeometry(0.85, 2.6, 12, 24), discMat);
    discBase.rotation.x = Math.PI / 2;
    discBase.scale.set(1.25, 1.0, 0.36);
    discBase.position.y = -0.35;
    neurulaGroup.add(discBase);

    // Neural Groove & Left/Right folding ridges closing into dorsal Neural Tube
    const neuralMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.38,
      roughness: 0.32,
      metalness: 0.15,
    });
    const leftFold = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 2.7, 16), neuralMat);
    leftFold.rotation.x = Math.PI / 2;
    const rightFold = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 2.7, 16), neuralMat);
    rightFold.rotation.x = Math.PI / 2;
    neurulaGroup.add(leftFold, rightFold);

    // Crimson Valproate Neural Tube Defect Warning Sac
    const ntdSacMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xf43f5e,
      emissiveIntensity: 0.72,
      roughness: 0.28,
    });
    const ntdSacNeurula = new THREE.Mesh(new THREE.SphereGeometry(0.38, 18, 16), ntdSacMat);
    ntdSacNeurula.position.set(0, 0.22, 0.65);
    neurulaGroup.add(ntdSacNeurula);

    // Somites flanking neural tube
    const somiteGeo = new THREE.BoxGeometry(0.28, 0.22, 0.24);
    for (let i = 0; i < 6; i++) {
      const z = -1.0 + i * 0.4;
      const sl = new THREE.Mesh(somiteGeo, discMat);
      sl.position.set(-0.62, -0.05, z);
      const sr = new THREE.Mesh(somiteGeo, discMat);
      sr.position.set(0.62, -0.05, z);
      neurulaGroup.add(sl, sr);
    }
    const lblNeurula = createLabelSprite('Neural Tube', 'Weeks 3–4 Folding', '#38bdf8', 300);
    lblNeurula.position.set(0, 1.45, 0);
    neurulaGroup.add(lblNeurula);

    // =========================================================================
    // PHASE C (Weeks 5-38): Embryo → Full Fetus + Pharyngeal Arches + Circulation
    // =========================================================================
    const fetusRoot = new THREE.Group();
    scene.add(fetusRoot);

    const tissueMat = new THREE.MeshPhysicalMaterial({
      color: 0xf3b8aa,
      roughness: 0.44,
      metalness: 0.02,
      clearcoat: 0.26,
      clearcoatRoughness: 0.35,
    });

    // Curled Spinal Torso Curve
    const spineCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.35, 1.15, 0.22),
      new THREE.Vector3(-0.62, 0.4, -0.15),
      new THREE.Vector3(-0.48, -0.5, -0.25),
      new THREE.Vector3(0.05, -1.25, 0.12),
    ]);
    const torsoMesh = new THREE.Mesh(new THREE.TubeGeometry(spineCurve, 28, 0.56, 20, false), tissueMat);
    fetusRoot.add(torsoMesh);

    // Cranium / Head
    const headPivot = new THREE.Group();
    headPivot.position.set(0.28, 1.35, 0.22);
    fetusRoot.add(headPivot);

    const skullMesh = new THREE.Mesh(new THREE.SphereGeometry(0.76, 30, 24), tissueMat);
    skullMesh.scale.set(1.0, 1.08, 1.04);
    headPivot.add(skullMesh);

    // Eyes (turn opaque milky-white for Rubella Congenital Cataracts!)
    const eyeLensMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.15,
      metalness: 0.2,
    });
    const eyeLeft = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 14), eyeLensMat);
    eyeLeft.position.set(0.62, -0.02, 0.33);
    const eyeRight = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 14), eyeLensMat);
    eyeRight.position.set(0.62, -0.02, -0.33);
    headPivot.add(eyeLeft, eyeRight);

    // Otic / Inner-Ear Warning Nodes (Rubella SNHL)
    const earMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.0,
      roughness: 0.3,
    });
    const earLeft = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 12), earMat);
    earLeft.position.set(-0.08, -0.1, 0.72);
    const earRight = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 12), earMat);
    earRight.position.set(-0.08, -0.1, -0.72);
    headPivot.add(earLeft, earRight);

    // 4 Pharyngeal (Branchial) Arches prominently sculpted in Weeks 4-8
    const archesGroup = new THREE.Group();
    archesGroup.position.set(0.32, 0.62, 0.15);
    const archMat = new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      emissive: 0xe11d48,
      emissiveIntensity: 0.16,
      roughness: 0.4,
    });
    for (let i = 0; i < 4; i++) {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(0.34 - i * 0.04, 0.055, 10, 20, Math.PI),
        archMat
      );
      arch.rotation.set(Math.PI / 2, 0, -Math.PI / 2);
      arch.position.set(0.05 - i * 0.04, -i * 0.13, 0);
      archesGroup.add(arch);
    }
    fetusRoot.add(archesGroup);

    // Beating Primitive Heart Tube / Fetal Heart + Ductus Arteriosus Shunt
    const heartMat = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      emissive: 0xbe123c,
      emissiveIntensity: 0.5,
      roughness: 0.28,
      metalness: 0.15,
    });
    const heartGroup = new THREE.Group();
    heartGroup.position.set(0.28, 0.16, 0.35);
    const heartCore = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 16), heartMat);
    heartCore.scale.set(1.15, 0.92, 0.85);
    heartGroup.add(heartCore);
    fetusRoot.add(heartGroup);

    // Ductus Arteriosus Warning Tube (glows bright red on Rubella PDA)
    const pdaMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 0.2,
      roughness: 0.25,
    });
    const ductusArteriosus = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.48, 12), pdaMat);
    ductusArteriosus.position.set(0.25, 0.42, 0.44);
    ductusArteriosus.rotation.z = 0.55;
    fetusRoot.add(ductusArteriosus);

    // Upper & Lower Limbs (truncate drastically for Thalidomide Phocomelia!)
    const limbGroupL = new THREE.Group();
    const limbGroupR = new THREE.Group();
    const armGeo = new THREE.CapsuleGeometry(0.14, 0.72, 8, 14);
    const armL = new THREE.Mesh(armGeo, tissueMat);
    armL.position.set(0.32, 0.22, 0.55);
    armL.rotation.set(0.2, 0.15, 1.05);
    const armR = new THREE.Mesh(armGeo, tissueMat);
    armR.position.set(0.32, 0.22, -0.55);
    armR.rotation.set(-0.2, -0.15, 1.05);

    const legGeo = new THREE.CapsuleGeometry(0.16, 0.82, 8, 14);
    const legL = new THREE.Mesh(legGeo, tissueMat);
    legL.position.set(0.45, -1.08, 0.34);
    legL.rotation.set(0.18, 0, -0.68);
    const legR = new THREE.Mesh(legGeo, tissueMat);
    legR.position.set(0.45, -1.08, -0.34);
    legR.rotation.set(-0.18, 0, -0.68);

    limbGroupL.add(armL, legL);
    limbGroupR.add(armR, legR);
    fetusRoot.add(limbGroupL, limbGroupR);

    // Dorsal Lumbar Spina Bifida Herniation Sac (Valproate NTD)
    const spinaBifidaSac = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 16), ntdSacMat);
    spinaBifidaSac.position.set(-0.98, -0.45, 0);
    spinaBifidaSac.scale.set(0.95, 1.15, 0.9);
    fetusRoot.add(spinaBifidaSac);

    // Discoid Placenta + Coiled Umbilical Cord + Animated Fetal Circulation Beads
    const placentaGroup = new THREE.Group();
    placentaGroup.position.set(2.45, -0.25, -0.35);
    const placentaMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.0, 0.34, 32).rotateZ(Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: 0x7f1d1d,
        emissive: 0x450a0a,
        emissiveIntensity: 0.25,
        roughness: 0.65,
      })
    );
    placentaGroup.add(placentaMesh);
    fetusRoot.add(placentaGroup);

    const umbilicalCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.35, -0.58, 0.08),
      new THREE.Vector3(1.1, -0.82, 0.28),
      new THREE.Vector3(1.68, -0.35, -0.1),
      new THREE.Vector3(2.38, -0.25, -0.32),
    ]);
    const cordMesh = new THREE.Mesh(
      new THREE.TubeGeometry(umbilicalCurve, 28, 0.1, 10, false),
      new THREE.MeshStandardMaterial({
        color: 0x991b1b,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.22,
        roughness: 0.35,
      })
    );
    fetusRoot.add(cordMesh);

    const flowBeadGeo = new THREE.SphereGeometry(0.085, 10, 10);
    const flowBeadMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    const flowBeads = Array.from({ length: 6 }, () => {
      const b = new THREE.Mesh(flowBeadGeo, flowBeadMat);
      fetusRoot.add(b);
      return b;
    });

    const lblFetus = createLabelSprite('Placenta & Cord', 'Ductus Venosus · O₂', '#f43f5e', 300);
    lblFetus.position.set(2.3, 1.15, -0.25);
    fetusRoot.add(lblFetus);

    const lblDefect = createLabelSprite('TERATOGEN ALERT', 'Pathology Active', '#f43f5e', 300);
    lblDefect.position.set(-1.35, 1.95, 0.3);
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

      // Subtle floating rotation in amniotic fluid
      amnioticSac.rotation.y += dt * 0.05;

      // Phase A: Cleavage Divisions (Week 1 -> 2)
      if (cleavageGroup.visible) {
        cleavageGroup.rotation.y += dt * 0.35;
        const activeCells = w === 1 ? 4 : 16;
        const spread = w === 1 ? 0.36 : 0.72;
        blastomeres.forEach((b, i) => {
          b.visible = i < activeCells;
          const dir = b.userData.dir as THREE.Vector3;
          const pulse = 1.0 + Math.sin(elapsed * 2.4 + i) * 0.05;
          b.position.copy(dir).multiplyScalar(spread);
          b.scale.setScalar((w === 1 ? 1.18 : 0.72) * pulse);
        });
      }

      // Phase B: Neural Tube Folding (Week 3 -> 4)
      if (neurulaGroup.visible) {
        neurulaGroup.rotation.y = Math.sin(elapsed * 0.45) * 0.35;
        const isValp = ter === 'valproate';
        const closeFactor = w === 3 ? 0.35 : isValp ? 0.25 : 1.0;
        const gapX = THREE.MathUtils.lerp(0.55, 0.14, closeFactor);
        const ridgeY = THREE.MathUtils.lerp(0.02, 0.26, closeFactor);
        leftFold.position.set(-gapX, ridgeY, 0);
        rightFold.position.set(gapX, ridgeY, 0);
        neuralMat.color.setHex(isValp ? 0xf43f5e : 0x38bdf8);
        neuralMat.emissive.setHex(isValp ? 0xe11d48 : 0x0284c7);
        ntdSacNeurula.visible = isValp;
        if (isValp) {
          ntdSacNeurula.scale.setScalar(1.0 + Math.sin(elapsed * 5.0) * 0.12);
        }
      }

      // Phase C: Embryo -> Full Fetus (Weeks 5–38)
      if (fetusRoot.visible) {
        const growth = THREE.MathUtils.clamp((w - 5) / 33, 0, 1);
        const baseScale = THREE.MathUtils.lerp(0.72, 1.24, growth);
        fetusRoot.scale.setScalar(baseScale);
        fetusRoot.position.y = Math.sin(elapsed * 1.1) * 0.08;
        fetusRoot.rotation.y = Math.sin(elapsed * 0.35) * 0.22;

        // Pharyngeal arches prominent Weeks 5–8, then fold into face/neck
        archesGroup.visible = w <= 9;
        archesGroup.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.25, THREE.MathUtils.clamp((w - 5) / 4, 0, 1)));

        // Realistic Beating Primitive/Fetal Heart
        const stageInfo = getGestationStage(w);
        const bpm = Math.max(90, stageInfo.fhrBpm || 140);
        const beat = 1.0 + Math.pow(Math.max(0, Math.sin(elapsed * (bpm / 60) * Math.PI * 2)), 4) * 0.22;
        heartGroup.scale.setScalar(beat * THREE.MathUtils.lerp(0.85, 1.15, growth));

        // Limb Growth (normal elongation vs Thalidomide Phocomelia!)
        const isThal = ter === 'thalidomide';
        const limbFactor = isThal
          ? 0.26
          : THREE.MathUtils.lerp(0.32, 1.08, THREE.MathUtils.clamp((w - 5) / 14, 0, 1));
        armL.scale.set(isThal ? 1.15 : 1.0, limbFactor, 1.0);
        armR.scale.set(isThal ? 1.15 : 1.0, limbFactor, 1.0);
        legL.scale.set(isThal ? 1.15 : 1.0, limbFactor, 1.0);
        legR.scale.set(isThal ? 1.15 : 1.0, limbFactor, 1.0);

        // Valproate Spina Bifida Lumbar Herniation
        const isValp = ter === 'valproate';
        spinaBifidaSac.visible = isValp;
        if (isValp) {
          spinaBifidaSac.scale.setScalar(0.95 + Math.sin(elapsed * 4.5) * 0.1);
        }

        // Rubella Congenital Triad: Opaque Milky Cataracts + PDA Glow + Inner Ear Warning
        const isRub = ter === 'rubella';
        eyeLensMat.color.setHex(isRub ? 0xf8fafc : 0x0f172a);
        eyeLensMat.emissive.setHex(isRub ? 0xe2e8f0 : 0x000000);
        eyeLensMat.emissiveIntensity = isRub ? 0.65 : 0.0;
        pdaMat.emissiveIntensity = isRub ? 1.15 + Math.sin(elapsed * 7.0) * 0.45 : 0.15;
        earMat.emissiveIntensity = isRub ? 0.95 + Math.sin(elapsed * 6.0) * 0.3 : 0.0;

        // Fetal Circulation Umbilical Flow Beads
        const showPlacenta = w >= 8;
        placentaGroup.visible = showPlacenta;
        cordMesh.visible = showPlacenta;
        lblFetus.visible = showPlacenta;
        flowBeads.forEach((b, i) => {
          b.visible = showPlacenta;
          if (showPlacenta) {
            const t = (elapsed * 0.55 + i / flowBeads.length) % 1;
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
      <div className="min-h-[calc(100vh-4rem)] bg-[#05080F] text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md rounded-xl border border-slate-800 bg-[#0C121B] p-6 text-center space-y-2">
          <h1 className="text-lg font-bold">Embryology 4D Unavailable</h1>
          <p className="text-sm text-slate-400">{webglError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-[calc(100vh-4rem)] min-h-[540px] w-full bg-[#05080F] overflow-hidden text-slate-100">
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Top Gestation Telemetry Ribbon */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-10 flex flex-wrap items-start justify-between gap-3">
        <div className="pointer-events-auto rounded-xl bg-[#090E18]/92 border border-slate-800 px-4 py-2.5 max-w-md">
          <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
            <span>Womb-to-Birth 4D</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-300 font-semibold">Week {week} / 38</span>
          </div>
          <h1 className="text-sm sm:text-base font-bold text-white mt-0.5">{stage.stageName}</h1>
          <p className="text-[11px] text-slate-300 leading-snug mt-1">{stage.keyMilestone}</p>
        </div>

        <div className="pointer-events-auto rounded-xl bg-[#090E18]/92 border border-slate-800 px-4 py-2.5 space-y-1.5 max-w-sm">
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
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-[#090E18]/92 border border-slate-700 text-[11px] font-medium text-slate-300 hover:text-white"
        >
          {hudOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          {hudOpen ? 'Hide Controls' : 'Show Controls'}
        </button>

        {hudOpen && (
          <div className="pointer-events-auto w-full rounded-xl bg-[#090E18]/95 border border-slate-700/90 px-4 py-3 space-y-2.5 shadow-2xl">
            {/* Gestation Slider Row */}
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

            {/* Stage Jumps & Trigger Teratogen Row */}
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
