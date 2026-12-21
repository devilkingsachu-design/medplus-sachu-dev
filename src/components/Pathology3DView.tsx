import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Info,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';

type PathologyModelId = 'atherosclerosis' | 'cirrhosis' | 'lvh';

interface StageDetail {
  range: [number, number];
  name: string;
  keyChange: string;
  microscopy: string;
  clinical: string;
}

interface PathologySpec {
  id: PathologyModelId;
  shortTitle: string;
  title: string;
  organSubtitle: string;
  metricLabel: string;
  metricUnit: string;
  computeMetric: (t: number) => string;
  stages: StageDetail[];
}

const PATHOLOGY_SPECS: PathologySpec[] = [
  {
    id: 'atherosclerosis',
    shortTitle: 'Coronary Atherosclerosis',
    title: 'Coronary Artery Atherosclerosis',
    organSubtitle: 'Cutaway cross-section · Tunica intima, media & lumen',
    metricLabel: 'Luminal Stenosis',
    metricUnit: '%',
    computeMetric: (t) => String(Math.round(Math.min(97, Math.pow(t, 1.15) * 96))),
    stages: [
      {
        range: [0, 0.25],
        name: 'Healthy Vessel',
        keyChange: 'Wide patent lumen with thin, glistening intact endothelium and unobstructed laminar blood flow.',
        microscopy: 'Single endothelial cell layer over thin subendothelial matrix; organized smooth muscle in tunica media.',
        clinical: 'Normal myocardial oxygen supply-demand balance even during peak exertion.',
      },
      {
        range: [0.25, 0.52],
        name: 'Early · Fatty Streak',
        keyChange: 'Subendothelial accumulation of oxidized LDL and lipid-laden macrophages (foam cells) forms a flat yellow streak.',
        microscopy: 'Intimal foam cells, T-lymphocytes, and extracellular lipid droplets without significant luminal obstruction.',
        clinical: 'Asymptomatic and potentially reversible with aggressive LDL lowering and lifestyle control.',
      },
      {
        range: [0.52, 0.78],
        name: 'Progressive · Fibrous Plaque',
        keyChange: 'Eccentric fibrofatty atheroma narrows the lumen (>60%) with a dense collagen cap and necrotic lipid core.',
        microscopy: 'Migrated smooth muscle cells deposit collagen/elastin cap over cholesterol clefts and dystrophic calcification.',
        clinical: 'Exertional stable angina classically appears once stenosis crosses ~70% (critical stenosis).',
      },
      {
        range: [0.78, 1.01],
        name: 'End-Stage · Plaque Rupture & Thrombus',
        keyChange: 'Thin inflamed fibrous cap ruptures, exposing pro-thrombotic necrotic core and triggering an occlusive red thrombus.',
        microscopy: 'Fissured cap, platelet-fibrin mesh trapping RBCs, dense macrophage shoulder infiltrate, microcalcifications.',
        clinical: 'Acute Coronary Syndrome / ST-Elevation Myocardial Infarction (STEMI) — urgent reperfusion indicated.',
      },
    ],
  },
  {
    id: 'cirrhosis',
    shortTitle: 'Liver Cirrhosis',
    title: 'Liver Cirrhosis Progression',
    organSubtitle: 'Anterior bi-lobed liver · Lobular surface, gallbladder & portal hilum',
    metricLabel: 'Fibrosis Index',
    metricUnit: '/4',
    computeMetric: (t) => `F${Math.min(4, Math.floor(t * 4.99))}`,
    stages: [
      {
        range: [0, 0.25],
        name: 'Healthy Liver',
        keyChange: 'Smooth, glistening reddish-brown capsule with sharp anterior border and soft uniform parenchyma.',
        microscopy: 'Intact hexagonal hepatic lobules radiating from central veins toward portal triads.',
        clinical: 'Normal synthetic (albumin, clotting factors) and detoxification functions.',
      },
      {
        range: [0.25, 0.52],
        name: 'Early · Fatty Steatosis',
        keyChange: 'Enlarged, greasy yellow-tan hepatomegaly with blunted rounded inferior edges from triglyceride accumulation.',
        microscopy: 'Large clear macrovesicular fat vacuoles displacing hepatocyte nuclei to the periphery.',
        clinical: 'Often silent or mild RUQ fullness; largely reversible if alcohol/metabolic insult ceases.',
      },
      {
        range: [0.52, 0.78],
        name: 'Progressive · Bridging Fibrosis',
        keyChange: 'Activated hepatic stellate cells lay down pale fibrous collagen septa causing surface mottling and early retraction.',
        microscopy: 'Portal-to-portal and portal-to-central collagen bands disrupting normal sinusoidal blood flow.',
        clinical: 'Rising transaminases, early portal hypertension, and mild coagulopathy.',
      },
      {
        range: [0.78, 1.01],
        name: 'End-Stage · Micronodular Cirrhosis',
        keyChange: 'Shrunken, firm, knobby tan-ochre liver packed with uniform (<3 mm) regenerative nodules encased in dense scars.',
        microscopy: 'Loss of normal architecture; regenerative hepatocyte nodules separated by thick fibrotic bands.',
        clinical: 'Portal hypertension (varices, ascites, splenomegaly), jaundice, hepatic encephalopathy, HCC risk.',
      },
    ],
  },
  {
    id: 'lvh',
    shortTitle: 'LVH & Heart Failure',
    title: 'Left Ventricular Hypertrophy & Failure',
    organSubtitle: 'Coronal cutaway myocardium · LV wall, septum, valves & aorta',
    metricLabel: 'Est. EF',
    metricUnit: '%',
    computeMetric: (t) => {
      if (t <= 0.4) return String(Math.round(62 + t * 10));
      const drop = (t - 0.4) / 0.6;
      return String(Math.round(66 - drop * 44));
    },
    stages: [
      {
        range: [0, 0.25],
        name: 'Healthy Myocardium',
        keyChange: 'Balanced elliptical LV cavity, crisp muscular walls (~10 mm), normal valve annuli, and vigorous systolic ejection.',
        microscopy: 'Parallel branching cardiomyocytes with intercalated discs and delicate interstitial capillary network.',
        clinical: 'Normal ejection fraction (~60–65%) and compliant diastolic filling.',
      },
      {
        range: [0.25, 0.52],
        name: 'Early · Concentric LVH',
        keyChange: 'Pressure overload (HTN / aortic stenosis) drives sarcomeres added in parallel, markedly thickening wall inward.',
        microscopy: 'Enlarged hypertrophied myocytes with hyperchromatic "boxcar" nuclei; reduced luminal cavity volume.',
        clinical: 'Diastolic dysfunction with S4 gallop; preserved EF initially while myocardial O2 demand climbs.',
      },
      {
        range: [0.52, 0.78],
        name: 'Progressive · Decompensating Wall',
        keyChange: 'Relative ischemia causes patchy subendocardial fibrosis, stiffer relaxation, and early eccentric cavity expansion.',
        microscopy: 'Interstitial collagen deposition, focal myocyte apoptosis, and capillary rarefaction.',
        clinical: 'Exertional dyspnea, orthopnea, elevated BNP, and transition toward reduced EF.',
      },
      {
        range: [0.78, 1.01],
        name: 'End-Stage · Dilated Failure',
        keyChange: 'Ballooned, thin-walled, flabby spherical LV with pale fibrotic myocardium and stretched mitral annulus.',
        microscopy: 'Extensive replacement fibrosis, attenuated myofibers, and mural thrombus vulnerability.',
        clinical: 'HFrEF (EF ~20–25%), pulmonary edema, functional mitral regurgitation, cardiogenic shock risk.',
      },
    ],
  },
];

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Simple deterministic pseudo-noise for organic nodularity & fibrosis maps. */
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Generates subtle organic procedural bump map (CanvasTexture) for PBR organ surfaces. */
function createOrganicBumpTexture(mode: 'vessel' | 'liver' | 'myocardium'): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const v = y / size;
        let val = 0.5;
        if (mode === 'liver') {
          const n1 = Math.sin(u * Math.PI * 16) * Math.cos(v * Math.PI * 16) * 0.25;
          const n2 = Math.sin((u * 26 + v * 14) * Math.PI) * 0.18;
          const fine = (hash2(x * 0.4, y * 0.4) - 0.5) * 0.22;
          val = clamp(0.5 + n1 + n2 + fine, 0, 1);
        } else if (mode === 'vessel') {
          val = clamp(
            0.5 +
              Math.sin(v * Math.PI * 30) * 0.16 +
              Math.sin(u * Math.PI * 10 + v * 4) * 0.12 +
              (hash2(x * 0.5, y * 0.5) - 0.5) * 0.14,
            0,
            1
          );
        } else {
          // Striated cardiac muscle fibers
          val = clamp(
            0.5 +
              Math.sin((u * 28 + Math.sin(v * 6) * 1.4) * Math.PI) * 0.22 +
              Math.cos(v * Math.PI * 18) * 0.10 +
              (hash2(x * 0.35, y * 0.35) - 0.5) * 0.12,
            0,
            1
          );
        }
        const byte = Math.round(val * 255);
        const idx = (y * size + x) * 4;
        img.data[idx] = byte;
        img.data[idx + 1] = byte;
        img.data[idx + 2] = byte;
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Creates radial contact shadow plane texture (no external URLs). */
function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.68)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  return new THREE.CanvasTexture(canvas);
}

/** Creates a procedural fibrous mottling albedo canvas for liver progression. */
function createLiverAlbedoCanvas(): {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  draw: (stage: number) => void;
} {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;

  // Precompute deterministic cellular nodule pattern
  const centers: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 64; i++) {
    centers.push({
      x: hash2(i * 1.7, 3.1) * size,
      y: hash2(5.3, i * 2.3) * size,
    });
  }

  let lastQuantized = -1;
  const draw = (stage: number) => {
    const q = Math.round(stage * 40);
    if (q === lastQuantized) return;
    lastQuantized = q;
    const t = q / 40;

    // Healthy mahogany -> Fatty yellow-tan -> Fibrotic brown -> Micronodular ochre-tan
    let r = 132;
    let g = 46;
    let b = 42;
    if (t < 0.36) {
      const k = t / 0.36;
      r = lerp(132, 196, k);
      g = lerp(46, 146, k);
      b = lerp(42, 72, k);
    } else if (t < 0.72) {
      const k = (t - 0.36) / 0.36;
      r = lerp(196, 168, k);
      g = lerp(146, 112, k);
      b = lerp(72, 62, k);
    } else {
      const k = (t - 0.72) / 0.28;
      r = lerp(168, 178, k);
      g = lerp(112, 134, k);
      b = lerp(62, 76, k);
    }

    ctx.fillStyle = `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
    ctx.fillRect(0, 0, size, size);

    // Draw subtle fatty droplets during steatosis
    const fatAlpha = Math.sin(clamp(t / 0.65, 0, 1) * Math.PI) * 0.28;
    if (fatAlpha > 0.02) {
      ctx.fillStyle = `rgba(244, 214, 128, ${fatAlpha.toFixed(2)})`;
      for (let i = 0; i < 95; i++) {
        const fx = hash2(i * 4.1, 1.2) * size;
        const fy = hash2(2.7, i * 3.3) * size;
        const fr = 4 + hash2(i, i * 0.7) * 9;
        ctx.beginPath();
        ctx.arc(fx, fy, fr, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Draw pale collagen fibrotic bands & micronodules (0.4 -> 1.0)
    const fibStrength = smoothstep(0.35, 0.95, t);
    if (fibStrength > 0.02) {
      ctx.strokeStyle = `rgba(226, 206, 170, ${(fibStrength * 0.55).toFixed(2)})`;
      ctx.lineWidth = 1.2 + fibStrength * 2.2;
      for (let i = 0; i < 24; i++) {
        const c1 = centers[i];
        const c2 = centers[(i * 7 + 5) % centers.length];
        ctx.beginPath();
        ctx.moveTo(c1.x, c1.y);
        ctx.quadraticCurveTo(
          (c1.x + c2.x) * 0.5 + (hash2(i, 9) - 0.5) * 32,
          (c1.y + c2.y) * 0.5 + (hash2(9, i) - 0.5) * 32,
          c2.x,
          c2.y
        );
        ctx.stroke();
      }

      // Micronodular highlights
      for (let i = 0; i < centers.length; i++) {
        const c = centers[i];
        const nr = 5 + hash2(i * 3.2, 7.4) * 7;
        ctx.fillStyle = `rgba(198, 152, 92, ${(fibStrength * 0.48).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(c.x, c.y, nr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(228, 212, 182, ${(fibStrength * 0.5).toFixed(2)})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }

    texture.needsUpdate = true;
  };

  draw(0);
  return { canvas, texture, draw };
}

/** Module-scope pre-allocated math helpers (zero GC in loop). */
const _dummy = new THREE.Object3D();
const _cTmpA = new THREE.Color();
const _cTmpB = new THREE.Color();
const _cTmpC = new THREE.Color();

export const Pathology3DView: React.FC = () => {
  const [modelId, setModelId] = useState<PathologyModelId>('atherosclerosis');
  const [stage, setStage] = useState<number>(0); // 0..1 continuous slider
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [dockOpen, setDockOpen] = useState<boolean>(true);
  const [notesOpen, setNotesOpen] = useState<boolean>(false);

  const spec = useMemo(
    () => PATHOLOGY_SPECS.find((p) => p.id === modelId) ?? PATHOLOGY_SPECS[0],
    [modelId]
  );

  const activeStageDetail = useMemo(() => {
    return (
      spec.stages.find((s) => stage >= s.range[0] && stage < s.range[1]) ??
      spec.stages[spec.stages.length - 1]
    );
  }, [spec, stage]);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const modelIdRef = useRef<PathologyModelId>(modelId);
  const stageRef = useRef<number>(stage);
  modelIdRef.current = modelId;
  stageRef.current = stage;

  const requestRenderRef = useRef<() => void>(() => {});
  const resetCamRef = useRef<() => void>(() => {});

  // Smooth auto time-lapse playback when Play is active
  useEffect(() => {
    if (!isPlaying) return;
    let last = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setStage((prev) => {
        const next = prev + dt * 0.14; // ~7 seconds 0% -> 100%
        if (next >= 1) {
          setIsPlaying(false);
          return 1;
        }
        return next;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying]);

  useEffect(() => {
    requestRenderRef.current();
  }, [modelId, stage]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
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
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const initW = Math.max(container.clientWidth, 1);
    const initH = Math.max(container.clientHeight, 1);
    renderer.setSize(initW, initH);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090D14');
    scene.fog = new THREE.FogExp2('#090D14', 0.085);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(38, initW / initH, 0.1, 40);
    camera.position.set(0.0, 1.35, 4.35);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.1, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.0;
    controls.maxDistance = 8.5;
    controls.maxPolarAngle = Math.PI * 0.88;
    controls.update();

    resetCamRef.current = () => {
      camera.position.set(0.0, 1.35, 4.35);
      controls.target.set(0, 0.1, 0);
      controls.update();
      requestRender();
    };

    // Studio 3-point warm/cool lighting rig
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.3);
    keyLight.position.set(3.2, 4.6, 3.8);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -3.2;
    keyLight.shadow.camera.right = 3.2;
    keyLight.shadow.camera.top = 3.2;
    keyLight.shadow.camera.bottom = -3.2;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.15);
    rimLight.position.set(-3.4, 2.0, -3.0);
    scene.add(rimLight);

    const disposables: Array<{ dispose: () => void }> = [envTex];
    const track = <T extends { dispose: () => void }>(res: T): T => {
      disposables.push(res);
      return res;
    };

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const vesselBump = track(createOrganicBumpTexture('vessel'));
    vesselBump.anisotropy = maxAniso;
    const liverBump = track(createOrganicBumpTexture('liver'));
    liverBump.anisotropy = maxAniso;
    const myoBump = track(createOrganicBumpTexture('myocardium'));
    myoBump.anisotropy = maxAniso;
    const shadowTex = track(createContactShadowTexture());

    // Grounded museum pathology stage disc & contact shadow
    const stageMat = track(
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.78, metalness: 0.15 })
    );
    const stageDisc = new THREE.Mesh(track(new THREE.CylinderGeometry(2.15, 2.28, 0.10, 64)), stageMat);
    stageDisc.position.y = -1.16;
    stageDisc.receiveShadow = true;
    scene.add(stageDisc);

    const rimRing = new THREE.Mesh(
      track(new THREE.RingGeometry(2.12, 2.15, 64)),
      track(
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.25,
          side: THREE.DoubleSide,
        })
      )
    );
    rimRing.rotation.x = -Math.PI / 2;
    rimRing.position.y = -1.105;
    scene.add(rimRing);

    const shadowPlane = new THREE.Mesh(
      track(new THREE.PlaneGeometry(3.5, 3.5)),
      track(
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.65,
        })
      )
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -1.10;
    scene.add(shadowPlane);

    // =========================================================================
    // MODEL 1: CORONARY ARTERY ATHEROSCLEROSIS (Cutaway Cylinder + Plaque + Thrombus + RBCs)
    // =========================================================================
    const arteryGroup = new THREE.Group();
    arteryGroup.position.set(0, 0.12, 0);
    arteryGroup.rotation.set(0.32, 0.35, 0.0);
    scene.add(arteryGroup);

    const adventitiaMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xd98a82,
        roughness: 0.68,
        metalness: 0.0,
        bumpMap: vesselBump,
        bumpScale: 0.025,
        side: THREE.DoubleSide,
      })
    );
    const mediaMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xb93c46,
        roughness: 0.45,
        metalness: 0.0,
        bumpMap: vesselBump,
        bumpScale: 0.015,
        side: THREE.DoubleSide,
      })
    );
    const intimaMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xe6a1a4,
        roughness: 0.28,
        clearcoat: 0.45,
        clearcoatRoughness: 0.3,
        side: THREE.DoubleSide,
      })
    );

    // Open upper-front cutaway arc (facing camera cleanly so lumen narrowing is unmistakable)
    const arteryLen = 2.6;
    const outerGeo = track(new THREE.CylinderGeometry(0.95, 0.95, arteryLen, 48, 1, true, Math.PI * 0.22, Math.PI * 1.56));
    outerGeo.rotateZ(Math.PI / 2);
    const outerMesh = new THREE.Mesh(outerGeo, adventitiaMat);
    outerMesh.castShadow = true;
    arteryGroup.add(outerMesh);

    const mediaGeo = track(new THREE.CylinderGeometry(0.84, 0.84, arteryLen - 0.04, 48, 1, true, Math.PI * 0.22, Math.PI * 1.56));
    mediaGeo.rotateZ(Math.PI / 2);
    arteryGroup.add(new THREE.Mesh(mediaGeo, mediaMat));

    const intimaGeo = track(new THREE.CylinderGeometry(0.75, 0.75, arteryLen - 0.06, 48, 1, true, Math.PI * 0.22, Math.PI * 1.56));
    intimaGeo.rotateZ(Math.PI / 2);
    arteryGroup.add(new THREE.Mesh(intimaGeo, intimaMat));

    // Cut-face end rings so vessel walls read as thick anatomical muscle
    const cutRingGeo = track(new THREE.RingGeometry(0.75, 0.95, 48, 1, Math.PI * 0.22, Math.PI * 1.56));
    const cutWallMat = track(
      new THREE.MeshStandardMaterial({ color: 0x9f2c38, roughness: 0.55, side: THREE.DoubleSide })
    );
    const leftCap = new THREE.Mesh(cutRingGeo, cutWallMat);
    leftCap.rotation.y = -Math.PI / 2;
    leftCap.position.x = -arteryLen / 2;
    arteryGroup.add(leftCap);

    const rightCap = new THREE.Mesh(cutRingGeo, cutWallMat);
    rightCap.rotation.y = Math.PI / 2;
    rightCap.position.x = arteryLen / 2;
    arteryGroup.add(rightCap);

    // Eccentric Lipid Atheroma Plaque sitting along the bottom-back inner wall
    const plaqueMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xe6c858,
        roughness: 0.58,
        clearcoat: 0.15,
        bumpMap: vesselBump,
        bumpScale: 0.04,
      })
    );
    const plaqueGeo = track(new THREE.SphereGeometry(0.74, 40, 28));
    plaqueGeo.scale(1.48, 0.92, 0.96);
    const plaqueMesh = new THREE.Mesh(plaqueGeo, plaqueMat);
    plaqueMesh.position.set(0, -0.78, -0.10);
    arteryGroup.add(plaqueMesh);

    // Pale Fibrous Cap draped over the lipid core
    const fibCapMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xede6d6,
        roughness: 0.42,
        clearcoat: 0.22,
        transparent: true,
        opacity: 0.0,
      })
    );
    const fibCapGeo = track(new THREE.SphereGeometry(0.77, 36, 22, 0, Math.PI * 2, 0, Math.PI * 0.55));
    fibCapGeo.scale(1.45, 0.85, 0.94);
    const fibCapMesh = new THREE.Mesh(fibCapGeo, fibCapMat);
    fibCapMesh.position.set(0, -0.76, -0.10);
    arteryGroup.add(fibCapMesh);

    // Calcified plaque specks (InstancedMesh)
    const calcGeo = track(new THREE.DodecahedronGeometry(0.055, 0));
    const calcMat = track(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.32, metalness: 0.05 }));
    const calcCount = 26;
    const calcInst = new THREE.InstancedMesh(calcGeo, calcMat, calcCount);
    calcInst.frustumCulled = false;
    arteryGroup.add(calcInst);
    const calcBase = Array.from({ length: calcCount }, (_, i) => ({
      x: (hash2(i * 2.1, 1.3) - 0.5) * 1.4,
      y: -0.45 + hash2(3.7, i) * 0.35,
      z: (hash2(i, 5.9) - 0.5) * 0.65 - 0.08,
      s: 0.65 + hash2(i * 0.7, 9.1) * 0.85,
    }));

    // Occlusive Crimson Thrombus Clot erupting at end-stage (> 0.68)
    const thrombusMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x5c0912,
        roughness: 0.35,
        clearcoat: 0.75,
        clearcoatRoughness: 0.25,
        bumpMap: liverBump,
        bumpScale: 0.08,
      })
    );
    const thrombusGeo = track(new THREE.IcosahedronGeometry(0.60, 3));
    const tPosAttr = thrombusGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tPosAttr.count; i++) {
      const vx = tPosAttr.getX(i);
      const vy = tPosAttr.getY(i);
      const vz = tPosAttr.getZ(i);
      const bump = 1 + Math.sin(vx * 7 + vy * 5) * 0.14 + Math.cos(vz * 8) * 0.12;
      tPosAttr.setXYZ(i, vx * bump * 1.25, vy * bump * 0.92, vz * bump * 0.95);
    }
    thrombusGeo.computeVertexNormals();
    const thrombusMesh = new THREE.Mesh(thrombusGeo, thrombusMat);
    thrombusMesh.position.set(0.05, 0.10, 0.02);
    arteryGroup.add(thrombusMesh);

    // Animated Erythrocytes (RBC biconcave discs via InstancedMesh)
    const rbcGeo = track(new THREE.CylinderGeometry(0.075, 0.075, 0.028, 16));
    const rbcMat = track(
      new THREE.MeshPhysicalMaterial({ color: 0xc81d25, roughness: 0.32, clearcoat: 0.55 })
    );
    const rbcCount = 28;
    const rbcInst = new THREE.InstancedMesh(rbcGeo, rbcMat, rbcCount);
    rbcInst.frustumCulled = false;
    arteryGroup.add(rbcInst);
    const rbcData = Array.from({ length: rbcCount }, (_, i) => ({
      offset: i / rbcCount,
      angle: hash2(i, 4.4) * Math.PI * 2,
      rad: 0.08 + hash2(2.2, i) * 0.38,
      rotSpeed: 0.6 + hash2(i, 8.8) * 1.4,
    }));

    // =========================================================================
    // MODEL 2: LIVER CIRRHOSIS PROGRESSION (Anatomical Bi-Lobed Wedge + Nodules + Gallbladder)
    // =========================================================================
    const liverGroup = new THREE.Group();
    liverGroup.position.set(0, 0.08, 0);
    scene.add(liverGroup);

    const liverAlbedo = createLiverAlbedoCanvas();
    track(liverAlbedo.texture);

    const liverMat = track(
      new THREE.MeshPhysicalMaterial({
        map: liverAlbedo.texture,
        bumpMap: liverBump,
        bumpScale: 0.015,
        roughness: 0.36,
        clearcoat: 0.42,
        clearcoatRoughness: 0.35,
        metalness: 0.0,
      })
    );

    const liverGeo = track(new THREE.SphereGeometry(1.0, 56, 40));
    const liverPos = liverGeo.attributes.position as THREE.BufferAttribute;
    const liverBasePositions = new Float32Array(liverPos.array.length);
    const liverSeedValues = new Float32Array(liverPos.count);

    for (let i = 0; i < liverPos.count; i++) {
      let x = liverPos.getX(i);
      let y = liverPos.getY(i);
      let z = liverPos.getZ(i);

      // Sculpt authentic anatomical right lobe (large, rounded) & tapered left lobe
      const rightWeight = smoothstep(-0.2, 0.85, -x);
      x *= 1.48;
      y *= 0.56 + rightWeight * 0.34;
      z *= 0.68 + rightWeight * 0.16;

      // Taper inferior anterior edge & slant lower margin diagonally upward to the left
      if (y < 0) {
        y += x * 0.24;
        z *= 0.82 + smoothstep(-0.8, 0.0, y) * 0.18;
      }
      // Subtle diaphragmatic dome superiorly
      if (y > 0) {
        y += Math.exp(-Math.pow(x + 0.55, 2) * 1.1) * 0.16;
      }
      // Subtle falciform groove indentation
      const falciform = Math.exp(-Math.pow(x - 0.18, 2) * 28.0) * (z > 0 ? 1 : 0.2);
      z -= falciform * 0.065;
      y -= falciform * 0.03;

      liverBasePositions[i * 3] = x;
      liverBasePositions[i * 3 + 1] = y;
      liverBasePositions[i * 3 + 2] = z;
      liverSeedValues[i] =
        Math.sin(x * 18.0) * Math.cos(y * 19.0) * Math.sin(z * 17.0) +
        Math.cos(x * 31.0 + y * 23.0) * 0.45;
      liverPos.setXYZ(i, x, y, z);
    }
    liverGeo.computeVertexNormals();
    const liverMesh = new THREE.Mesh(liverGeo, liverMat);
    liverMesh.castShadow = true;
    liverGroup.add(liverMesh);

    // Gallbladder peeking beneath right lobe
    const gbMat = track(
      new THREE.MeshPhysicalMaterial({ color: 0x3b6e4c, roughness: 0.35, clearcoat: 0.45 })
    );
    const gbMesh = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.14, 0.28, 12, 20)), gbMat);
    gbMesh.position.set(-0.42, -0.58, 0.34);
    gbMesh.rotation.set(0.55, 0.1, -0.35);
    liverGroup.add(gbMesh);

    // Falciform ligament fibrous strip
    const falcMat = track(
      new THREE.MeshStandardMaterial({ color: 0xe6ded0, roughness: 0.62, side: THREE.DoubleSide })
    );
    const falcStrip = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 0.92, 0.42)), falcMat);
    falcStrip.position.set(0.18, 0.08, 0.56);
    falcStrip.rotation.z = -0.14;
    liverGroup.add(falcStrip);

    // Portal Vein & Hepatic Artery stumps at hilum
    const pvMat = track(new THREE.MeshStandardMaterial({ color: 0x385792, roughness: 0.48 }));
    const pvMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.13, 0.55, 20)), pvMat);
    pvMesh.position.set(0.08, -0.45, -0.32);
    pvMesh.rotation.x = 0.6;
    liverGroup.add(pvMesh);

    // Regenerative surface micronodules (InstancedMesh scaling up in cirrhosis)
    const noduleGeo = track(new THREE.SphereGeometry(0.075, 10, 8));
    const noduleMat = track(
      new THREE.MeshStandardMaterial({ color: 0xb58643, roughness: 0.68, bumpMap: liverBump, bumpScale: 0.03 })
    );
    const noduleCount = 120;
    const noduleInst = new THREE.InstancedMesh(noduleGeo, noduleMat, noduleCount);
    noduleInst.frustumCulled = false;
    liverGroup.add(noduleInst);

    const noduleIndices = Array.from({ length: noduleCount }, (_, i) => {
      return Math.floor(hash2(i * 5.7, 2.3) * liverPos.count);
    });

    // =========================================================================
    // MODEL 3: LEFT VENTRICULAR HYPERTROPHY & FAILURE (Coronal Cutaway Chamber)
    // =========================================================================
    const heartGroup = new THREE.Group();
    heartGroup.position.set(0, 0.10, 0);
    scene.add(heartGroup);

    const myoMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xa62c38,
        roughness: 0.42,
        clearcoat: 0.36,
        clearcoatRoughness: 0.38,
        bumpMap: myoBump,
        bumpScale: 0.03,
        side: THREE.DoubleSide,
      })
    );
    const cavityMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x450b13,
        roughness: 0.35,
        clearcoat: 0.5,
        side: THREE.DoubleSide,
      })
    );

    // Outer cutaway LV + RV silhouette bowl (using LatheGeometry hemisphere slice)
    const outerLvGeo = track(new THREE.SphereGeometry(1.0, 44, 32, Math.PI * 0.16, Math.PI * 1.68, 0.12, Math.PI * 0.88));
    outerLvGeo.rotateY(Math.PI * 0.5);
    const outerLvMesh = new THREE.Mesh(outerLvGeo, myoMat);
    outerLvMesh.castShadow = true;
    heartGroup.add(outerLvMesh);

    const innerLvGeo = track(new THREE.SphereGeometry(0.68, 40, 28, Math.PI * 0.16, Math.PI * 1.68, 0.12, Math.PI * 0.88));
    innerLvGeo.rotateY(Math.PI * 0.5);
    const innerLvMesh = new THREE.Mesh(innerLvGeo, cavityMat);
    heartGroup.add(innerLvMesh);

    // Cutaway muscular wall ring facing camera (shows wall thickening vs thinning unmistakably!)
    const wallRingMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xb83642,
        roughness: 0.48,
        bumpMap: myoBump,
        bumpScale: 0.04,
        side: THREE.DoubleSide,
      })
    );
    const wallRingGroup = new THREE.Group();
    heartGroup.add(wallRingGroup);
    let wallRingMesh = new THREE.Mesh(track(new THREE.RingGeometry(0.68, 1.0, 56)), wallRingMat);
    wallRingMesh.position.z = 0.0;
    wallRingGroup.add(wallRingMesh);

    // Mitral / Aortic annulus collar & ascending aorta stump
    const aortaMat = track(new THREE.MeshPhysicalMaterial({ color: 0xc94f4c, roughness: 0.45, clearcoat: 0.25 }));
    const aortaStump = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.28, 0.72, 24)), aortaMat);
    aortaStump.position.set(0.18, 1.12, -0.05);
    aortaStump.rotation.z = -0.18;
    heartGroup.add(aortaStump);

    const paMat = track(new THREE.MeshPhysicalMaterial({ color: 0x3b679e, roughness: 0.48 }));
    const paStump = new THREE.Mesh(track(new THREE.CylinderGeometry(0.19, 0.22, 0.58, 22)), paMat);
    paStump.position.set(-0.28, 1.04, 0.08);
    paStump.rotation.z = 0.28;
    heartGroup.add(paStump);

    const annulusRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.46, 0.055, 14, 36)),
      track(new THREE.MeshStandardMaterial({ color: 0xe6d9c5, roughness: 0.55 }))
    );
    annulusRing.position.set(0, 0.74, -0.04);
    annulusRing.rotation.x = Math.PI / 2;
    heartGroup.add(annulusRing);

    // Two subtle papillary muscles inside the cavity
    const papMat = track(new THREE.MeshStandardMaterial({ color: 0x8f2430, roughness: 0.52 }));
    const pap1 = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.08, 0.26, 8, 12)), papMat);
    pap1.position.set(-0.26, -0.24, -0.18);
    pap1.rotation.z = -0.25;
    heartGroup.add(pap1);
    const pap2 = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.08, 0.26, 8, 12)), papMat);
    pap2.position.set(0.24, -0.28, -0.18);
    pap2.rotation.z = 0.25;
    heartGroup.add(pap2);

    // Pre-compile shaders on real GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let lastWallKey = '';
    let lastLiverMorphQ = -1;
    let rafId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let smoothStage = stageRef.current;
    let elapsed = 0;
    let lastTick = performance.now();

    function applyPathologyMorph(activeId: PathologyModelId, t: number, timeSec: number) {
      arteryGroup.visible = activeId === 'atherosclerosis';
      liverGroup.visible = activeId === 'cirrhosis';
      heartGroup.visible = activeId === 'lvh';

      if (activeId === 'atherosclerosis') {
        // 0% -> 66%: Plaque grows steadily, fibrous cap thickens & calcifies
        const plaqueGrow = smoothstep(0.08, 0.72, t);
        plaqueMesh.visible = plaqueGrow > 0.01;
        plaqueMesh.scale.set(
          1.45,
          lerp(0.04, 0.96, plaqueGrow),
          lerp(0.35, 0.98, plaqueGrow)
        );
        plaqueMesh.position.y = lerp(-0.84, -0.44, plaqueGrow);
        _cTmpA.set('#facc15');
        _cTmpB.set('#c49a3a');
        plaqueMat.color.copy(_cTmpA).lerp(_cTmpB, smoothstep(0.45, 0.9, t));

        // Fibrous cap appears during progressive stage and cracks back slightly at rupture
        const capVis = smoothstep(0.32, 0.65, t);
        const rupture = smoothstep(0.76, 1.0, t);
        fibCapMat.opacity = capVis * (1 - rupture * 0.35);
        fibCapMesh.scale.set(1.42, lerp(0.08, 0.88, capVis), lerp(0.38, 0.95, capVis));
        fibCapMesh.position.y = lerp(-0.82, -0.42, capVis);

        // Calcification nodules appear from 45% onward
        const calcScale = smoothstep(0.45, 0.88, t);
        for (let i = 0; i < calcCount; i++) {
          const cb = calcBase[i];
          const s = cb.s * calcScale;
          _dummy.position.set(cb.x, cb.y + plaqueGrow * 0.14, cb.z);
          _dummy.scale.set(s, s, s);
          _dummy.rotation.set(i * 0.5, i * 0.8, 0);
          _dummy.updateMatrix();
          calcInst.setMatrixAt(i, _dummy.matrix);
        }
        calcInst.instanceMatrix.needsUpdate = true;

        // Occlusive Thrombus erupts during rupture (72% -> 100%)
        const clot = smoothstep(0.68, 0.98, t);
        thrombusMesh.visible = clot > 0.01;
        thrombusMesh.scale.set(clot * 1.15, clot * 0.92, clot * 0.88);
        thrombusMesh.position.y = lerp(-0.18, 0.12, clot);

        // Intima & Media subtly dull/stiffen under disease
        _cTmpA.set('#e8a3a7');
        _cTmpB.set('#b97d75');
        intimaMat.color.copy(_cTmpA).lerp(_cTmpB, t);

        // RBCs slow dramatically as stenosis chokes the lumen
        const flowSpeed = lerp(1.1, 0.08, smoothstep(0.25, 0.96, t));
        const lumenClearance = lerp(0.42, 0.06, plaqueGrow);
        for (let i = 0; i < rbcCount; i++) {
          const d = rbcData[i];
          const prog = (d.offset + timeSec * flowSpeed * 0.25) % 1;
          const x = (prog - 0.5) * (arteryLen + 0.15);
          const nearPlaque = Math.exp(-Math.pow(x / 0.85, 2));
          const yShift = nearPlaque * plaqueGrow * 0.34;
          const radScale = 1 - nearPlaque * plaqueGrow * 0.52;
          _dummy.position.set(
            x,
            yShift + Math.sin(d.angle) * d.rad * radScale * lumenClearance * 2.0,
            Math.cos(d.angle) * d.rad * radScale * 0.65
          );
          _dummy.rotation.set(timeSec * d.rotSpeed, d.angle, Math.PI / 2);
          _dummy.scale.setScalar(1);
          _dummy.updateMatrix();
          rbcInst.setMatrixAt(i, _dummy.matrix);
        }
        rbcInst.instanceMatrix.needsUpdate = true;
      }

      if (activeId === 'cirrhosis') {
        liverAlbedo.draw(t);
        const q = Math.round(t * 40);
        if (q !== lastLiverMorphQ) {
          lastLiverMorphQ = q;
          // Early steatosis swells slightly (+10%), end-stage cirrhosis shrinks (-16%)
          const swell = t < 0.38 ? lerp(1.0, 1.12, t / 0.38) : lerp(1.12, 0.84, (t - 0.38) / 0.62);
          const nodAmp = smoothstep(0.40, 1.0, t) * 0.075;
          for (let i = 0; i < liverPos.count; i++) {
            const bx = liverBasePositions[i * 3];
            const by = liverBasePositions[i * 3 + 1];
            const bz = liverBasePositions[i * 3 + 2];
            const disp = 1 + liverSeedValues[i] * nodAmp;
            liverPos.setXYZ(i, bx * swell * disp, by * swell * disp, bz * swell * disp);
          }
          liverPos.needsUpdate = true;
          liverGeo.computeVertexNormals();

          liverMat.bumpScale = lerp(0.014, 0.14, smoothstep(0.32, 1.0, t));
          liverMat.roughness = lerp(0.30, 0.72, smoothstep(0.40, 1.0, t));
          liverMat.clearcoat = lerp(0.50, 0.06, smoothstep(0.40, 1.0, t));

          // Update surface micronodules
          const nodScale = smoothstep(0.48, 1.0, t);
          for (let i = 0; i < noduleCount; i++) {
            const idx = noduleIndices[i];
            const nx = liverPos.getX(idx);
            const ny = liverPos.getY(idx);
            const nz = liverPos.getZ(idx);
            const s = nodScale * (0.45 + hash2(i * 1.9, 6.2) * 0.85);
            _dummy.position.set(nx, ny, nz);
            _dummy.scale.set(s, s * 0.72, s);
            _dummy.rotation.set(0, i, 0);
            _dummy.updateMatrix();
            noduleInst.setMatrixAt(i, _dummy.matrix);
          }
          noduleInst.instanceMatrix.needsUpdate = true;

          // Portal vein engorges in end-stage portal hypertension
          const pvScale = lerp(1.0, 1.55, smoothstep(0.55, 1.0, t));
          pvMesh.scale.set(pvScale, 1, pvScale);
        }
      }

      if (activeId === 'lvh') {
        // Phase 0 -> 0.42: Concentric hypertrophy (wall thickens, inner cavity shrinks)
        // Phase 0.42 -> 1.0: Dilated decompensated failure (outer balloons, wall thins!)
        let outerR = 1.0;
        let innerR = 0.66;
        if (t <= 0.42) {
          const k = t / 0.42;
          outerR = lerp(1.0, 1.12, k);
          innerR = lerp(0.66, 0.44, k); // thick concentric wall!
        } else {
          const k = (t - 0.42) / 0.58;
          outerR = lerp(1.12, 1.38, k); // dilated ballooned chamber!
          innerR = lerp(0.44, 1.16, k); // thin flabby failing wall!
        }

        const beatRate = lerp(1.15, 1.85, t); // compensatory tachycardia in failure
        const beatAmp = lerp(0.055, 0.018, smoothstep(0.35, 1.0, t)); // weak contractility in failure!
        const pulse = 1 + Math.sin(timeSec * beatRate * Math.PI * 2) * beatAmp;

        outerLvMesh.scale.set(outerR * pulse * 0.94, outerR * pulse * 1.06, outerR * pulse * 0.94);
        innerLvMesh.scale.set(
          (innerR / 0.68) * pulse * 0.94,
          (innerR / 0.68) * pulse * 1.06,
          (innerR / 0.68) * pulse * 0.94
        );
        wallRingGroup.scale.set(pulse * 0.94, pulse * 1.06, 1);

        const wallKey = `${Math.round(outerR * 50)}_${Math.round(innerR * 50)}`;
        if (wallKey !== lastWallKey) {
          lastWallKey = wallKey;
          const oldGeo = wallRingMesh.geometry;
          const nextGeo = new THREE.RingGeometry(Math.max(0.2, innerR), Math.max(innerR + 0.08, outerR), 56);
          wallRingMesh.geometry = nextGeo;
          oldGeo.dispose();
        }

        // Healthy rich crimson -> Beefy dark red (LVH) -> Pale fibrotic mauve-brown (Failure)
        if (t <= 0.42) {
          _cTmpA.set('#a82c38');
          _cTmpB.set('#801a23');
          _cTmpC.copy(_cTmpA).lerp(_cTmpB, t / 0.42);
        } else {
          _cTmpA.set('#801a23');
          _cTmpB.set('#75545c');
          _cTmpC.copy(_cTmpA).lerp(_cTmpB, (t - 0.42) / 0.58);
        }
        myoMat.color.copy(_cTmpC);
        wallRingMat.color.copy(_cTmpC).offsetHSL(0, 0, 0.05);
        myoMat.roughness = lerp(0.36, 0.72, smoothstep(0.45, 1.0, t));

        // Annulus dilates in HFrEF causing functional mitral regurgitation
        const annScale = lerp(1.0, 1.38, smoothstep(0.48, 1.0, t));
        annulusRing.scale.setScalar(annScale);
        annulusRing.position.y = outerR * 0.72;
        aortaStump.position.y = outerR * 1.05;
        paStump.position.y = outerR * 0.98;
      }
    }

    function afterDraw(cb: () => void) {
      if (disposed) return;
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          rafId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            try {
              if (sync) gl.deleteSync(sync);
            } catch {
              // ignore
            }
            return;
          }
          const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (st === gl.UNSIGNALED) {
            rafId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            rafId = window.setTimeout(cb, 80);
          }
        };
        rafId = window.setTimeout(poll, 5);
      } catch {
        rafId = window.setTimeout(cb, 80);
      }
    }

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      rafId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTick) / 1000));
        lastTick = now;
        elapsed += dt;

        smoothStage = THREE.MathUtils.damp(smoothStage, stageRef.current, 10, dt);
        applyPathologyMorph(modelIdRef.current, smoothStage, elapsed);

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          // Continuous gentle motion for RBC flow / heartbeat on real GPU; paced on software GL
          if (renderDirty || Math.abs(smoothStage - stageRef.current) > 0.002) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    requestRenderRef.current = requestRender;
    controls.addEventListener('change', requestRender);

    // Lightweight continuous animation ticker for RBC blood flow & cardiac pulsation
    let animLoopId = 0;
    const pulseLoop = () => {
      if (disposed) return;
      if (modelIdRef.current === 'atherosclerosis' || modelIdRef.current === 'lvh') {
        requestRender();
      }
      if (isSoftwareGl) {
        afterDraw(() => {
          if (!disposed) animLoopId = window.setTimeout(pulseLoop, 180);
        });
      } else {
        animLoopId = requestAnimationFrame(pulseLoop);
      }
    };
    if (!isSoftwareGl) {
      animLoopId = requestAnimationFrame(pulseLoop);
    }

    const ro = new ResizeObserver(() => {
      if (disposed) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    ro.observe(container);

    // Initial render
    applyPathologyMorph(modelIdRef.current, smoothStage, 0);
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(rafId);
      cancelAnimationFrame(animLoopId);
      clearTimeout(animLoopId);
      ro.disconnect();
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      for (const item of disposables) {
        item.dispose();
      }
      wallRingMesh.geometry.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const stagePct = Math.round(stage * 100);
  const metricValue = spec.computeMetric(stage);

  return (
    <div className="relative h-[calc(100vh-4rem)] w-full bg-[#090D14] text-slate-100 overflow-hidden">
      {/* Isolated Full-Bleed WebGL Canvas */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Minimal Top-Left Specimen Title & Live Metric */}
      <div className="pointer-events-none absolute top-4 left-4 z-10 max-w-md space-y-1">
        <div className="text-[11px] font-mono text-sky-400">
          3D Pathology · {activeStageDetail.name}
        </div>
        <h1 className="text-lg sm:text-xl font-bold text-white font-display leading-tight">
          {spec.title}
        </h1>
        <p className="text-xs text-slate-400">{spec.organSubtitle}</p>
        <div className="pt-1 flex items-baseline gap-2 font-mono tabular-nums">
          <span className="text-2xl font-bold text-white">
            {metricValue}
            <span className="text-xs text-slate-400 ml-0.5">{spec.metricUnit}</span>
          </span>
          <span className="text-xs text-slate-400">{spec.metricLabel}</span>
        </div>
      </div>

      {/* Top-Right Compact Actions (Reset + Pathology Notes Toggle) */}
      <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setNotesOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#0F172A] border border-slate-700 hover:border-sky-500 text-slate-200 transition-colors whitespace-nowrap"
        >
          <Info className="w-3.5 h-3.5 text-sky-400" />
          <span>{notesOpen ? 'Hide Notes' : 'Stage Notes'}</span>
        </button>
        <button
          type="button"
          onClick={() => resetCamRef.current()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#0F172A] border border-slate-700 hover:border-slate-500 text-slate-200 transition-colors whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Reset</span>
        </button>
      </div>

      {/* Optional Pathology Stage Details Card */}
      {notesOpen && (
        <div className="absolute top-14 right-4 z-20 w-[min(360px,calc(100vw-32px))] rounded-xl bg-[#0F172A]/95 border border-slate-700 p-4 space-y-2.5 text-xs shadow-2xl">
          <div className="font-semibold text-white text-sm">{activeStageDetail.name}</div>
          <div>
            <div className="text-[11px] font-mono text-sky-400 mb-0.5">Gross Morphology</div>
            <p className="text-slate-300 leading-relaxed">{activeStageDetail.keyChange}</p>
          </div>
          <div>
            <div className="text-[11px] font-mono text-amber-400 mb-0.5">Microscopy</div>
            <p className="text-slate-300 leading-relaxed">{activeStageDetail.microscopy}</p>
          </div>
          <div className="border-t border-slate-800 pt-2">
            <div className="text-[11px] font-mono text-emerald-400 mb-0.5">Clinical Correlation</div>
            <p className="text-slate-200 leading-relaxed">{activeStageDetail.clinical}</p>
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Dock */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(920px,calc(100vw-24px))] flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-[#0F172A] border border-b-0 border-slate-700 text-[11px] font-mono text-slate-300 hover:text-white"
        >
          {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          {dockOpen ? 'Hide Controls' : 'Show Time-Lapse Controls'}
        </button>

        {dockOpen && (
          <div className="w-full rounded-xl bg-[#0F172A]/95 border border-slate-700 p-3.5 sm:p-4 shadow-2xl space-y-3">
            {/* Row 1: Pathology Model Selector */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#090D14] border border-slate-800 rounded-lg">
                {PATHOLOGY_SPECS.map((p) => {
                  const active = p.id === modelId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setModelId(p.id);
                      }}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-sky-500 text-slate-950 font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {p.shortTitle}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (stage >= 0.99) setStage(0);
                  setIsPlaying((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors whitespace-nowrap"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                {isPlaying ? 'Pause' : 'Play Time-Lapse'}
              </button>
            </div>

            {/* Row 2: Disease Stage Time-Lapse Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">Disease Stage Time-Lapse</span>
                <span className="font-mono tabular-nums text-sky-400 font-semibold">
                  {stagePct}% · {activeStageDetail.name}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.005}
                value={stage}
                onChange={(e) => {
                  setIsPlaying(false);
                  setStage(parseFloat(e.target.value));
                }}
                aria-label="Disease Stage Time-Lapse Slider"
                className="w-full accent-sky-400 cursor-pointer h-2 bg-slate-800 rounded-lg"
              />
              <div className="grid grid-cols-4 gap-1 text-[11px] font-mono">
                {[
                  { label: '0% Healthy', val: 0 },
                  { label: '33% Early', val: 0.33 },
                  { label: '66% Progressive', val: 0.66 },
                  { label: '100% End-Stage', val: 1 },
                ].map((mark) => (
                  <button
                    key={mark.label}
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setStage(mark.val);
                    }}
                    className={`text-left sm:text-center hover:text-sky-300 transition-colors truncate ${
                      Math.abs(stage - mark.val) < 0.14 ? 'text-sky-300 font-semibold' : 'text-slate-500'
                    }`}
                  >
                    {mark.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
