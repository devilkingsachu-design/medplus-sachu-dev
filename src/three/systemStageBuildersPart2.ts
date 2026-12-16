import * as THREE from 'three';
import {
  createCurveParticleStream,
  organicNoise3D,
  sculptGeometry,
  StageBuildContext,
  StageBuildResult,
  trackGeo,
  updateCurveParticleStream,
} from './systemStageBuilders';
import { createWetPhysicalMaterial } from './systemStageTextures';

/* -------------------------------------------------------------------------- */
/* 8. LYMPHATIC: Cutaway Lymph Node + Beaded Lymphangion One-Way Flap Valves  */
/* -------------------------------------------------------------------------- */
export function buildLymphaticStage(ctx: StageBuildContext): StageBuildResult {
  const { tracker, textures, lightweight } = ctx;
  const root = new THREE.Group();
  root.position.set(0, 1.0, 0);

  const cutawayWalls: THREE.Object3D[] = [];
  const interiorGroups: THREE.Object3D[] = [];

  const nodeCapsuleMat = createWetPhysicalMaterial(tracker, {
    triplet: textures.getTriplet('mucosa'),
    color: 0x6ac488,
    normalScale: 0.95,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
    side: THREE.DoubleSide,
  });

  const follicleMat = createWetPhysicalMaterial(tracker, {
    triplet: textures.getTriplet('mucosa'),
    color: 0x4ade80,
    normalScale: 0.85,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
    emissive: 0x15803d,
    emissiveIntensity: 0.28,
  });

  const vesselGlassMat = createWetPhysicalMaterial(tracker, {
    color: 0xbbf7d0,
    roughness: 0.16,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const valveMat = createWetPhysicalMaterial(tracker, {
    color: 0xdcfce7,
    roughness: 0.22,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
  });

  // Left: Sculpted Bean-Shaped Lymph Node (Cutaway exposes Germinal Follicles)
  const nodeGroup = new THREE.Group();
  nodeGroup.position.set(-0.085, 0.015, 0);
  root.add(nodeGroup);

  const makeNodeHalf = (phiStart: number, phiLen: number) => {
    const g = trackGeo(
      tracker,
      new THREE.SphereGeometry(0.085, lightweight ? 24 : 40, 30, phiStart, phiLen)
    );
    sculptGeometry(g, (v) => {
      v.x *= 0.92;
      v.y *= 1.32;
      v.z *= 0.65;
      if (v.x > 0.01) {
        v.x -= Math.exp(-(v.y * v.y) / 0.003) * 0.025;
      }
      const n = organicNoise3D(v.x, v.y, v.z, 0.002);
      v.x += n;
      v.z += n * 0.8;
    });
    return new THREE.Mesh(g, nodeCapsuleMat);
  };

  const nodeBack = makeNodeHalf(Math.PI * 0.9, Math.PI * 1.2);
  const nodeFront = makeNodeHalf(-Math.PI * 0.1, Math.PI * 1.0);
  nodeGroup.add(nodeBack, nodeFront);
  cutawayWalls.push(nodeFront);

  // Germinal Center Lymphoid Follicles inside Node Cortex
  const follicleGeo = trackGeo(tracker, new THREE.SphereGeometry(0.016, 16, 14));
  const folliclePositions: [number, number, number][] = [
    [-0.035, 0.062, 0.006],
    [-0.048, 0.022, 0.008],
    [-0.045, -0.024, 0.008],
    [-0.032, -0.064, 0.006],
    [0.012, 0.072, 0.004],
    [0.014, -0.068, 0.004],
  ];
  for (const fp of folliclePositions) {
    const f = new THREE.Mesh(follicleGeo, follicleMat);
    f.position.set(...fp);
    nodeGroup.add(f);
    interiorGroups.push(f);
  }

  // Right: Translucent Beaded Lymphatic Vessel with Physical One-Way Bicuspid Valves
  const vesselCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.095, -0.18, 0),
    new THREE.Vector3(0.088, -0.09, 0.006),
    new THREE.Vector3(0.095, 0.0, 0.004),
    new THREE.Vector3(0.088, 0.09, -0.004),
    new THREE.Vector3(0.095, 0.18, 0),
  ]);
  const vesselTube = new THREE.Mesh(
    trackGeo(tracker, new THREE.TubeGeometry(vesselCurve, 44, 0.024, 20, false)),
    vesselGlassMat
  );
  root.add(vesselTube);

  // Afferent -> Node -> Efferent connecting vessel
  const afferentCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.145, 0.145, 0),
    new THREE.Vector3(-0.125, 0.095, 0.004),
    new THREE.Vector3(-0.04, 0.015, 0.005),
    new THREE.Vector3(0.092, 0.01, 0.004),
    new THREE.Vector3(0.095, 0.18, 0),
  ]);
  root.add(
    new THREE.Mesh(
      trackGeo(tracker, new THREE.TubeGeometry(afferentCurve, 36, 0.0095, 12, false)),
      vesselGlassMat
    )
  );

  // Hinged One-Way Bicuspid Valves inside the Lymphatic Vessel
  const valvePairs: Array<{ left: THREE.Group; right: THREE.Group; phase: number }> = [];
  const flapGeo = trackGeo(tracker, new THREE.BoxGeometry(0.02, 0.032, 0.0025));
  flapGeo.translate(0, 0.016, 0);

  for (let v = 0; v < 3; v++) {
    const yPos = -0.1 + v * 0.1;
    const host = new THREE.Group();
    host.position.set(0.092, yPos, 0.003);
    root.add(host);

    const leftPivot = new THREE.Group();
    leftPivot.position.x = -0.02;
    const rightPivot = new THREE.Group();
    rightPivot.position.x = 0.02;

    leftPivot.add(new THREE.Mesh(flapGeo, valveMat));
    rightPivot.add(new THREE.Mesh(flapGeo, valveMat));
    host.add(leftPivot, rightPivot);
    valvePairs.push({ left: leftPivot, right: rightPivot, phase: v * 0.32 });
  }

  const lymphStream = createCurveParticleStream(
    tracker,
    root,
    [vesselCurve, afferentCurve],
    lightweight ? 26 : 42,
    0x22c55e,
    0.0056,
    [0.24, 0.34],
    lightweight
  );

  return {
    root,
    cameraPos: [0.06, 1.03, 0.66],
    cameraTarget: [0.0, 1.0, 0.0],
    cutawayWalls,
    interiorGroups,
    update: (elapsedSec, cutawayEnabled) => {
      for (const w of cutawayWalls) w.visible = !cutawayEnabled;
      follicleMat.emissiveIntensity = 0.22 + 0.18 * (0.5 + 0.5 * Math.sin(elapsedSec * 2.5));

      // Sequential one-way valve pumping (prevents backflow!)
      for (const vp of valvePairs) {
        const p = (elapsedSec * 0.85 - vp.phase + 4) % 1;
        const open = p < 0.48 ? Math.sin((p / 0.48) * Math.PI) : 0;
        const tilt = 0.62 - open * 0.55; // 0.62 rad = closed tips touching; ~0.07 rad = open upward
        vp.left.rotation.z = -tilt;
        vp.right.rotation.z = tilt;
      }

      updateCurveParticleStream(lymphStream, elapsedSec, 1.0, 1.3);
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 9. ENDOCRINE: Vascularized Pituitary, Thyroid & Adrenal Hormone Release    */
/* -------------------------------------------------------------------------- */
export function buildEndocrineStage(ctx: StageBuildContext): StageBuildResult {
  const { tracker, textures, lightweight } = ctx;
  const root = new THREE.Group();
  root.position.set(0, 1.0, 0);

  const cutawayWalls: THREE.Object3D[] = [];
  const interiorGroups: THREE.Object3D[] = [];

  const thyroidMat = createWetPhysicalMaterial(tracker, {
    triplet: textures.getTriplet('mucosa'),
    color: 0xe68882,
    normalScale: 1.0,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
    side: THREE.DoubleSide,
  });

  const adrenalMat = createWetPhysicalMaterial(tracker, {
    triplet: textures.getTriplet('cortex'),
    color: 0xecb956,
    normalScale: 0.95,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
    side: THREE.DoubleSide,
  });

  const capillaryMat = createWetPhysicalMaterial(tracker, {
    triplet: textures.getTriplet('vessel_red'),
    color: 0xffebeb,
    normalScale: 0.85,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
  });

  // Top: Hypothalamus & Bilobed Pituitary Gland on Infundibulum Stalk
  const pitGroup = new THREE.Group();
  pitGroup.position.set(0, 0.165, 0);
  root.add(pitGroup);

  const stalk = new THREE.Mesh(
    trackGeo(tracker, new THREE.CylinderGeometry(0.011, 0.008, 0.045, 16)),
    createWetPhysicalMaterial(tracker, {
      triplet: textures.getTriplet('cortex'),
      color: 0xf7e1d0,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    })
  );
  stalk.position.y = 0.025;
  const antPitGeo = trackGeo(tracker, new THREE.SphereGeometry(0.022, 24, 20));
  sculptGeometry(antPitGeo, (v) => {
    v.addScaledVector(v.clone().normalize(), organicNoise3D(v.x, v.y, v.z, 0.001));
  });
  const antPit = new THREE.Mesh(antPitGeo, thyroidMat);
  antPit.position.set(0, -0.005, 0.008);
  antPit.scale.set(1.15, 0.9, 0.9);
  const postPit = new THREE.Mesh(
    trackGeo(tracker, new THREE.SphereGeometry(0.017, 20, 16)),
    createWetPhysicalMaterial(tracker, {
      triplet: textures.getTriplet('cortex'),
      color: 0xf7ead2,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    })
  );
  postPit.position.set(0, -0.005, -0.012);
  pitGroup.add(stalk, antPit, postPit);

  // Center: Butterfly Thyroid Gland wrapping Tracheal Cartilage
  const thyroidGroup = new THREE.Group();
  thyroidGroup.position.set(0, 0.045, 0);
  root.add(thyroidGroup);

  const isthmus = new THREE.Mesh(
    trackGeo(tracker, new THREE.CapsuleGeometry(0.015, 0.046, 10, 18)),
    thyroidMat
  );
  isthmus.rotation.z = Math.PI * 0.5;
  isthmus.position.set(0, -0.01, 0.02);
  thyroidGroup.add(isthmus);

  for (const s of [-1, 1] as const) {
    const lobeGeo = trackGeo(tracker, new THREE.SphereGeometry(0.036, 32, 24));
    sculptGeometry(lobeGeo, (v) => {
      v.x *= 0.82;
      v.y *= 1.55;
      v.z *= 0.78;
      const n = organicNoise3D(v.x, v.y, v.z, 0.0018);
      v.x += n;
      v.z += n;
    });
    const lobe = new THREE.Mesh(lobeGeo, thyroidMat);
    lobe.position.set(s * 0.042, 0.002, 0.005);
    lobe.rotation.z = -s * 0.16;
    thyroidGroup.add(lobe);
  }

  // Bottom: Cutaway Suprarenal (Adrenal) Gland (Golden Cortex + Dark Medulla)
  const adrenalGroup = new THREE.Group();
  adrenalGroup.position.set(0, -0.105, 0);
  root.add(adrenalGroup);

  const adrBackGeo = trackGeo(
    tracker,
    new THREE.ConeGeometry(0.068, 0.092, 32, 10, false, Math.PI * 0.85, Math.PI * 1.3)
  );
  sculptGeometry(adrBackGeo, (v) => {
    const n = organicNoise3D(v.x, v.y, v.z, 0.002);
    v.x += n;
    v.z += n;
  });
  const adrBack = new THREE.Mesh(adrBackGeo, adrenalMat);
  const adrFrontGeo = trackGeo(
    tracker,
    new THREE.ConeGeometry(0.069, 0.092, 32, 10, false, -Math.PI * 0.15, Math.PI * 1.0)
  );
  sculptGeometry(adrFrontGeo, (v) => {
    const n = organicNoise3D(v.x, v.y, v.z, 0.002);
    v.x += n;
    v.z += n;
  });
  const adrFront = new THREE.Mesh(adrFrontGeo, adrenalMat);
  const adrMedulla = new THREE.Mesh(
    trackGeo(tracker, new THREE.ConeGeometry(0.034, 0.058, 18)),
    createWetPhysicalMaterial(tracker, {
      triplet: textures.getTriplet('endocardium'),
      color: 0xa6411c,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
      emissive: 0xb45309,
      emissiveIntensity: 0.25,
    })
  );
  adrMedulla.position.y = -0.008;
  adrenalGroup.add(adrBack, adrFront, adrMedulla);
  cutawayWalls.push(adrFront);

  // Rich Vascular Capillary Loops & Pulsatile Hormone Release Particles
  const hormoneCurves: THREE.CatmullRomCurve3[] = [
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.01, 0.16, 0.008),
      new THREE.Vector3(-0.042, 0.08, 0.012),
      new THREE.Vector3(-0.042, 0.045, 0.018),
      new THREE.Vector3(-0.075, -0.02, 0.01),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.01, 0.16, 0.008),
      new THREE.Vector3(0.042, 0.08, 0.012),
      new THREE.Vector3(0.042, 0.045, 0.018),
      new THREE.Vector3(0.075, -0.02, 0.01),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.11, 0.005),
      new THREE.Vector3(0.055, -0.125, 0.018),
      new THREE.Vector3(0.105, -0.16, 0.01),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.11, 0.005),
      new THREE.Vector3(-0.055, -0.125, 0.018),
      new THREE.Vector3(-0.105, -0.16, 0.01),
    ]),
  ];

  for (const hc of hormoneCurves) {
    root.add(
      new THREE.Mesh(
        trackGeo(tracker, new THREE.TubeGeometry(hc, 20, 0.0034, 8, false)),
        capillaryMat
      )
    );
  }

  const hormoneStream = createCurveParticleStream(
    tracker,
    root,
    hormoneCurves,
    lightweight ? 26 : 44,
    0xf59e0b,
    0.0056,
    [0.28, 0.42],
    lightweight
  );

  return {
    root,
    cameraPos: [0.06, 1.03, 0.64],
    cameraTarget: [0.0, 1.01, 0.0],
    cutawayWalls,
    interiorGroups,
    update: (elapsedSec, cutawayEnabled) => {
      for (const w of cutawayWalls) w.visible = !cutawayEnabled;
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 2.6);
      thyroidMat.emissive.setHex(0xb45309);
      thyroidMat.emissiveIntensity = 0.04 + pulse * 0.14;
      adrenalMat.emissive.setHex(0xd97706);
      adrenalMat.emissiveIntensity = 0.04 + pulse * 0.16;
      updateCurveParticleStream(hormoneStream, elapsedSec, 1.0, 1.25);
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 10. REPRODUCTIVE: Sex-Aware High-Detail Cutaway Uterus/Testis + Transport  */
/* -------------------------------------------------------------------------- */
export function buildReproductiveStage(ctx: StageBuildContext): StageBuildResult {
  const { tracker, textures, sex, lightweight } = ctx;
  const root = new THREE.Group();
  root.position.set(0, 1.0, 0);

  const cutawayWalls: THREE.Object3D[] = [];
  const interiorGroups: THREE.Object3D[] = [];

  const myometriumMat = createWetPhysicalMaterial(tracker, {
    triplet: textures.getTriplet('muscle'),
    color: 0xe38496,
    normalScale: 1.0,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
    side: THREE.DoubleSide,
  });

  const endometriumMat = createWetPhysicalMaterial(tracker, {
    triplet: textures.getTriplet('endocardium'),
    color: 0xd96678,
    normalScale: 1.05,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
    side: THREE.DoubleSide,
  });

  if (sex === 'female') {
    // Pear-shaped Uterus (posterior endometrium + anterior cutaway myometrium)
    const makeUterusHalf = (phiStart: number, phiLen: number, mat: THREE.Material) => {
      const g = trackGeo(
        tracker,
        new THREE.SphereGeometry(0.072, lightweight ? 24 : 38, 30, phiStart, phiLen)
      );
      sculptGeometry(g, (v) => {
        const yT = THREE.MathUtils.clamp((0.072 - v.y) / 0.144, 0, 1);
        const taper = 1.05 - 0.56 * Math.pow(yT, 1.2);
        v.x *= taper;
        v.z *= taper * 0.72;
        v.y *= 1.35;
        const n = organicNoise3D(v.x, v.y, v.z, 0.002);
        v.x += n;
        v.z += n * 0.8;
      });
      return new THREE.Mesh(g, mat);
    };

    const uterusBack = makeUterusHalf(Math.PI * 0.9, Math.PI * 1.2, endometriumMat);
    const uterusFront = makeUterusHalf(-Math.PI * 0.1, Math.PI * 1.0, myometriumMat);
    root.add(uterusBack, uterusFront);
    cutawayWalls.push(uterusFront);

    // Sweeping Fallopian Tubes + Follicular Ovaries
    const tubeCurves: THREE.CatmullRomCurve3[] = [];
    for (const s of [-1, 1] as const) {
      const tc = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.145, 0.048, -0.006),
        new THREE.Vector3(s * 0.132, 0.095, 0.008),
        new THREE.Vector3(s * 0.075, 0.088, 0.004),
        new THREE.Vector3(s * 0.032, 0.056, 0),
        new THREE.Vector3(0, 0.025, 0),
      ]);
      tubeCurves.push(tc);
      root.add(
        new THREE.Mesh(
          trackGeo(tracker, new THREE.TubeGeometry(tc, 28, 0.009, 12, false)),
          myometriumMat
        )
      );
      const ovaryGeo = trackGeo(tracker, new THREE.SphereGeometry(0.026, 24, 20));
      sculptGeometry(ovaryGeo, (v) => {
        const follicle = Math.max(0, Math.sin(v.x * 110) * Math.cos(v.y * 110)) * 0.0028;
        v.addScaledVector(v.clone().normalize(), follicle + organicNoise3D(v.x, v.y, v.z, 0.0014));
      });
      const ovary = new THREE.Mesh(
        ovaryGeo,
        createWetPhysicalMaterial(tracker, {
          triplet: textures.getTriplet('cortex'),
          color: 0xf4dac9,
          normalScale: 1.0,
          clearcoat: 0.9,
          clearcoatRoughness: 0.12,
          sheen: 0.6,
          sheenRoughness: 0.4,
          sheenColor: 0xff5a5f,
        })
      );
      ovary.position.set(s * 0.125, 0.038, -0.008);
      ovary.scale.set(1.2, 0.85, 0.85);
      root.add(ovary);
    }

    const gameteStream = createCurveParticleStream(
      tracker,
      root,
      tubeCurves,
      lightweight ? 18 : 28,
      0xf472b6,
      0.0052,
      [0.2, 0.28],
      lightweight
    );

    return {
      root,
      cameraPos: [0.05, 1.04, 0.62],
      cameraTarget: [0.0, 1.01, 0.0],
      cutawayWalls,
      interiorGroups,
      update: (elapsedSec, cutawayEnabled) => {
        for (const w of cutawayWalls) w.visible = !cutawayEnabled;
        const wave = Math.sin(elapsedSec * 2.0) * 0.025;
        uterusBack.scale.set(1 + wave, 1 - wave * 0.4, 1 + wave);
        updateCurveParticleStream(gameteStream, elapsedSec, 1.0, 1.25);
      },
    };
  }

  // Male Reproductive: Cutaway Testis with Seminiferous Lobules + Epididymis + Vas Deferens + Prostate
  const testisBackGeo = trackGeo(
    tracker,
    new THREE.SphereGeometry(0.056, 32, 26, Math.PI * 0.9, Math.PI * 1.2)
  );
  sculptGeometry(testisBackGeo, (v) => {
    v.addScaledVector(v.clone().normalize(), organicNoise3D(v.x, v.y, v.z, 0.0014));
  });
  const testisBack = new THREE.Mesh(testisBackGeo, endometriumMat);
  testisBack.position.set(-0.045, -0.065, 0);
  testisBack.scale.set(0.88, 1.25, 0.85);
  const testisFrontGeo = trackGeo(
    tracker,
    new THREE.SphereGeometry(0.057, 32, 26, -Math.PI * 0.1, Math.PI * 1.0)
  );
  sculptGeometry(testisFrontGeo, (v) => {
    v.addScaledVector(v.clone().normalize(), organicNoise3D(v.x, v.y, v.z, 0.0014));
  });
  const testisFront = new THREE.Mesh(
    testisFrontGeo,
    createWetPhysicalMaterial(tracker, {
      triplet: textures.getTriplet('tendon'),
      color: 0xf4dfd4,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
      sheen: 0.6,
      sheenRoughness: 0.4,
      sheenColor: 0xff5a5f,
    })
  );
  testisFront.position.copy(testisBack.position);
  testisFront.scale.copy(testisBack.scale);
  root.add(testisBack, testisFront);
  cutawayWalls.push(testisFront);

  // Coiled Seminiferous Tubules inside Testis
  const tubuleKnot = new THREE.Mesh(
    trackGeo(tracker, new THREE.TorusKnotGeometry(0.026, 0.0042, 64, 10, 3, 5)),
    createWetPhysicalMaterial(tracker, {
      triplet: textures.getTriplet('cortex'),
      color: 0xf6e6d4,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    })
  );
  tubuleKnot.position.set(-0.045, -0.065, 0.005);
  root.add(tubuleKnot);

  const vasCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.045, -0.015, -0.015),
    new THREE.Vector3(-0.065, 0.055, -0.01),
    new THREE.Vector3(-0.01, 0.14, 0.0),
    new THREE.Vector3(0.048, 0.08, -0.015),
    new THREE.Vector3(0.032, 0.045, 0.01),
  ]);
  root.add(
    new THREE.Mesh(
      trackGeo(tracker, new THREE.TubeGeometry(vasCurve, 36, 0.0085, 12, false)),
      myometriumMat
    )
  );

  const prostate = new THREE.Mesh(
    trackGeo(tracker, new THREE.SphereGeometry(0.044, 24, 20)),
    myometriumMat
  );
  prostate.position.set(0.032, 0.038, 0.012);
  prostate.scale.set(1.1, 0.92, 0.95);
  root.add(prostate);

  const maleStream = createCurveParticleStream(
    tracker,
    root,
    [vasCurve],
    lightweight ? 18 : 28,
    0x38bdf8,
    0.005,
    [0.24, 0.34],
    lightweight
  );

  return {
    root,
    cameraPos: [0.05, 1.03, 0.62],
    cameraTarget: [0.0, 1.0, 0.0],
    cutawayWalls,
    interiorGroups,
    update: (elapsedSec, cutawayEnabled) => {
      for (const w of cutawayWalls) w.visible = !cutawayEnabled;
      tubuleKnot.rotation.z = Math.sin(elapsedSec * 1.4) * 0.05;
      updateCurveParticleStream(maleStream, elapsedSec, 1.0, 1.35);
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 11. INTEGUMENTARY: 3D Multi-Layer Skin Block, Hair Follicle & Sweat Gland  */
/* -------------------------------------------------------------------------- */
export function buildIntegumentaryStage(ctx: StageBuildContext): StageBuildResult {
  const { tracker, textures, lightweight } = ctx;
  const root = new THREE.Group();
  root.position.set(0, 1.0, 0);

  const cutawayWalls: THREE.Object3D[] = [];
  const interiorGroups: THREE.Object3D[] = [];

  const epidermisMat = createWetPhysicalMaterial(tracker, {
    triplet: textures.getTriplet('skin'),
    color: 0xffffff,
    normalScale: 0.95,
    clearcoat: 0.72,
    clearcoatRoughness: 0.2,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
  });

  const dermisMat = createWetPhysicalMaterial(tracker, {
    triplet: textures.getTriplet('mucosa'),
    color: 0xf09fa5,
    normalScale: 1.0,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
  });

  const adiposeMat = createWetPhysicalMaterial(tracker, {
    triplet: textures.getTriplet('cortex'),
    color: 0xf6d56e,
    normalScale: 0.9,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    sheen: 0.5,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
  });

  // Layered Tissue Block (Epidermis + Dermis + Adipose Hypodermis Lobules)
  const epiGeo = trackGeo(tracker, new THREE.BoxGeometry(0.24, 0.026, 0.18, 28, 4, 22));
  sculptGeometry(epiGeo, (v) => {
    if (v.y > 0.005) {
      v.y += Math.sin(v.x * 160) * Math.sin(v.z * 160) * 0.0014;
    }
  });
  const epiBlock = new THREE.Mesh(epiGeo, epidermisMat);
  epiBlock.position.set(0, 0.095, 0);

  const dermisBlock = new THREE.Mesh(
    trackGeo(tracker, new THREE.BoxGeometry(0.24, 0.11, 0.18)),
    dermisMat
  );
  dermisBlock.position.set(0, 0.028, 0);

  root.add(epiBlock, dermisBlock);

  // Lobulated Hypodermis Fat Cells
  const fatGeo = trackGeo(tracker, new THREE.SphereGeometry(0.022, 18, 16));
  sculptGeometry(fatGeo, (v) => {
    v.addScaledVector(v.clone().normalize(), organicNoise3D(v.x, v.y, v.z, 0.0016));
  });
  for (let ix = -3; ix <= 3; ix++) {
    for (let iz = -2; iz <= 2; iz++) {
      const fat = new THREE.Mesh(fatGeo, adiposeMat);
      fat.position.set(ix * 0.032, -0.052 - ((Math.abs(ix + iz) % 2) * 0.008), iz * 0.034);
      fat.scale.set(1.15, 0.78, 1.15);
      root.add(fat);
    }
  }

  // Oblique Hair Shaft + Follicle Bulb + Sebaceous Gland + Arrector Pili Muscle
  const hairCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.045, -0.025, 0.072),
    new THREE.Vector3(-0.02, 0.055, 0.075),
    new THREE.Vector3(0.002, 0.11, 0.078),
    new THREE.Vector3(0.026, 0.195, 0.08),
  ]);
  const hairMat = createWetPhysicalMaterial(tracker, {
    color: 0x2a1d17,
    roughness: 0.3,
    clearcoat: 0.65,
  });
  root.add(
    new THREE.Mesh(
      trackGeo(tracker, new THREE.TubeGeometry(hairCurve, 28, 0.0075, 12, false)),
      hairMat
    )
  );
  const bulb = new THREE.Mesh(
    trackGeo(tracker, new THREE.SphereGeometry(0.017, 16, 14)),
    dermisMat
  );
  bulb.position.set(-0.045, -0.025, 0.072);
  const sebaceous = new THREE.Mesh(
    trackGeo(tracker, new THREE.SphereGeometry(0.015, 16, 14)),
    adiposeMat
  );
  sebaceous.position.set(-0.025, 0.048, 0.084);
  sebaceous.scale.set(1.2, 0.85, 0.85);
  root.add(bulb, sebaceous);

  // Coiled Eccrine Sweat Gland + Spiral Sweat Duct ascending to surface pore
  const sweatCoil = new THREE.Mesh(
    trackGeo(tracker, new THREE.TorusKnotGeometry(0.018, 0.0042, 48, 10, 2, 3)),
    createWetPhysicalMaterial(tracker, { color: 0x7dd3fc, clearcoat: 0.9 })
  );
  sweatCoil.position.set(0.068, -0.018, 0.078);
  root.add(sweatCoil);

  const sweatDuctCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.068, -0.008, 0.078),
    new THREE.Vector3(0.062, 0.032, 0.082),
    new THREE.Vector3(0.072, 0.068, 0.076),
    new THREE.Vector3(0.066, 0.112, 0.08),
  ]);
  root.add(
    new THREE.Mesh(
      trackGeo(tracker, new THREE.TubeGeometry(sweatDuctCurve, 24, 0.0038, 10, false)),
      createWetPhysicalMaterial(tracker, {
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.72,
        clearcoat: 0.9,
      })
    )
  );

  // Cutaneous Capillary Loop (Red Artery -> Blue Vein)
  const capCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.095, -0.035, 0.082),
    new THREE.Vector3(-0.06, 0.062, 0.088),
    new THREE.Vector3(0.0, 0.072, 0.09),
    new THREE.Vector3(0.045, 0.055, 0.088),
    new THREE.Vector3(0.095, -0.035, 0.082),
  ]);
  root.add(
    new THREE.Mesh(
      trackGeo(tracker, new THREE.TubeGeometry(capCurve, 24, 0.0042, 10, false)),
      createWetPhysicalMaterial(tracker, { color: 0xef4444, clearcoat: 0.88 })
    )
  );

  const sweatStream = createCurveParticleStream(
    tracker,
    root,
    [sweatDuctCurve],
    lightweight ? 10 : 16,
    0x38bdf8,
    0.0042,
    [0.32, 0.45],
    lightweight
  );
  const capStream = createCurveParticleStream(
    tracker,
    root,
    [capCurve],
    lightweight ? 14 : 22,
    0xef4444,
    0.0042,
    [0.36, 0.48],
    lightweight
  );

  return {
    root,
    cameraPos: [0.16, 1.09, 0.56],
    cameraTarget: [0.0, 1.02, 0.02],
    cutawayWalls,
    interiorGroups,
    update: (elapsedSec) => {
      updateCurveParticleStream(sweatStream, elapsedSec, 1.0, 1.2);
      updateCurveParticleStream(capStream, elapsedSec, 1.0, 1.35);
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 12. SPECIAL SENSORY: Cutaway Eyeball + Spiral Cochlea with Light & Sound   */
/* -------------------------------------------------------------------------- */
export function buildSensoryStage(ctx: StageBuildContext): StageBuildResult {
  const { tracker, textures, lightweight } = ctx;
  const root = new THREE.Group();
  root.position.set(0, 1.0, 0);

  const cutawayWalls: THREE.Object3D[] = [];
  const interiorGroups: THREE.Object3D[] = [];

  const scleraMat = createWetPhysicalMaterial(tracker, {
    triplet: textures.getTriplet('tendon'),
    color: 0xfcf9f5,
    normalScale: 0.45,
    clearcoat: 0.92,
    clearcoatRoughness: 0.1,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
    side: THREE.DoubleSide,
  });

  const retinaMat = createWetPhysicalMaterial(tracker, {
    triplet: textures.getTriplet('mucosa'),
    color: 0xf59e56,
    normalScale: 0.95,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
    emissive: 0x9a3412,
    emissiveIntensity: 0.22,
    side: THREE.DoubleSide,
  });

  const corneaMat = createWetPhysicalMaterial(tracker, {
    color: 0xe0f2fe,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.46,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  const irisMat = createWetPhysicalMaterial(tracker, {
    triplet: textures.getTriplet('muscle'),
    color: 0x4f8eff,
    normalScale: 1.05,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    sheen: 0.6,
    sheenRoughness: 0.4,
    sheenColor: 0xff5a5f,
    side: THREE.DoubleSide,
  });

  // Left: High-Detail Cutaway Eyeball (facing +Z/+X)
  const eyeGroup = new THREE.Group();
  eyeGroup.position.set(-0.088, 0.015, 0);
  eyeGroup.rotation.y = 0.28;
  root.add(eyeGroup);

  // Outer Sclera Hemisphere + Removable Cutaway Dome
  const scleraBack = new THREE.Mesh(
    trackGeo(tracker, new THREE.SphereGeometry(0.088, 36, 28, Math.PI * 0.55, Math.PI * 1.45)),
    scleraMat
  );
  const scleraCut = new THREE.Mesh(
    trackGeo(tracker, new THREE.SphereGeometry(0.089, 36, 28, 0, Math.PI * 0.55)),
    scleraMat
  );
  const retinaInner = new THREE.Mesh(
    trackGeo(tracker, new THREE.SphereGeometry(0.082, 32, 24, Math.PI * 0.58, Math.PI * 1.4)),
    retinaMat
  );
  eyeGroup.add(scleraBack, scleraCut, retinaInner);
  cutawayWalls.push(scleraCut);

  // Clear Glossy Cornea Dome + Colored Dilating Iris + Biconvex Lens
  const cornea = new THREE.Mesh(
    trackGeo(tracker, new THREE.SphereGeometry(0.048, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.48)),
    corneaMat
  );
  cornea.rotation.x = Math.PI * 0.5;
  cornea.position.z = 0.064;
  const iris = new THREE.Mesh(
    trackGeo(tracker, new THREE.RingGeometry(0.014, 0.038, 32)),
    irisMat
  );
  iris.position.z = 0.072;
  const lens = new THREE.Mesh(
    trackGeo(tracker, new THREE.SphereGeometry(0.026, 24, 20)),
    corneaMat
  );
  lens.position.z = 0.05;
  lens.scale.set(1.0, 1.0, 0.52);

  // Posterior Optic Nerve
  const opticCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.012, 0, -0.08),
    new THREE.Vector3(-0.022, -0.008, -0.135),
    new THREE.Vector3(-0.038, -0.015, -0.185),
  ]);
  const opticNerve = new THREE.Mesh(
    trackGeo(tracker, new THREE.TubeGeometry(opticCurve, 18, 0.013, 14, false)),
    createWetPhysicalMaterial(tracker, { color: 0xf3e4c8, clearcoat: 0.82 })
  );
  eyeGroup.add(cornea, iris, lens, opticNerve);

  // Light Rays converging through Lens onto Fovea + Optic Nerve Action Potentials
  const rayCurves = [
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.024, 0.175),
      new THREE.Vector3(0, 0.016, 0.052),
      new THREE.Vector3(0, 0, -0.08),
      new THREE.Vector3(-0.038, -0.015, -0.182),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.024, 0.175),
      new THREE.Vector3(0, -0.016, 0.052),
      new THREE.Vector3(0, 0, -0.08),
      new THREE.Vector3(-0.038, -0.015, -0.182),
    ]),
  ];
  const lightStream = createCurveParticleStream(
    tracker,
    eyeGroup,
    rayCurves,
    lightweight ? 18 : 28,
    0xfacc15,
    0.0044,
    [0.45, 0.58],
    lightweight
  );

  // Right: Translucent 2.5-Turn Spiral Cochlea + Tympanic Membrane + Acoustic Waves
  const earGroup = new THREE.Group();
  earGroup.position.set(0.105, 0.0, 0.01);
  root.add(earGroup);

  const cochleaPts: THREE.Vector3[] = [];
  const turns = 2.5;
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    const ang = t * Math.PI * 2 * turns;
    const r = 0.062 * (1 - t * 0.72);
    cochleaPts.push(new THREE.Vector3(Math.cos(ang) * r, t * 0.065 - 0.02, Math.sin(ang) * r));
  }
  const cochleaCurve = new THREE.CatmullRomCurve3(cochleaPts);
  const cochleaMesh = new THREE.Mesh(
    trackGeo(tracker, new THREE.TubeGeometry(cochleaCurve, 72, 0.013, 14, false)),
    createWetPhysicalMaterial(tracker, {
      color: 0xc4b5fd,
      roughness: 0.18,
      clearcoat: 0.9,
      transparent: true,
      opacity: 0.65,
    })
  );
  const tympanic = new THREE.Mesh(
    trackGeo(tracker, new THREE.CircleGeometry(0.03, 24)),
    createWetPhysicalMaterial(tracker, {
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.7,
      clearcoat: 0.85,
      side: THREE.DoubleSide,
    })
  );
  tympanic.position.set(-0.075, -0.025, 0.03);
  tympanic.rotation.y = Math.PI * 0.35;
  earGroup.add(cochleaMesh, tympanic);

  const soundStream = createCurveParticleStream(
    tracker,
    earGroup,
    [cochleaCurve],
    lightweight ? 20 : 32,
    0x22d3ee,
    0.0046,
    [0.36, 0.48],
    lightweight
  );

  return {
    root,
    cameraPos: [0.06, 1.05, 0.66],
    cameraTarget: [0.0, 1.01, 0.0],
    cutawayWalls,
    interiorGroups,
    update: (elapsedSec, cutawayEnabled) => {
      for (const w of cutawayWalls) w.visible = !cutawayEnabled;
      // Subtle pupillary light reflex & tympanic sound vibration
      const pupilPulse = 0.88 + 0.22 * Math.sin(elapsedSec * 1.8);
      iris.scale.setScalar(pupilPulse);
      tympanic.position.x = -0.075 + Math.sin(elapsedSec * 18) * 0.0022;
      retinaMat.emissiveIntensity = 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(elapsedSec * 3.5));

      updateCurveParticleStream(lightStream, elapsedSec, 1.0, 1.65);
      updateCurveParticleStream(soundStream, elapsedSec, 1.0, 1.45);
    },
  };
}
