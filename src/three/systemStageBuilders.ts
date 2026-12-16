import * as THREE from 'three';
import { AnatomicalSex, MBBSSystemKey } from '../types/medical';
import {
  createWetPhysicalMaterial,
  StageOrganicTextureSet,
  StageResourceTracker,
} from './systemStageTextures';

export interface StageBuildContext {
  tracker: StageResourceTracker;
  textures: StageOrganicTextureSet;
  sex: AnatomicalSex;
  lightweight: boolean;
}

export interface StageBuildResult {
  root: THREE.Group;
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
  cutawayWalls: THREE.Object3D[];
  interiorGroups: THREE.Object3D[];
  update: (elapsedSec: number, cutawayEnabled: boolean) => void;
}

export function trackGeo<T extends THREE.BufferGeometry>(
  tracker: StageResourceTracker,
  geo: T
): T {
  return tracker.track(geo);
}

/**
 * Multi-frequency organic 3D displacement so biological surfaces never look like smooth primitives.
 */
export function organicNoise3D(x: number, y: number, z: number, amp = 0.0022): number {
  const n1 = Math.sin(x * 38 + y * 29) * Math.cos(z * 41 - x * 23);
  const n2 = Math.sin(y * 74 - z * 63) * Math.cos(x * 68 + y * 31) * 0.5;
  const n3 = Math.sin(z * 125 + x * 97 - y * 83) * 0.25;
  return (n1 + n2 + n3) * amp;
}

/**
 * Helper to displace sphere/capsule vertices smoothly with an organic formula and recompute normals.
 */
export function sculptGeometry(
  geo: THREE.BufferGeometry,
  deformFn: (v: THREE.Vector3) => void
): THREE.BufferGeometry {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const tmp = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    tmp.fromBufferAttribute(pos, i);
    deformFn(tmp);
    pos.setXYZ(i, tmp.x, tmp.y, tmp.z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export interface CurveParticleStream {
  mesh: THREE.InstancedMesh;
  curves: THREE.CatmullRomCurve3[];
  phases: Float32Array;
  curveIndices: Uint8Array;
  speeds: Float32Array;
  baseRadius: number;
}

export function createCurveParticleStream(
  tracker: StageResourceTracker,
  parent: THREE.Object3D,
  curves: THREE.CatmullRomCurve3[],
  count: number,
  colorHex: number,
  baseRadius: number,
  speedRange: [number, number],
  lightweight: boolean
): CurveParticleStream {
  const segs = lightweight ? 8 : 12;
  const geo = trackGeo(tracker, new THREE.SphereGeometry(baseRadius, segs, segs));
  const mat = tracker.track(
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.94,
    })
  );
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.userData.isStageHelper = true;
  parent.add(mesh);

  const phases = new Float32Array(count);
  const curveIndices = new Uint8Array(count);
  const speeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    phases[i] = (i / count + ((i * 37) % 13) * 0.015) % 1;
    curveIndices[i] = i % Math.max(1, curves.length);
    const t = (i % 7) / 6;
    speeds[i] = speedRange[0] + t * (speedRange[1] - speedRange[0]);
  }
  return { mesh, curves, phases, curveIndices, speeds, baseRadius };
}

const _pVec = new THREE.Vector3();
const _pTan = new THREE.Vector3();
const _pScale = new THREE.Vector3();
const _pQuat = new THREE.Quaternion();
const _pMat = new THREE.Matrix4();
const _yAxis = new THREE.Vector3(0, 1, 0);

export function updateCurveParticleStream(
  stream: CurveParticleStream,
  elapsedSec: number,
  speedMult = 1.0,
  stretchAlongTangent = 1.35
): void {
  const count = stream.phases.length;
  for (let i = 0; i < count; i++) {
    const curve = stream.curves[stream.curveIndices[i]];
    if (!curve) continue;
    const u = (stream.phases[i] + elapsedSec * stream.speeds[i] * speedMult) % 1;
    curve.getPointAt(u, _pVec);
    curve.getTangentAt(u, _pTan).normalize();

    const edgeFade = Math.min(1, u * 7) * Math.min(1, (1 - u) * 7);
    const s = 0.35 + 0.65 * edgeFade;
    _pQuat.setFromUnitVectors(_yAxis, _pTan);
    _pScale.set(s, s * stretchAlongTangent, s);
    _pMat.compose(_pVec, _pQuat, _pScale);
    stream.mesh.setMatrixAt(i, _pMat);
  }
  stream.mesh.instanceMatrix.needsUpdate = true;
}

/* -------------------------------------------------------------------------- */
/* 1. CARDIOVASCULAR: High-Detail 4-Chamber Cutaway Heart + 4 Hinged Valves   */
/* -------------------------------------------------------------------------- */
export function buildCardiovascularStage(ctx: StageBuildContext): StageBuildResult {
  const { tracker, textures, lightweight } = ctx;
  const root = new THREE.Group();
  root.position.set(0, 1.0, 0);

  const cutawayWalls: THREE.Object3D[] = [];
  const interiorGroups: THREE.Object3D[] = [];

  const heartRig = new THREE.Group();
  root.add(heartRig);

  const myocardiumTriplet = textures.getTriplet('myocardium');
  const endocardiumTriplet = textures.getTriplet('endocardium');
  const redVesselTriplet = textures.getTriplet('vessel_red');
  const blueVesselTriplet = textures.getTriplet('vessel_blue');

  const myocardiumMat = createWetPhysicalMaterial(tracker, {
    color: 0xf7eaea,
    triplet: myocardiumTriplet,
    normalScale: 1.05,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
    side: THREE.DoubleSide,
  });

  const endocardiumMat = createWetPhysicalMaterial(tracker, {
    color: 0xf5e2e4,
    triplet: endocardiumTriplet,
    normalScale: 1.15,
    clearcoat: 0.92,
    clearcoatRoughness: 0.1,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
    side: THREE.DoubleSide,
  });

  const septumMat = createWetPhysicalMaterial(tracker, {
    color: 0xf2dede,
    triplet: myocardiumTriplet,
    normalScale: 0.95,
    clearcoat: 0.88,
    clearcoatRoughness: 0.13,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
  });

  const aortaMat = createWetPhysicalMaterial(tracker, {
    color: 0xfaf0f0,
    triplet: redVesselTriplet,
    normalScale: 0.85,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
  });

  const veinMat = createWetPhysicalMaterial(tracker, {
    color: 0xedf2ff,
    triplet: blueVesselTriplet,
    normalScale: 0.85,
    clearcoat: 0.88,
    clearcoatRoughness: 0.13,
    sheen: 0.55,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
  });

  const valveLeafletMat = createWetPhysicalMaterial(tracker, {
    color: 0xf4e8e6,
    roughness: 0.18,
    clearcoat: 0.92,
    clearcoatRoughness: 0.1,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.95,
  });

  const chordaeMat = createWetPhysicalMaterial(tracker, {
    color: 0xf8f0ee,
    triplet: textures.getTriplet('tendon'),
    normalScale: 0.55,
    clearcoat: 0.78,
    clearcoatRoughness: 0.16,
  });

  const segHi = lightweight ? 32 : 56;

  // --- Ventricular Sculpted Group (pulses with ventricular systole/diastole) ---
  const ventricleGroup = new THREE.Group();
  heartRig.add(ventricleGroup);

  const sculptHeartVentricle = (v: THREE.Vector3, radiusBoost = 1.0) => {
    const tY = THREE.MathUtils.clamp((0.12 - v.y) / 0.24, 0, 1);
    const taper = (1.08 * radiusBoost) - 0.56 * Math.pow(tY, 1.35);
    v.x *= taper * 1.05;
    v.z *= taper * 0.88;
    // Slight leftward cardiac apex tilt + interventricular sulcus groove
    v.x += tY * 0.036;
    v.z += tY * 0.022;
    v.y = v.y * 1.18 - 0.025;
    const sulcus = Math.exp(-Math.pow((v.x - 0.012) / 0.018, 2)) * 0.005;
    const disp = 1 + organicNoise3D(v.x, v.y, v.z, 0.0024) / 0.11;
    v.x = (v.x - sulcus * Math.sign(v.x || 1) * 0.25) * disp;
    v.z *= disp;
  };

  // Posterior ventricular shell (open anteriorly for surgical 4-chamber cutaway)
  const postShellGeo = trackGeo(
    tracker,
    new THREE.SphereGeometry(0.118, segHi, segHi, Math.PI * 0.92, Math.PI * 1.16, 0.15, Math.PI * 0.82)
  );
  sculptGeometry(postShellGeo, (v) => sculptHeartVentricle(v, 1.0));
  const postVentMesh = new THREE.Mesh(postShellGeo, myocardiumMat);
  ventricleGroup.add(postVentMesh);

  // Anterior Cutaway Ventricular Wall (hidden when Cutaway View is ON)
  const antShellGeo = trackGeo(
    tracker,
    new THREE.SphereGeometry(0.12, segHi, segHi, -Math.PI * 0.09, Math.PI * 1.02, 0.16, Math.PI * 0.82)
  );
  sculptGeometry(antShellGeo, (v) => sculptHeartVentricle(v, 1.01));
  const antVentMesh = new THREE.Mesh(antShellGeo, myocardiumMat);
  ventricleGroup.add(antVentMesh);
  cutawayWalls.push(antVentMesh);

  // Epicardial Coronary Arteries (LAD + RCA) mounted on anterior cutaway wall
  const ladCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.015, 0.058, 0.088),
    new THREE.Vector3(0.012, 0.01, 0.095),
    new THREE.Vector3(0.026, -0.055, 0.078),
    new THREE.Vector3(0.042, -0.112, 0.045),
  ]);
  const ladMesh = new THREE.Mesh(
    trackGeo(tracker, new THREE.TubeGeometry(ladCurve, 32, 0.0042, 10, false)),
    aortaMat
  );
  const rcaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.022, 0.055, 0.082),
    new THREE.Vector3(-0.075, 0.022, 0.068),
    new THREE.Vector3(-0.086, -0.028, 0.025),
    new THREE.Vector3(-0.045, -0.068, -0.052),
  ]);
  const rcaMesh = new THREE.Mesh(
    trackGeo(tracker, new THREE.TubeGeometry(rcaCurve, 32, 0.0038, 10, false)),
    aortaMat
  );
  ventricleGroup.add(ladMesh, rcaMesh);
  cutawayWalls.push(ladMesh, rcaMesh);

  // Cutaway Muscular Interior: LV Thick Wall + RV Crescent + Interventricular Septum
  const interiorHeartGroup = new THREE.Group();
  ventricleGroup.add(interiorHeartGroup);
  interiorGroups.push(interiorHeartGroup);

  // Muscular Interventricular Septum (tilted toward apex)
  const septumGeo = trackGeo(tracker, new THREE.CapsuleGeometry(0.016, 0.125, 12, 24));
  sculptGeometry(septumGeo, (v) => {
    v.z *= 2.4;
    v.x *= 0.85;
  });
  const septumMesh = new THREE.Mesh(septumGeo, septumMat);
  septumMesh.position.set(0.005, -0.048, -0.006);
  septumMesh.rotation.z = -0.22;
  interiorHeartGroup.add(septumMesh);

  // Left Ventricular Thick Muscular Wall Rim (hypertrophied myocardium)
  const lvWallGeo = trackGeo(
    tracker,
    new THREE.TorusGeometry(0.046, 0.015, 16, 36, Math.PI * 1.4)
  );
  const lvWall = new THREE.Mesh(lvWallGeo, endocardiumMat);
  lvWall.position.set(0.044, -0.042, 0.008);
  lvWall.rotation.set(Math.PI * 0.48, -0.18, Math.PI * 0.72);
  interiorHeartGroup.add(lvWall);

  // Papillary Muscles (LV x2, RV x2) + Chordae Tendineae
  const papillaryOffsets: Array<{ pos: [number, number, number]; target: [number, number, number] }> = [
    { pos: [0.058, -0.088, 0.012], target: [0.048, 0.022, 0.01] },
    { pos: [0.032, -0.095, -0.012], target: [0.036, 0.022, -0.004] },
    { pos: [-0.046, -0.078, 0.014], target: [-0.042, 0.018, 0.012] },
    { pos: [-0.028, -0.084, -0.014], target: [-0.032, 0.018, -0.006] },
  ];
  for (const pap of papillaryOffsets) {
    const papCone = new THREE.Mesh(
      trackGeo(tracker, new THREE.ConeGeometry(0.009, 0.034, 14)),
      septumMat
    );
    papCone.position.set(...pap.pos);
    interiorHeartGroup.add(papCone);

    for (let c = -1; c <= 1; c++) {
      const chordCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(pap.pos[0], pap.pos[1] + 0.016, pap.pos[2]),
        new THREE.Vector3(
          (pap.pos[0] + pap.target[0]) * 0.5 + c * 0.005,
          (pap.pos[1] + pap.target[1]) * 0.5,
          (pap.pos[2] + pap.target[2]) * 0.5 + c * 0.004
        ),
        new THREE.Vector3(pap.target[0] + c * 0.007, pap.target[1], pap.target[2] + c * 0.005),
      ]);
      const chord = new THREE.Mesh(
        trackGeo(tracker, new THREE.TubeGeometry(chordCurve, 10, 0.0011, 6, false)),
        chordaeMat
      );
      interiorHeartGroup.add(chord);
    }
  }

  // --- Atrial Group (pulses slightly ahead of ventricles for Lub-Dub) ---
  const atriaGroup = new THREE.Group();
  heartRig.add(atriaGroup);

  // Right Atrium (posterior half always visible, anterior dome hides on cutaway)
  const raBackGeo = trackGeo(
    tracker,
    new THREE.SphereGeometry(0.056, 32, 24, Math.PI * 0.85, Math.PI * 1.25)
  );
  const raBack = new THREE.Mesh(raBackGeo, endocardiumMat);
  raBack.position.set(-0.052, 0.068, -0.008);
  atriaGroup.add(raBack);

  const raFrontGeo = trackGeo(
    tracker,
    new THREE.SphereGeometry(0.057, 32, 24, -Math.PI * 0.12, Math.PI * 1.0)
  );
  const raFront = new THREE.Mesh(raFrontGeo, myocardiumMat);
  raFront.position.set(-0.052, 0.068, -0.008);
  atriaGroup.add(raFront);
  cutawayWalls.push(raFront);

  // Left Atrium
  const laBackGeo = trackGeo(
    tracker,
    new THREE.SphereGeometry(0.054, 32, 24, Math.PI * 0.85, Math.PI * 1.25)
  );
  const laBack = new THREE.Mesh(laBackGeo, endocardiumMat);
  laBack.position.set(0.048, 0.072, -0.014);
  atriaGroup.add(laBack);

  const laFrontGeo = trackGeo(
    tracker,
    new THREE.SphereGeometry(0.055, 32, 24, -Math.PI * 0.12, Math.PI * 1.0)
  );
  const laFront = new THREE.Mesh(laFrontGeo, myocardiumMat);
  laFront.position.set(0.048, 0.072, -0.014);
  atriaGroup.add(laFront);
  cutawayWalls.push(laFront);

  // Interatrial Septum
  const iasMesh = new THREE.Mesh(
    trackGeo(tracker, new THREE.CylinderGeometry(0.032, 0.032, 0.012, 24)),
    septumMat
  );
  iasMesh.rotation.z = Math.PI * 0.5;
  iasMesh.position.set(0, 0.068, -0.012);
  atriaGroup.add(iasMesh);

  // --- Physically Hinged Valves (Tricuspid 3 cusps, Mitral 2 cusps, Pulmonary 3, Aortic 3) ---
  const createHingedValveSet = (
    center: [number, number, number],
    radius: number,
    cuspCount: number,
    direction: 'down' | 'up'
  ): THREE.Group[] => {
    const valveHost = new THREE.Group();
    valveHost.position.set(...center);
    heartRig.add(valveHost);

    // Fibrous Annulus Ring
    const annulus = new THREE.Mesh(
      trackGeo(tracker, new THREE.TorusGeometry(radius, 0.0042, 12, 28)),
      chordaeMat
    );
    annulus.rotation.x = Math.PI * 0.5;
    valveHost.add(annulus);

    const pivots: THREE.Group[] = [];
    const sectorArc = (Math.PI * 2) / cuspCount;

    // Curved fan leaflet geometry anchored along its outer rim at origin (0,0,0) -> tip at +radius
    const leafletShape = new THREE.Shape();
    leafletShape.moveTo(0, 0);
    const halfW = Math.sin(sectorArc * 0.44) * radius;
    leafletShape.quadraticCurveTo(radius * 0.55, halfW * 0.92, radius * 0.96, 0);
    leafletShape.quadraticCurveTo(radius * 0.55, -halfW * 0.92, 0, 0);

    const leafletGeo = trackGeo(
      tracker,
      new THREE.ExtrudeGeometry(leafletShape, {
        depth: 0.0022,
        bevelEnabled: true,
        bevelThickness: 0.0008,
        bevelSize: 0.0008,
        bevelSegments: 2,
      })
    );
    leafletGeo.rotateX(Math.PI * 0.5);

    for (let i = 0; i < cuspCount; i++) {
      const ang = i * sectorArc + 0.25;
      const anchor = new THREE.Group();
      anchor.rotation.y = ang;
      anchor.position.set(Math.cos(ang) * radius, 0, -Math.sin(ang) * radius);

      const hinge = new THREE.Group();
      const flap = new THREE.Mesh(leafletGeo, valveLeafletMat);
      // Point inward toward center (-X in anchor's rotated frame after rotation.y = ang -> +X points outward, so rotate Y by PI)
      flap.rotation.y = Math.PI;
      flap.position.y = direction === 'down' ? 0.001 : -0.001;
      hinge.add(flap);
      anchor.add(hinge);
      valveHost.add(anchor);
      pivots.push(hinge);
    }
    return pivots;
  };

  // Tricuspid (3 cusps, opens downward into RV) & Mitral (2 cusps, opens downward into LV)
  const tricuspidPivots = createHingedValveSet([-0.042, 0.025, 0.0], 0.025, 3, 'down');
  const mitralPivots = createHingedValveSet([0.042, 0.025, 0.0], 0.024, 2, 'down');
  // Pulmonary & Aortic Semilunar Valves (3 cusps each, open upward during systole)
  const pulmonaryPivots = createHingedValveSet([-0.014, 0.068, 0.036], 0.018, 3, 'up');
  const aorticPivots = createHingedValveSet([0.016, 0.064, 0.008], 0.018, 3, 'up');

  // --- Great Vessels ---
  // Ascending Aorta & Arch + 3 Supra-Aortic Trunks
  const aortaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.016, 0.056, 0.008),
    new THREE.Vector3(0.008, 0.125, 0.014),
    new THREE.Vector3(0.026, 0.168, -0.004),
    new THREE.Vector3(0.05, 0.155, -0.045),
    new THREE.Vector3(0.044, 0.055, -0.072),
    new THREE.Vector3(0.036, -0.115, -0.068),
  ]);
  const aortaMesh = new THREE.Mesh(
    trackGeo(tracker, new THREE.TubeGeometry(aortaCurve, 48, 0.021, 20, false)),
    aortaMat
  );
  heartRig.add(aortaMesh);

  const archBranches: Array<[THREE.Vector3, THREE.Vector3]> = [
    [new THREE.Vector3(-0.002, 0.162, 0.004), new THREE.Vector3(-0.018, 0.228, 0.002)],
    [new THREE.Vector3(0.018, 0.172, -0.002), new THREE.Vector3(0.016, 0.236, -0.004)],
    [new THREE.Vector3(0.038, 0.164, -0.018), new THREE.Vector3(0.058, 0.225, -0.02)],
  ];
  for (const [bStart, bEnd] of archBranches) {
    const mid = bStart.clone().lerp(bEnd, 0.5).add(new THREE.Vector3(0, 0.005, 0));
    const branchCurve = new THREE.CatmullRomCurve3([bStart, mid, bEnd]);
    heartRig.add(
      new THREE.Mesh(
        trackGeo(tracker, new THREE.TubeGeometry(branchCurve, 16, 0.0075, 12, false)),
        aortaMat
      )
    );
  }

  // Pulmonary Trunk -> Left & Right Pulmonary Arteries
  const pulmTrunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.014, 0.058, 0.036),
    new THREE.Vector3(-0.004, 0.105, 0.032),
    new THREE.Vector3(0.014, 0.128, 0.005),
  ]);
  heartRig.add(
    new THREE.Mesh(
      trackGeo(tracker, new THREE.TubeGeometry(pulmTrunkCurve, 24, 0.018, 18, false)),
      veinMat
    )
  );
  const rPulmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.014, 0.126, 0.005),
    new THREE.Vector3(-0.045, 0.125, -0.015),
    new THREE.Vector3(-0.115, 0.118, -0.024),
  ]);
  const lPulmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.014, 0.126, 0.005),
    new THREE.Vector3(0.068, 0.128, -0.012),
    new THREE.Vector3(0.118, 0.122, -0.022),
  ]);
  for (const pc of [rPulmCurve, lPulmCurve]) {
    heartRig.add(
      new THREE.Mesh(
        trackGeo(tracker, new THREE.TubeGeometry(pc, 20, 0.012, 14, false)),
        veinMat
      )
    );
  }

  // Superior & Inferior Vena Cava
  const svcCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.062, 0.215, -0.018),
    new THREE.Vector3(-0.058, 0.145, -0.015),
    new THREE.Vector3(-0.054, 0.088, -0.012),
  ]);
  const ivcCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.058, -0.145, -0.036),
    new THREE.Vector3(-0.056, -0.045, -0.03),
    new THREE.Vector3(-0.054, 0.042, -0.022),
  ]);
  for (const vc of [svcCurve, ivcCurve]) {
    heartRig.add(
      new THREE.Mesh(
        trackGeo(tracker, new THREE.TubeGeometry(vc, 20, 0.017, 16, false)),
        veinMat
      )
    );
  }

  // 4 Pulmonary Veins entering Left Atrium
  const pvCurves = [
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.125, 0.095, -0.024),
      new THREE.Vector3(0.072, 0.082, -0.016),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.122, 0.062, -0.022),
      new THREE.Vector3(0.07, 0.064, -0.015),
    ]),
  ];
  for (const pvc of pvCurves) {
    heartRig.add(
      new THREE.Mesh(
        trackGeo(tracker, new THREE.TubeGeometry(pvc, 12, 0.0085, 10, false)),
        aortaMat
      )
    );
  }

  // --- Blood Particle Flow Streams (Deoxygenated Blue + Oxygenated Red) ---
  const blueStream = createCurveParticleStream(
    tracker,
    root,
    [
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.062, 0.21, -0.018),
        new THREE.Vector3(-0.054, 0.075, -0.008),
        new THREE.Vector3(-0.042, 0.02, 0.004),
        new THREE.Vector3(-0.045, -0.048, 0.016),
        new THREE.Vector3(-0.014, 0.068, 0.036),
        new THREE.Vector3(0.012, 0.125, 0.006),
        new THREE.Vector3(-0.112, 0.118, -0.022),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.058, -0.14, -0.034),
        new THREE.Vector3(-0.052, 0.055, -0.01),
        new THREE.Vector3(-0.042, 0.02, 0.004),
        new THREE.Vector3(-0.038, -0.055, 0.014),
        new THREE.Vector3(-0.014, 0.068, 0.036),
        new THREE.Vector3(0.014, 0.126, 0.005),
        new THREE.Vector3(0.115, 0.122, -0.02),
      ]),
    ],
    lightweight ? 26 : 44,
    0x3b82f6,
    0.0054,
    [0.26, 0.34],
    lightweight
  );

  const redStream = createCurveParticleStream(
    tracker,
    root,
    [
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.122, 0.088, -0.022),
        new THREE.Vector3(0.048, 0.072, -0.012),
        new THREE.Vector3(0.042, 0.02, 0.002),
        new THREE.Vector3(0.045, -0.058, 0.008),
        new THREE.Vector3(0.016, 0.064, 0.008),
        new THREE.Vector3(0.026, 0.168, -0.004),
        new THREE.Vector3(0.044, 0.055, -0.072),
        new THREE.Vector3(0.036, -0.11, -0.068),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.118, 0.064, -0.02),
        new THREE.Vector3(0.048, 0.068, -0.01),
        new THREE.Vector3(0.042, 0.02, 0.002),
        new THREE.Vector3(0.038, -0.062, 0.006),
        new THREE.Vector3(0.016, 0.064, 0.008),
        new THREE.Vector3(0.018, 0.17, -0.002),
        new THREE.Vector3(0.016, 0.232, -0.004),
      ]),
    ],
    lightweight ? 26 : 44,
    0xef4444,
    0.0054,
    [0.28, 0.36],
    lightweight
  );

  return {
    root,
    cameraPos: [0.08, 1.05, 0.62],
    cameraTarget: [0.0, 1.02, 0.0],
    cutawayWalls,
    interiorGroups,
    update: (elapsedSec, cutawayEnabled) => {
      for (const w of cutawayWalls) w.visible = !cutawayEnabled;
      for (const ig of interiorGroups) ig.visible = true;

      // 72 BPM = 1.2 Hz cardiac cycle (0.8333s)
      const p = (elapsedSec * 1.2) % 1;

      // Atrial systole (0.00 -> 0.15)
      const atrialPulse = p < 0.16 ? Math.sin((p / 0.16) * Math.PI) : 0;
      // Ventricular systole (0.16 -> 0.44) -> Lub at 0.16, Dub at 0.44
      const ventSystole = p >= 0.16 && p <= 0.44 ? Math.sin(((p - 0.16) / 0.28) * Math.PI) : 0;
      const diastoleFill = p > 0.46 ? Math.sin(((p - 0.46) / 0.54) * Math.PI) : 0;

      // Atria & Ventricles contract out of phase
      const aScale = 1 - 0.075 * atrialPulse + 0.025 * ventSystole;
      atriaGroup.scale.set(aScale, 1 - 0.05 * atrialPulse, aScale);

      const vRad = 1 - 0.085 * ventSystole + 0.028 * diastoleFill;
      const vLen = 1 - 0.045 * ventSystole + 0.015 * diastoleFill;
      ventricleGroup.scale.set(vRad, vLen, vRad);

      // AV Valves (Tricuspid & Mitral): OPEN during diastole, SNAP SHUT (0 rad) during systole
      const avOpenFrac =
        p >= 0.15 && p <= 0.45
          ? 0 // Snapped shut during S1 -> systole!
          : p < 0.15
            ? 0.85 + 0.15 * atrialPulse // Wide open on atrial kick
            : THREE.MathUtils.smoothstep(p, 0.45, 0.56) * (0.72 + 0.2 * diastoleFill);
      const avAngle = -0.92 * avOpenFrac; // negative rotation swings leaflets downward into ventricles
      for (const pivot of tricuspidPivots) pivot.rotation.z = avAngle;
      for (const pivot of mitralPivots) pivot.rotation.z = avAngle;

      // Semilunar Valves (Pulmonary & Aortic): OPEN during systole, SNAP SHUT during diastole
      const semiOpenFrac =
        p >= 0.18 && p <= 0.44
          ? Math.sin(((p - 0.18) / 0.26) * Math.PI)
          : 0;
      const semiAngle = 0.88 * semiOpenFrac; // swings upward into great arteries
      for (const pivot of pulmonaryPivots) pivot.rotation.z = semiAngle;
      for (const pivot of aorticPivots) pivot.rotation.z = semiAngle;

      // Subtle systolic myocardial glow + pulsatile blood velocity
      myocardiumMat.emissive.setHex(0x6e1018);
      myocardiumMat.emissiveIntensity = 0.06 + ventSystole * 0.14;

      const bloodSurge = 0.65 + ventSystole * 1.15 + atrialPulse * 0.45;
      updateCurveParticleStream(blueStream, elapsedSec, bloodSurge, 1.45);
      updateCurveParticleStream(redStream, elapsedSec, bloodSurge * 1.05, 1.45);
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 2. RESPIRATORY: Cohesive Lungs + Translucent Ribcage + Moving Diaphragm    */
/* -------------------------------------------------------------------------- */
export function buildRespiratoryStage(ctx: StageBuildContext): StageBuildResult {
  const { tracker, textures, lightweight } = ctx;
  const root = new THREE.Group();
  root.position.set(0, 1.0, 0);

  const cutawayWalls: THREE.Object3D[] = [];
  const interiorGroups: THREE.Object3D[] = [];

  const lungTriplet = textures.getTriplet('lung');
  const boneTriplet = textures.getTriplet('bone');
  const muscleTriplet = textures.getTriplet('muscle');

  const pleuraMat = createWetPhysicalMaterial(tracker, {
    color: 0xfbecef,
    triplet: lungTriplet,
    normalScale: 0.92,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
  });

  const cartilageMat = createWetPhysicalMaterial(tracker, {
    color: 0xd9e8f2,
    roughness: 0.2,
    clearcoat: 0.88,
    clearcoatRoughness: 0.12,
    sheen: 0.45,
    sheenColor: 0xffffff,
  });

  const ribMat = createWetPhysicalMaterial(tracker, {
    color: 0xf5efe2,
    triplet: boneTriplet,
    normalScale: 0.45,
    clearcoat: 0.35,
    clearcoatRoughness: 0.28,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });

  const bronchusMat = createWetPhysicalMaterial(tracker, {
    color: 0xf5d9de,
    triplet: textures.getTriplet('mucosa'),
    normalScale: 0.75,
    clearcoat: 0.88,
    clearcoatRoughness: 0.12,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
  });

  const diaphragmMat = createWetPhysicalMaterial(tracker, {
    color: 0xf5dada,
    triplet: muscleTriplet,
    normalScale: 1.0,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
    side: THREE.DoubleSide,
  });

  // Trachea & Cartilaginous C-Rings
  const tracheaGroup = new THREE.Group();
  root.add(tracheaGroup);

  const tracheaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.215, -0.008),
    new THREE.Vector3(0, 0.145, -0.006),
    new THREE.Vector3(0, 0.075, -0.004),
  ]);
  tracheaGroup.add(
    new THREE.Mesh(
      trackGeo(tracker, new THREE.TubeGeometry(tracheaCurve, 24, 0.015, 18, false)),
      bronchusMat
    )
  );
  for (let r = 0; r < 11; r++) {
    const ring = new THREE.Mesh(
      trackGeo(tracker, new THREE.TorusGeometry(0.016, 0.0026, 8, 22, Math.PI * 1.48)),
      cartilageMat
    );
    ring.position.set(0, 0.084 + r * 0.012, -0.005);
    ring.rotation.set(Math.PI * 0.5, 0, -Math.PI * 0.24);
    tracheaGroup.add(ring);
  }

  // Sculpt cohesive Left & Right Lung shells (each single connected unit)
  const buildCohesiveLung = (side: -1 | 1): THREE.Group => {
    const lungHost = new THREE.Group();
    lungHost.position.set(side * 0.095, 0.025, 0);
    root.add(lungHost);

    const segs = lightweight ? 32 : 56;
    const makeLungGeo = (phiStart: number, phiLen: number) => {
      const g = trackGeo(
        tracker,
        new THREE.SphereGeometry(0.092, segs, segs, phiStart, phiLen, 0.08, Math.PI * 0.88)
      );
      return sculptGeometry(g, (v) => {
        const yNorm = THREE.MathUtils.clamp((v.y + 0.09) / 0.18, 0, 1);
        const taper = 0.52 + 0.62 * Math.sin((1 - yNorm * 0.72) * Math.PI * 0.5);
        v.x *= taper * 0.82;
        v.z *= taper * 1.15;
        v.y *= 1.48;
        if (v.y < -0.075) {
          const r2 = Math.min(1, (v.x * v.x + v.z * v.z) / 0.008);
          v.y += (1 - r2) * 0.024;
        }
        const fissureDist = Math.abs(v.y - (v.z * 0.45 - 0.01));
        if (fissureDist < 0.012) {
          const indent = 1 - (1 - fissureDist / 0.012) * 0.065;
          v.x *= indent;
          v.z *= indent;
        }
        if (side === 1 && v.x < -0.02 && v.y < 0.02) {
          v.x += 0.022 * Math.max(0, 1 - Math.abs(v.y + 0.03) / 0.08);
        }
        // Subtle lobular undulation
        const lobule = 1 + organicNoise3D(v.x + side * 0.1, v.y, v.z, 0.0018) / 0.08;
        v.x *= lobule;
        v.z *= lobule;
      });
    };

    const backLung = new THREE.Mesh(
      makeLungGeo(Math.PI * 0.9, Math.PI * 1.2),
      pleuraMat
    );
    const frontLung = new THREE.Mesh(
      makeLungGeo(-Math.PI * 0.1, Math.PI * 1.0),
      pleuraMat
    );
    lungHost.add(backLung, frontLung);
    cutawayWalls.push(frontLung);

    // Internal Branching Bronchial Tree inside each cohesive lung
    const bronchusPaths: Array<[THREE.Vector3[], number]> = [
      [
        [
          new THREE.Vector3(-side * 0.095, 0.05, -0.004),
          new THREE.Vector3(-side * 0.04, 0.03, -0.002),
          new THREE.Vector3(side * 0.005, 0.015, 0.005),
          new THREE.Vector3(side * 0.038, -0.035, 0.014),
        ],
        0.009,
      ],
      [
        [
          new THREE.Vector3(-side * 0.035, 0.03, 0),
          new THREE.Vector3(side * 0.006, 0.065, 0.008),
          new THREE.Vector3(side * 0.032, 0.095, 0.002),
        ],
        0.0055,
      ],
      [
        [
          new THREE.Vector3(side * 0.002, 0.014, 0.004),
          new THREE.Vector3(side * 0.028, -0.018, -0.022),
          new THREE.Vector3(side * 0.048, -0.068, -0.025),
        ],
        0.0048,
      ],
      [
        [
          new THREE.Vector3(side * 0.006, 0.012, 0.005),
          new THREE.Vector3(side * 0.025, -0.045, 0.028),
          new THREE.Vector3(side * 0.042, -0.088, 0.036),
        ],
        0.0044,
      ],
    ];
    for (const [pts, rad] of bronchusPaths) {
      const c = new THREE.CatmullRomCurve3(pts);
      const bMesh = new THREE.Mesh(
        trackGeo(tracker, new THREE.TubeGeometry(c, 18, rad, 10, false)),
        bronchusMat
      );
      lungHost.add(bMesh);
    }

    return lungHost;
  };

  const rightLungGroup = buildCohesiveLung(-1);
  const leftLungGroup = buildCohesiveLung(1);

  // Translucent Ribcage + Sternum cradling both lungs
  const ribcageGroup = new THREE.Group();
  root.add(ribcageGroup);
  const sternum = new THREE.Mesh(
    trackGeo(tracker, new THREE.CapsuleGeometry(0.012, 0.19, 10, 16)),
    ribMat
  );
  sternum.position.set(0, 0.04, 0.118);
  sternum.scale.set(1.25, 1, 0.45);
  ribcageGroup.add(sternum);

  for (let i = 0; i < 7; i++) {
    const yOff = 0.13 - i * 0.032;
    const widthR = 0.125 + Math.sin((i / 6) * Math.PI * 0.85) * 0.045;
    for (const side of [-1, 1] as const) {
      const ribCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.015, yOff + 0.022, -0.095),
        new THREE.Vector3(side * widthR * 0.85, yOff + 0.01, -0.065),
        new THREE.Vector3(side * widthR, yOff - 0.008, 0.01),
        new THREE.Vector3(side * widthR * 0.65, yOff - 0.024, 0.092),
        new THREE.Vector3(side * 0.016, yOff - 0.028, 0.114),
      ]);
      ribcageGroup.add(
        new THREE.Mesh(
          trackGeo(tracker, new THREE.TubeGeometry(ribCurve, 28, 0.0052, 8, false)),
          ribMat
        )
      );
    }
  }

  // Sculpted Muscular Diaphragm Dome beneath the lungs
  const diaphragmGeo = trackGeo(
    tracker,
    new THREE.SphereGeometry(0.175, 42, 24, 0, Math.PI * 2, 0, Math.PI * 0.42)
  );
  sculptGeometry(diaphragmGeo, (v) => {
    v.x *= 1.02;
    v.z *= 0.68;
    v.y *= 0.52;
    // Double dome contour (right slightly higher than left)
    const domeOffset =
      Math.exp(-Math.pow((v.x + 0.075) / 0.07, 2)) * 0.016 +
      Math.exp(-Math.pow((v.x - 0.075) / 0.07, 2)) * 0.011;
    v.y += domeOffset;
  });
  const diaphragmMesh = new THREE.Mesh(diaphragmGeo, diaphragmMat);
  diaphragmMesh.position.set(0, -0.145, 0);
  root.add(diaphragmMesh);

  // Cyan Airflow Particles down Trachea -> Bronchioles
  const airflowStream = createCurveParticleStream(
    tracker,
    root,
    [
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.21, -0.008),
        new THREE.Vector3(0, 0.078, -0.004),
        new THREE.Vector3(0.055, 0.055, -0.002),
        new THREE.Vector3(0.1, 0.04, 0.004),
        new THREE.Vector3(0.132, -0.01, 0.014),
        new THREE.Vector3(0.138, -0.062, 0.032),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.21, -0.008),
        new THREE.Vector3(0, 0.078, -0.004),
        new THREE.Vector3(-0.055, 0.055, -0.002),
        new THREE.Vector3(-0.1, 0.04, 0.004),
        new THREE.Vector3(-0.132, -0.01, 0.014),
        new THREE.Vector3(-0.138, -0.062, 0.032),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.21, -0.008),
        new THREE.Vector3(0, 0.078, -0.004),
        new THREE.Vector3(0.065, 0.062, 0.002),
        new THREE.Vector3(0.122, 0.115, 0.004),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.21, -0.008),
        new THREE.Vector3(0, 0.078, -0.004),
        new THREE.Vector3(-0.065, 0.062, 0.002),
        new THREE.Vector3(-0.122, 0.115, 0.004),
      ]),
    ],
    lightweight ? 32 : 52,
    0x22d3ee,
    0.005,
    [0.24, 0.32],
    lightweight
  );

  return {
    root,
    cameraPos: [0.06, 1.06, 0.78],
    cameraTarget: [0.0, 1.01, 0.0],
    cutawayWalls,
    interiorGroups,
    update: (elapsedSec, cutawayEnabled) => {
      for (const w of cutawayWalls) w.visible = !cutawayEnabled;

      // 15 breaths/min = 0.25 Hz (4.0s respiratory cycle)
      const p = (elapsedSec * 0.25) % 1;
      const insp =
        p < 0.42
          ? Math.sin((p / 0.42) * (Math.PI * 0.5))
          : Math.cos(((p - 0.42) / 0.58) * (Math.PI * 0.5));

      // Cohesive single-unit expansion of both lungs
      const lungSx = 1 + 0.085 * insp;
      const lungSy = 1 + 0.065 * insp;
      const lungSz = 1 + 0.092 * insp;
      leftLungGroup.scale.set(lungSx, lungSy, lungSz);
      rightLungGroup.scale.set(lungSx, lungSy, lungSz);

      // Diaphragm contracts downward and flattens on inspiration
      diaphragmMesh.position.y = -0.145 - 0.036 * insp;
      diaphragmMesh.scale.set(1 + 0.03 * insp, 1 - 0.28 * insp, 1 + 0.03 * insp);

      // Ribcage pump-handle / bucket-handle lift
      ribcageGroup.position.y = 0.012 * insp;
      ribcageGroup.scale.set(1 + 0.038 * insp, 1, 1 + 0.048 * insp);

      // Airflow accelerates on inspiration
      const flowSpeed = 0.35 + insp * 1.45;
      updateCurveParticleStream(airflowStream, elapsedSec, flowSpeed, 1.5);
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 3. NERVOUS: Gyri/Sulci Brain + Brainstem + Spinal Cord + Action Potentials */
/* -------------------------------------------------------------------------- */
export function buildNervousStage(ctx: StageBuildContext): StageBuildResult {
  const { tracker, textures, lightweight } = ctx;
  const root = new THREE.Group();
  root.position.set(0, 1.0, 0);

  const cutawayWalls: THREE.Object3D[] = [];
  const interiorGroups: THREE.Object3D[] = [];

  const cortexMat = createWetPhysicalMaterial(tracker, {
    color: 0xf7ebe6,
    triplet: textures.getTriplet('cortex'),
    normalScale: 1.25,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
  });

  const whiteMatterMat = createWetPhysicalMaterial(tracker, {
    color: 0xf7efe4,
    triplet: textures.getTriplet('tendon'),
    normalScale: 0.65,
    clearcoat: 0.82,
    clearcoatRoughness: 0.14,
    sheen: 0.5,
    sheenColor: 0xff5a5f,
  });

  const spinalCordMat = createWetPhysicalMaterial(tracker, {
    color: 0xf3e4c8,
    triplet: textures.getTriplet('tendon'),
    normalScale: 0.75,
    clearcoat: 0.88,
    clearcoatRoughness: 0.12,
    sheen: 0.55,
    sheenColor: 0xff5a5f,
  });

  const segs = lightweight ? 36 : 64;
  const makeHemisphere = (side: -1 | 1) => {
    const geo = trackGeo(tracker, new THREE.SphereGeometry(0.088, segs, segs));
    sculptGeometry(geo, (v) => {
      // Flatten medial longitudinal fissure face
      if (side === 1 && v.x < 0) v.x *= 0.14;
      if (side === -1 && v.x > 0) v.x *= 0.14;
      // Elongate fronto-occipital axis & flatten inferior temporal base
      v.z *= 1.32;
      v.y *= 0.92;
      if (v.y < -0.03) v.y = -0.03 + (v.y + 0.03) * 0.45;
      // Multi-frequency gyri & sulci folding displacement
      const gyri =
        Math.sin(v.x * 85 + v.z * 55) *
        Math.cos(v.y * 78 + v.x * 45) *
        0.0048;
      const sulci = Math.sin(v.z * 115 - v.y * 70) * 0.0026;
      const radial = 1 + (gyri + sulci) / 0.088;
      v.multiplyScalar(radial);
    });
    const m = new THREE.Mesh(geo, cortexMat);
    m.position.set(side * 0.044, 0.145, 0.006);
    return m;
  };

  const rightHemi = makeHemisphere(-1);
  const leftHemi = makeHemisphere(1);
  root.add(rightHemi, leftHemi);
  // In Cutaway View, hide Left Hemisphere anteriorly/laterally to expose corpus callosum & thalamus
  cutawayWalls.push(leftHemi);

  // Internal Corpus Callosum & Thalamus (visible clearly in Cutaway View)
  const corpusGeo = trackGeo(tracker, new THREE.TorusGeometry(0.042, 0.011, 14, 28, Math.PI * 1.1));
  const corpusMesh = new THREE.Mesh(corpusGeo, whiteMatterMat);
  corpusMesh.position.set(0.008, 0.14, 0.01);
  corpusMesh.rotation.y = Math.PI * 0.5;
  const thalamusMesh = new THREE.Mesh(
    trackGeo(tracker, new THREE.SphereGeometry(0.024, 24, 20)),
    cortexMat
  );
  thalamusMesh.position.set(0.015, 0.128, 0.004);
  thalamusMesh.scale.set(0.85, 0.78, 1.3);
  root.add(corpusMesh, thalamusMesh);
  interiorGroups.push(corpusMesh, thalamusMesh);

  // Foliated Cerebellum
  for (const side of [-1, 1] as const) {
    const cereGeo = trackGeo(tracker, new THREE.SphereGeometry(0.042, 32, 28));
    sculptGeometry(cereGeo, (v) => {
      v.x *= 1.05;
      v.y *= 0.78;
      v.z *= 0.92;
      const folia = Math.sin(v.y * 220) * 0.0022;
      v.x += folia;
      v.z += folia;
    });
    const cere = new THREE.Mesh(cereGeo, cortexMat);
    cere.position.set(side * 0.036, 0.072, -0.056);
    root.add(cere);
  }

  // Brainstem (Midbrain + Pons + Medulla) + Descending Spinal Cord
  const pons = new THREE.Mesh(
    trackGeo(tracker, new THREE.SphereGeometry(0.024, 24, 20)),
    whiteMatterMat
  );
  pons.position.set(0, 0.078, -0.008);
  pons.scale.set(1.18, 0.95, 1.05);
  root.add(pons);

  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.092, -0.014),
    new THREE.Vector3(0, 0.02, -0.024),
    new THREE.Vector3(0, -0.085, -0.02),
    new THREE.Vector3(0, -0.185, -0.026),
    new THREE.Vector3(0, -0.255, -0.02),
  ]);
  root.add(
    new THREE.Mesh(
      trackGeo(tracker, new THREE.TubeGeometry(cordCurve, 44, 0.011, 14, false)),
      spinalCordMat
    )
  );

  // Paired Spinal Nerve Roots emerging bilaterally
  const nerveCurves: THREE.CatmullRomCurve3[] = [];
  for (let i = 0; i < 9; i++) {
    const y = 0.015 - i * 0.029;
    const zBase = -0.022;
    for (const side of [-1, 1] as const) {
      const rootCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, y, zBase),
        new THREE.Vector3(side * 0.035, y - 0.012, zBase + 0.004),
        new THREE.Vector3(side * (0.088 + (i % 3) * 0.015), y - 0.034, zBase + 0.014),
      ]);
      root.add(
        new THREE.Mesh(
          trackGeo(tracker, new THREE.TubeGeometry(rootCurve, 14, 0.0026, 8, false)),
          spinalCordMat
        )
      );
      if (i % 2 === 0) nerveCurves.push(rootCurve);
    }
  }

  // Action-Potential Pulses (Golden Central Tract + Cyan Peripheral Roots)
  const centralPulses = createCurveParticleStream(
    tracker,
    root,
    [
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.048, 0.195, 0.01),
        new THREE.Vector3(-0.02, 0.138, 0.002),
        new THREE.Vector3(0, 0.075, -0.012),
        new THREE.Vector3(0, -0.085, -0.02),
        new THREE.Vector3(0, -0.25, -0.02),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.048, 0.195, 0.01),
        new THREE.Vector3(0.02, 0.138, 0.002),
        new THREE.Vector3(0, 0.075, -0.012),
        new THREE.Vector3(0, -0.085, -0.02),
        new THREE.Vector3(0, -0.25, -0.02),
      ]),
    ],
    lightweight ? 22 : 34,
    0xfacc15,
    0.0062,
    [0.42, 0.54],
    lightweight
  );

  const rootPulses = createCurveParticleStream(
    tracker,
    root,
    nerveCurves.length > 0 ? nerveCurves : [cordCurve],
    lightweight ? 22 : 34,
    0x22d3ee,
    0.0044,
    [0.52, 0.68],
    lightweight
  );

  return {
    root,
    cameraPos: [0.18, 1.06, 0.72],
    cameraTarget: [0.0, 1.01, -0.01],
    cutawayWalls,
    interiorGroups,
    update: (elapsedSec, cutawayEnabled) => {
      for (const w of cutawayWalls) w.visible = !cutawayEnabled;

      const shimmer = 0.5 + 0.5 * Math.sin(elapsedSec * 5.2);
      cortexMat.emissive.setHex(0xb45309);
      cortexMat.emissiveIntensity = 0.04 + shimmer * 0.09;

      updateCurveParticleStream(centralPulses, elapsedSec, 1.0, 1.75);
      updateCurveParticleStream(rootPulses, elapsedSec, 1.0, 1.6);
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 4. DIGESTIVE: Stomach, Rugae Cutaway, Coiled Intestines & Peristalsis      */
/* -------------------------------------------------------------------------- */
export function buildDigestiveStage(ctx: StageBuildContext): StageBuildResult {
  const { tracker, textures, lightweight } = ctx;
  const root = new THREE.Group();
  root.position.set(0, 1.0, 0);

  const cutawayWalls: THREE.Object3D[] = [];
  const interiorGroups: THREE.Object3D[] = [];

  const serosaTriplet = textures.getTriplet('mucosa');
  const serosaMat = createWetPhysicalMaterial(tracker, {
    color: 0xf5d6cc,
    triplet: serosaTriplet,
    normalScale: 0.9,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
    side: THREE.DoubleSide,
  });

  const mucosaMat = createWetPhysicalMaterial(tracker, {
    color: 0xf0cdd0,
    triplet: textures.getTriplet('endocardium'),
    normalScale: 1.2,
    clearcoat: 0.92,
    clearcoatRoughness: 0.1,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
    side: THREE.DoubleSide,
  });

  const liverMat = createWetPhysicalMaterial(tracker, {
    color: 0xd9a8a8,
    triplet: textures.getTriplet('myocardium'),
    normalScale: 0.85,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
  });

  // Esophagus descending into J-shaped Stomach
  const esophCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.005, 0.23, -0.015),
    new THREE.Vector3(0.012, 0.165, -0.008),
    new THREE.Vector3(0.025, 0.115, 0.0),
  ]);
  const esophMesh = new THREE.Mesh(
    trackGeo(tracker, new THREE.TubeGeometry(esophCurve, 24, 0.014, 16, false)),
    serosaMat
  );
  root.add(esophMesh);

  // J-Shaped Stomach (Posterior Mucosa + Anterior Serosal Cutaway)
  const makeStomachHalf = (phiStart: number, phiLen: number, mat: THREE.Material) => {
    const g = trackGeo(
      tracker,
      new THREE.SphereGeometry(0.072, lightweight ? 28 : 48, 36, phiStart, phiLen)
    );
    sculptGeometry(g, (v) => {
      const u = THREE.MathUtils.clamp((0.072 - v.y) / 0.144, 0, 1);
      v.x = v.x * (0.95 - 0.35 * u) + Math.pow(u, 1.4) * -0.055 + 0.052;
      v.y = v.y * 1.28 + 0.065;
      v.z *= 0.72;
      const disp = 1 + organicNoise3D(v.x, v.y, v.z, 0.0018) / 0.07;
      v.x *= disp;
      v.z *= disp;
    });
    return new THREE.Mesh(g, mat);
  };
  const stomachBack = makeStomachHalf(Math.PI * 0.9, Math.PI * 1.2, mucosaMat);
  const stomachFront = makeStomachHalf(-Math.PI * 0.1, Math.PI * 1.0, serosaMat);
  root.add(stomachBack, stomachFront);
  cutawayWalls.push(stomachFront);

  // Accessory Liver tucked to anatomical right (-X)
  const liverGeo = trackGeo(tracker, new THREE.SphereGeometry(0.078, 36, 28));
  sculptGeometry(liverGeo, (v) => {
    v.x *= 1.18;
    v.y *= 0.62;
    v.z *= 0.84;
    if (v.x > 0) v.y += v.x * 0.35;
    const disp = 1 + organicNoise3D(v.x, v.y, v.z, 0.0016) / 0.075;
    v.multiplyScalar(disp);
  });
  const liverMesh = new THREE.Mesh(liverGeo, liverMat);
  liverMesh.position.set(-0.072, 0.108, 0.014);
  liverMesh.rotation.z = 0.25;
  root.add(liverMesh);
  cutawayWalls.push(liverMesh);

  // Small Intestine Coils (animated peristaltic segments)
  const giSegments: THREE.Mesh[] = [];
  const coilPts: THREE.Vector3[] = [];
  for (let i = 0; i < 24; i++) {
    const t = i / 23;
    const x = Math.sin(t * Math.PI * 5.2) * 0.068;
    const y = -0.005 - t * 0.125;
    const z = Math.cos(t * Math.PI * 5.2) * 0.025 + 0.015;
    coilPts.push(new THREE.Vector3(x, y, z));
  }
  const smallIntCurve = new THREE.CatmullRomCurve3(coilPts);
  const smallIntMesh = new THREE.Mesh(
    trackGeo(tracker, new THREE.TubeGeometry(smallIntCurve, 72, 0.0135, 14, false)),
    serosaMat
  );
  root.add(smallIntMesh);

  // Haustrated Large Intestine Frame (Ascending -> Transverse -> Descending -> Sigmoid)
  const colonPts: THREE.Vector3[] = [
    new THREE.Vector3(-0.105, -0.135, 0.005),
    new THREE.Vector3(-0.112, -0.045, 0.008),
    new THREE.Vector3(-0.102, 0.025, 0.022),
    new THREE.Vector3(0.0, 0.032, 0.036),
    new THREE.Vector3(0.102, 0.024, 0.022),
    new THREE.Vector3(0.11, -0.065, 0.006),
    new THREE.Vector3(0.072, -0.145, -0.008),
    new THREE.Vector3(0.005, -0.175, -0.02),
  ];
  const colonCurve = new THREE.CatmullRomCurve3(colonPts);
  // Build segmented haustra pouches along colon so peristalsis ripples physically!
  const haustraCount = 26;
  const haustraGeo = trackGeo(tracker, new THREE.SphereGeometry(0.022, 16, 14));
  for (let i = 0; i < haustraCount; i++) {
    const u = i / (haustraCount - 1);
    const p = colonCurve.getPointAt(u);
    const pouch = new THREE.Mesh(haustraGeo, serosaMat);
    pouch.position.copy(p);
    pouch.scale.set(1.05, 0.92, 0.95);
    root.add(pouch);
    giSegments.push(pouch);
  }

  // Bolus / Chyme Flow Stream along Esophagus -> Stomach -> Small & Large Bowel
  const bolusStream = createCurveParticleStream(
    tracker,
    root,
    [
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.005, 0.225, -0.014),
        new THREE.Vector3(0.025, 0.115, 0.0),
        new THREE.Vector3(0.062, 0.078, 0.008),
        new THREE.Vector3(0.04, 0.012, 0.006),
        new THREE.Vector3(-0.01, -0.005, 0.012),
      ]),
      smallIntCurve,
      colonCurve,
    ],
    lightweight ? 26 : 42,
    0xfb923c,
    0.0065,
    [0.18, 0.26],
    lightweight
  );

  return {
    root,
    cameraPos: [0.06, 1.04, 0.72],
    cameraTarget: [0.0, 0.99, 0.0],
    cutawayWalls,
    interiorGroups,
    update: (elapsedSec, cutawayEnabled) => {
      for (const w of cutawayWalls) w.visible = !cutawayEnabled;

      // Peristaltic segmental constriction wave traveling along haustrated colon & stomach
      for (let i = 0; i < giSegments.length; i++) {
        const wave = Math.sin(elapsedSec * 3.4 - i * 0.55);
        const s = 1 + wave * 0.11;
        giSegments[i].scale.set(s, 0.94 - wave * 0.06, s);
      }
      stomachBack.scale.setScalar(1 + Math.sin(elapsedSec * 2.2) * 0.032);
      esophMesh.scale.set(1 + Math.sin(elapsedSec * 3.6) * 0.04, 1, 1 + Math.sin(elapsedSec * 3.6) * 0.04);

      updateCurveParticleStream(bolusStream, elapsedSec, 1.0, 1.25);
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 5. URINARY: Cutaway Kidney, Medullary Pyramids, Nephron Loop & Ureters     */
/* -------------------------------------------------------------------------- */
export function buildUrinaryStage(ctx: StageBuildContext): StageBuildResult {
  const { tracker, textures, lightweight } = ctx;
  const root = new THREE.Group();
  root.position.set(0, 1.0, 0);

  const cutawayWalls: THREE.Object3D[] = [];
  const interiorGroups: THREE.Object3D[] = [];

  const cortexMat = createWetPhysicalMaterial(tracker, {
    color: 0xf2d9d4,
    triplet: textures.getTriplet('myocardium'),
    normalScale: 0.95,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
    side: THREE.DoubleSide,
  });

  const pyramidMat = createWetPhysicalMaterial(tracker, {
    color: 0xe6c8cc,
    triplet: textures.getTriplet('endocardium'),
    normalScale: 1.0,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    sheen: 0.6,
    sheenColor: 0xff5a5f,
  });

  const ureterMat = createWetPhysicalMaterial(tracker, {
    color: 0xf7e3d4,
    triplet: textures.getTriplet('mucosa'),
    normalScale: 0.75,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    sheen: 0.55,
    sheenColor: 0xff5a5f,
  });

  const nephronCapMat = createWetPhysicalMaterial(tracker, {
    color: 0xe6c16c,
    roughness: 0.2,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    transparent: true,
    opacity: 0.72,
  });

  const buildKidneyUnit = (side: -1 | 1) => {
    const kGroup = new THREE.Group();
    kGroup.position.set(side * 0.095, 0.088, 0);
    root.add(kGroup);

    const makeBeanHalf = (phiStart: number, phiLen: number) => {
      const g = trackGeo(
        tracker,
        new THREE.SphereGeometry(0.068, lightweight ? 24 : 44, 34, phiStart, phiLen)
      );
      sculptGeometry(g, (v) => {
        v.x *= 0.82;
        v.y *= 1.38;
        v.z *= 0.62;
        if ((side === 1 && v.x < -0.01) || (side === -1 && v.x > 0.01)) {
          const yBell = Math.exp(-(v.y * v.y) / 0.0022);
          v.x -= side * yBell * 0.022;
        }
        const disp = 1 + organicNoise3D(v.x, v.y, v.z, 0.0014) / 0.065;
        v.multiplyScalar(disp);
      });
      return new THREE.Mesh(g, cortexMat);
    };

    const backBean = makeBeanHalf(Math.PI * 0.92, Math.PI * 1.16);
    const frontBean = makeBeanHalf(-Math.PI * 0.08, Math.PI * 1.0);
    kGroup.add(backBean, frontBean);
    cutawayWalls.push(frontBean);

    // Internal Medullary Renal Pyramids (6 fan cones pointing into renal pelvis)
    const pyrGeo = trackGeo(tracker, new THREE.ConeGeometry(0.014, 0.032, 16));
    for (let i = 0; i < 6; i++) {
      const ang = -1.05 + (i / 5) * 2.1;
      const pyr = new THREE.Mesh(pyrGeo, pyramidMat);
      pyr.position.set(side * Math.cos(ang) * 0.025, Math.sin(ang) * 0.048, 0.002);
      pyr.rotation.z = side * (Math.PI * 0.5 + ang * 0.85);
      kGroup.add(pyr);
      interiorGroups.push(pyr);
    }
  };

  buildKidneyUnit(-1);
  buildKidneyUnit(1);

  // High-Detail Central Nephron Showcase (Glomerulus + Bowman's Capsule + Loop of Henle)
  const nephronGroup = new THREE.Group();
  nephronGroup.position.set(0, 0.12, 0.028);
  root.add(nephronGroup);
  const bowman = new THREE.Mesh(
    trackGeo(tracker, new THREE.SphereGeometry(0.024, 24, 20)),
    nephronCapMat
  );
  nephronGroup.add(bowman);
  const glomerulus = new THREE.Mesh(
    trackGeo(tracker, new THREE.TorusKnotGeometry(0.012, 0.0036, 48, 10, 2, 3)),
    createWetPhysicalMaterial(tracker, {
      color: 0xdc2626,
      roughness: 0.24,
      clearcoat: 0.88,
      clearcoatRoughness: 0.12,
    })
  );
  nephronGroup.add(glomerulus);

  const henleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.02, 0, 0),
    new THREE.Vector3(0.032, -0.025, 0.005),
    new THREE.Vector3(0.026, -0.105, 0.002),
    new THREE.Vector3(0.008, -0.12, 0),
    new THREE.Vector3(-0.006, -0.095, -0.002),
    new THREE.Vector3(-0.008, -0.02, 0.004),
    new THREE.Vector3(-0.022, 0.005, 0),
    new THREE.Vector3(-0.028, -0.08, -0.005),
  ]);
  nephronGroup.add(
    new THREE.Mesh(
      trackGeo(tracker, new THREE.TubeGeometry(henleCurve, 44, 0.0042, 10, false)),
      ureterMat
    )
  );

  // Descending Ureters with Peristaltic Rings + Urinary Bladder
  const ureterRings: THREE.Mesh[] = [];
  const ureterCurves: THREE.CatmullRomCurve3[] = [];
  for (const side of [-1, 1] as const) {
    const uCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.068, 0.068, 0),
      new THREE.Vector3(side * 0.056, -0.02, 0.005),
      new THREE.Vector3(side * 0.042, -0.105, 0.008),
      new THREE.Vector3(side * 0.024, -0.155, 0.004),
    ]);
    ureterCurves.push(uCurve);
    root.add(
      new THREE.Mesh(
        trackGeo(tracker, new THREE.TubeGeometry(uCurve, 32, 0.0062, 12, false)),
        ureterMat
      )
    );
    const ringGeo = trackGeo(tracker, new THREE.SphereGeometry(0.0095, 12, 10));
    for (let r = 0; r < 6; r++) {
      const m = new THREE.Mesh(ringGeo, ureterMat);
      m.position.copy(uCurve.getPointAt(r / 5));
      root.add(m);
      ureterRings.push(m);
    }
  }

  // Urinary Bladder + Urethra
  const bladder = new THREE.Mesh(
    trackGeo(tracker, new THREE.SphereGeometry(0.056, 32, 24)),
    ureterMat
  );
  bladder.position.set(0, -0.168, 0.012);
  bladder.scale.set(1.08, 0.88, 0.92);
  root.add(bladder);

  const urineStream = createCurveParticleStream(
    tracker,
    root,
    [
      ...ureterCurves,
      new THREE.CatmullRomCurve3(
        henleCurve.getPoints(16).map((p) => p.clone().add(nephronGroup.position))
      ),
    ],
    lightweight ? 26 : 42,
    0xfacc15,
    0.005,
    [0.24, 0.34],
    lightweight
  );

  return {
    root,
    cameraPos: [0.06, 1.04, 0.68],
    cameraTarget: [0.0, 1.0, 0.0],
    cutawayWalls,
    interiorGroups,
    update: (elapsedSec, cutawayEnabled) => {
      for (const w of cutawayWalls) w.visible = !cutawayEnabled;
      for (let i = 0; i < ureterRings.length; i++) {
        const wave = Math.sin(elapsedSec * 4.2 - (i % 6) * 0.85);
        const s = 0.85 + Math.max(0, wave) * 0.42;
        ureterRings[i].scale.set(s, 1, s);
      }
      bladder.scale.set(
        1.08 + Math.sin(elapsedSec * 1.4) * 0.025,
        0.88 + Math.sin(elapsedSec * 1.4) * 0.02,
        0.92 + Math.sin(elapsedSec * 1.4) * 0.025
      );
      glomerulus.rotation.y = elapsedSec * 0.25;
      updateCurveParticleStream(urineStream, elapsedSec, 1.0, 1.4);
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 6. MUSCULAR: Striated Belly + Tendons + Sliding Actin-Myosin Filaments     */
/* -------------------------------------------------------------------------- */
export function buildMuscularStage(ctx: StageBuildContext): StageBuildResult {
  const { tracker, textures, lightweight } = ctx;
  const root = new THREE.Group();
  root.position.set(0, 1.0, 0);

  const cutawayWalls: THREE.Object3D[] = [];
  const interiorGroups: THREE.Object3D[] = [];

  const muscleMat = createWetPhysicalMaterial(tracker, {
    color: 0xf5e2e2,
    triplet: textures.getTriplet('muscle'),
    normalScale: 1.15,
    clearcoat: 0.86,
    clearcoatRoughness: 0.14,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
    side: THREE.DoubleSide,
  });

  const tendonMat = createWetPhysicalMaterial(tracker, {
    color: 0xfaf6f0,
    triplet: textures.getTriplet('tendon'),
    normalScale: 0.65,
    clearcoat: 0.75,
    clearcoatRoughness: 0.18,
    sheen: 0.65,
    sheenColor: 0xffffff,
  });

  // Top & Bottom Tendon Anchors
  const topTendon = new THREE.Mesh(
    trackGeo(tracker, new THREE.CylinderGeometry(0.024, 0.044, 0.11, 24)),
    tendonMat
  );
  topTendon.position.set(0, 0.17, 0);
  const botTendon = new THREE.Mesh(
    trackGeo(tracker, new THREE.CylinderGeometry(0.044, 0.022, 0.11, 24)),
    tendonMat
  );
  botTendon.position.set(0, -0.17, 0);
  root.add(topTendon, botTendon);

  // Fusiform Striated Muscle Belly (Cutaway anteriorly to expose sliding sarcomere!)
  const makeBellyHalf = (phiStart: number, phiLen: number) => {
    const g = trackGeo(
      tracker,
      new THREE.SphereGeometry(0.092, lightweight ? 28 : 52, 40, phiStart, phiLen)
    );
    sculptGeometry(g, (v) => {
      v.y *= 1.58;
      v.x *= 0.85;
      v.z *= 0.88;
      const ang = Math.atan2(v.z, v.x);
      const ridge = Math.sin(ang * 18) * 0.0028 + organicNoise3D(v.x, v.y, v.z, 0.0014);
      v.x += Math.cos(ang) * ridge;
      v.z += Math.sin(ang) * ridge;
    });
    return new THREE.Mesh(g, muscleMat);
  };

  const bellyBack = makeBellyHalf(Math.PI * 0.85, Math.PI * 1.3);
  const bellyFront = makeBellyHalf(-Math.PI * 0.15, Math.PI * 1.0);
  root.add(bellyBack, bellyFront);
  cutawayWalls.push(bellyFront);

  // Sarcomere Cutaway: Sliding Actin (Gold/Cyan) & Thick Myosin (Crimson) Filaments
  const sarcomereHost = new THREE.Group();
  sarcomereHost.position.set(0, 0, 0.015);
  root.add(sarcomereHost);
  interiorGroups.push(sarcomereHost);

  const myosinMat = createWetPhysicalMaterial(tracker, {
    color: 0xdc2626,
    roughness: 0.22,
    clearcoat: 0.85,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.25,
  });
  const actinMat = createWetPhysicalMaterial(tracker, {
    color: 0xfacc15,
    roughness: 0.22,
    clearcoat: 0.85,
    emissive: 0xca8a04,
    emissiveIntensity: 0.35,
  });

  // Central M-line thick Myosin rods
  const myosinGeo = trackGeo(tracker, new THREE.CylinderGeometry(0.0055, 0.0055, 0.11, 12));
  for (let i = -2; i <= 2; i++) {
    const rod = new THREE.Mesh(myosinGeo, myosinMat);
    rod.position.set(i * 0.018, 0, (i % 2) * 0.012);
    sarcomereHost.add(rod);
  }

  // Sliding Upper & Lower Z-Discs carrying Thin Actin Filaments
  const upperZGroup = new THREE.Group();
  const lowerZGroup = new THREE.Group();
  sarcomereHost.add(upperZGroup, lowerZGroup);

  const actinGeo = trackGeo(tracker, new THREE.CylinderGeometry(0.0032, 0.0032, 0.088, 10));
  for (let i = -2; i <= 2; i++) {
    const xOff = i * 0.018 + 0.009;
    const zOff = (i % 2) * 0.012;
    const topFilament = new THREE.Mesh(actinGeo, actinMat);
    topFilament.position.set(xOff, -0.044, zOff);
    upperZGroup.add(topFilament);

    const botFilament = new THREE.Mesh(actinGeo, actinMat);
    botFilament.position.set(xOff, 0.044, zOff);
    lowerZGroup.add(botFilament);
  }

  const zBarGeo = trackGeo(tracker, new THREE.BoxGeometry(0.105, 0.008, 0.03));
  upperZGroup.add(new THREE.Mesh(zBarGeo, tendonMat));
  lowerZGroup.add(new THREE.Mesh(zBarGeo, tendonMat));

  return {
    root,
    cameraPos: [0.06, 1.02, 0.66],
    cameraTarget: [0.0, 1.0, 0.0],
    cutawayWalls,
    interiorGroups,
    update: (elapsedSec, cutawayEnabled) => {
      for (const w of cutawayWalls) w.visible = !cutawayEnabled;
      const contract = 0.5 + 0.5 * Math.sin(elapsedSec * 2.2);

      // Muscle belly thickens radially and shortens slightly on contraction
      const radial = 1 + 0.14 * contract;
      const length = 1 - 0.1 * contract;
      bellyBack.scale.set(radial, length, radial);
      bellyFront.scale.set(radial, length, radial);

      topTendon.position.y = 0.17 - 0.018 * contract;
      botTendon.position.y = -0.17 + 0.018 * contract;

      // Sliding Filament Theory: Z-discs + thin actin filaments slide inward toward M-line
      const zDist = 0.115 - 0.036 * contract;
      upperZGroup.position.y = zDist;
      lowerZGroup.position.y = -zDist;
      actinMat.emissiveIntensity = 0.2 + contract * 0.55;
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 7. SKELETAL: Synovial Hinge Joint Articulation + Haversian Osteon Cutaway  */
/* -------------------------------------------------------------------------- */
export function buildSkeletalStage(ctx: StageBuildContext): StageBuildResult {
  const { tracker, textures } = ctx;
  const root = new THREE.Group();
  root.position.set(0, 1.0, 0);

  const cutawayWalls: THREE.Object3D[] = [];
  const interiorGroups: THREE.Object3D[] = [];

  const boneTriplet = textures.getTriplet('bone');
  const boneMat = createWetPhysicalMaterial(tracker, {
    color: 0xf7f2e6,
    triplet: boneTriplet,
    normalScale: 0.85,
    clearcoat: 0.34,
    clearcoatRoughness: 0.26,
    sheen: 0.25,
    sheenColor: 0xfef3c7,
    side: THREE.DoubleSide,
  });

  const cartilageMat = createWetPhysicalMaterial(tracker, {
    color: 0xdbeafe,
    roughness: 0.16,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
    sheen: 0.5,
    sheenColor: 0xffffff,
  });

  const osteonMat = createWetPhysicalMaterial(tracker, {
    color: 0xebdcb8,
    triplet: boneTriplet,
    normalScale: 0.95,
    clearcoat: 0.48,
    clearcoatRoughness: 0.2,
  });

  // Left: Articulating Synovial Hinge Joint (Distal Femur + Hyaline Condyles + Tibia)
  const jointGroup = new THREE.Group();
  jointGroup.position.set(-0.075, 0, 0);
  root.add(jointGroup);

  const femurGroup = new THREE.Group();
  femurGroup.position.set(0, 0.015, 0);
  jointGroup.add(femurGroup);

  const femurShaft = new THREE.Mesh(
    trackGeo(tracker, new THREE.CylinderGeometry(0.025, 0.032, 0.155, 24)),
    boneMat
  );
  femurShaft.position.y = 0.095;
  femurGroup.add(femurShaft);

  for (const s of [-1, 1] as const) {
    const condyle = new THREE.Mesh(
      trackGeo(tracker, new THREE.SphereGeometry(0.028, 24, 20)),
      cartilageMat
    );
    condyle.position.set(s * 0.022, 0.01, 0);
    condyle.scale.set(0.88, 0.95, 1.25);
    femurGroup.add(condyle);
  }

  // Tibia Plateau + Meniscus Pivot (flexes smoothly)
  const tibiaPivot = new THREE.Group();
  tibiaPivot.position.set(0, -0.01, 0);
  jointGroup.add(tibiaPivot);

  const plateau = new THREE.Mesh(
    trackGeo(tracker, new THREE.CylinderGeometry(0.046, 0.03, 0.038, 24)),
    boneMat
  );
  plateau.position.y = -0.025;
  const tibiaShaft = new THREE.Mesh(
    trackGeo(tracker, new THREE.CylinderGeometry(0.028, 0.022, 0.135, 24)),
    boneMat
  );
  tibiaShaft.position.y = -0.105;
  const meniscus = new THREE.Mesh(
    trackGeo(tracker, new THREE.TorusGeometry(0.034, 0.0065, 10, 28)),
    cartilageMat
  );
  meniscus.rotation.x = Math.PI * 0.5;
  meniscus.position.y = -0.002;
  tibiaPivot.add(plateau, tibiaShaft, meniscus);

  // Right: High-Detail Cutaway Haversian Osteon (Concentric Lamellae + Central Vessel)
  const osteonGroup = new THREE.Group();
  osteonGroup.position.set(0.098, 0.0, 0);
  root.add(osteonGroup);

  for (let ring = 0; ring < 4; ring++) {
    const rOuter = 0.056 - ring * 0.011;
    const h = 0.14 + ring * 0.038;
    const cyl = new THREE.Mesh(
      trackGeo(tracker, new THREE.CylinderGeometry(rOuter, rOuter, h, 32, 1, false, 0, Math.PI * 1.45)),
      ring % 2 === 0 ? boneMat : osteonMat
    );
    cyl.rotation.y = Math.PI * 0.25;
    osteonGroup.add(cyl);
  }

  // Central Haversian Artery & Vein inside Canal
  const haversianArtery = new THREE.Mesh(
    trackGeo(tracker, new THREE.CylinderGeometry(0.0055, 0.0055, 0.28, 14)),
    createWetPhysicalMaterial(tracker, { color: 0xef4444, clearcoat: 0.88, roughness: 0.22 })
  );
  haversianArtery.position.x = -0.005;
  const haversianVein = new THREE.Mesh(
    trackGeo(tracker, new THREE.CylinderGeometry(0.005, 0.005, 0.28, 14)),
    createWetPhysicalMaterial(tracker, { color: 0x3b82f6, clearcoat: 0.88, roughness: 0.22 })
  );
  haversianVein.position.x = 0.006;
  osteonGroup.add(haversianArtery, haversianVein);

  // Exterior cover for Osteon when Cutaway View is OFF
  const osteonCover = new THREE.Mesh(
    trackGeo(tracker, new THREE.CylinderGeometry(0.058, 0.058, 0.142, 32, 1, false, Math.PI * 1.45, Math.PI * 0.55)),
    boneMat
  );
  osteonCover.rotation.y = Math.PI * 0.25;
  osteonGroup.add(osteonCover);
  cutawayWalls.push(osteonCover);

  return {
    root,
    cameraPos: [0.05, 1.04, 0.68],
    cameraTarget: [0.01, 1.0, 0.0],
    cutawayWalls,
    interiorGroups,
    update: (elapsedSec, cutawayEnabled) => {
      for (const w of cutawayWalls) w.visible = !cutawayEnabled;
      // Smooth physiological knee flexion-extension cycle
      const flex = 0.5 + 0.5 * Math.sin(elapsedSec * 1.6);
      tibiaPivot.rotation.x = -0.62 * flex;
    },
  };
}

export type SystemStageBuilderFn = (ctx: StageBuildContext) => StageBuildResult;
export type PrimaryBuiltSystemKey = Extract<
  MBBSSystemKey,
  'cardiovascular' | 'respiratory' | 'nervous' | 'digestive' | 'urinary' | 'muscular' | 'skeletal'
>;
