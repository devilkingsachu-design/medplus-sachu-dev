import * as THREE from 'three';

export interface DisposableResource {
  dispose: () => void;
}

export class StageResourceTracker {
  private readonly items: DisposableResource[] = [];

  public track<T extends DisposableResource>(res: T): T {
    this.items.push(res);
    return res;
  }

  public disposeAll(): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      try {
        this.items[i].dispose();
      } catch {
        // ignore double-dispose on teardown
      }
    }
    this.items.length = 0;
  }
}

export interface PBRTissueTextureTriplet {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}

export type OrganicTissueTheme =
  | 'myocardium'
  | 'endocardium'
  | 'vessel_red'
  | 'vessel_blue'
  | 'lung'
  | 'cortex'
  | 'mucosa'
  | 'muscle'
  | 'tendon'
  | 'bone'
  | 'skin';

export interface StageOrganicTextureSet {
  getTriplet: (theme: OrganicTissueTheme) => PBRTissueTextureTriplet;
  // Backward-compatible legacy aliases for auxiliary meshes
  serosalBump: THREE.Texture;
  muscleBump: THREE.Texture;
  corticalBump: THREE.Texture;
  boneBump: THREE.Texture;
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Generates synchronized 1024x1024 (512 on lightweight mobile) Albedo + Tangent-Space Normal + Roughness maps.
 * Roughness varies organically between 0.15 (wet serosal mucus gloss) and 0.55 (fibrous/adipose tissue).
 */
function buildTissueTriplet(
  tracker: StageResourceTracker,
  size: number,
  repeat: [number, number],
  theme: OrganicTissueTheme
): PBRTissueTextureTriplet {
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hCtx = heightCanvas.getContext('2d')!;

  const roughBiasCanvas = document.createElement('canvas');
  roughBiasCanvas.width = size;
  roughBiasCanvas.height = size;
  const rCtx = roughBiasCanvas.getContext('2d')!;

  // Base fills
  const palette: Record<
    OrganicTissueTheme,
    { base: string; dark: string; light: string; vein: string; fat?: boolean }
  > = {
    myocardium: { base: '#8c1d27', dark: '#540d15', light: '#b8323e', vein: '#3b0c1c', fat: true },
    endocardium: { base: '#6e1420', dark: '#420912', light: '#9e2634', vein: '#2c0812' },
    vessel_red: { base: '#b52f37', dark: '#751820', light: '#db4b52', vein: '#5a1018' },
    vessel_blue: { base: '#465187', dark: '#29315c', light: '#6472ad', vein: '#1e2447' },
    lung: { base: '#d9808e', dark: '#9e4c5c', light: '#f0aab5', vein: '#6e2d3b' },
    cortex: { base: '#dfb09f', dark: '#8c4742', light: '#f2cfc2', vein: '#7a252a' },
    mucosa: { base: '#b54652', dark: '#701d28', light: '#db6e79', vein: '#4a121b' },
    muscle: { base: '#96222c', dark: '#571018', light: '#bd3a45', vein: '#e8c4c0' },
    tendon: { base: '#ece4d8', dark: '#cfc2b0', light: '#fbf7f0', vein: '#b5a795' },
    bone: { base: '#e6dcc4', dark: '#bfb090', light: '#f5efe0', vein: '#a69574' },
    skin: { base: '#d99e82', dark: '#b37459', light: '#edc0a8', vein: '#945743' },
  };
  const pal = palette[theme];

  aCtx.fillStyle = pal.base;
  aCtx.fillRect(0, 0, size, size);

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  // Default mid-wetness (~0.24 roughness -> 61/255)
  rCtx.fillStyle = 'rgb(62,62,62)';
  rCtx.fillRect(0, 0, size, size);

  const scaleF = size / 1024;

  // 1. Multi-frequency organic mottled cellular patches (Albedo + Height + Roughness)
  const patchCount = Math.round(900 * scaleF + 320);
  for (let i = 0; i < patchCount; i++) {
    const px = seededRand(i * 3.1 + 1) * size;
    const py = seededRand(i * 7.3 + 2) * size;
    const rad = (10 + seededRand(i * 11.7) * 38) * scaleF;
    const isLight = i % 2 === 0;

    // Wrap-aware tiling draw offsets
    for (const ox of [0, px < rad ? size : px > size - rad ? -size : 0]) {
      if (ox === 0 || ox !== 0) {
        const cx = px + ox;
        if (ox !== 0 && cx === px) continue;

        const gradA = aCtx.createRadialGradient(cx, py, 0, cx, py, rad);
        gradA.addColorStop(0, isLight ? pal.light : pal.dark);
        gradA.addColorStop(1, 'rgba(0,0,0,0)');
        aCtx.globalAlpha = 0.22;
        aCtx.fillStyle = gradA;
        aCtx.beginPath();
        aCtx.arc(cx, py, rad, 0, Math.PI * 2);
        aCtx.fill();

        const hVal = isLight ? 168 : 88;
        const gradH = hCtx.createRadialGradient(cx, py, 0, cx, py, rad);
        gradH.addColorStop(0, `rgba(${hVal},${hVal},${hVal},0.34)`);
        gradH.addColorStop(1, 'rgba(128,128,128,0)');
        hCtx.fillStyle = gradH;
        hCtx.beginPath();
        hCtx.arc(cx, py, rad, 0, Math.PI * 2);
        hCtx.fill();

        // Wet valleys smoother (lower byte -> ~0.15), ridges slightly more fibrous (~0.38)
        const rByte = isLight ? 88 : 40;
        const gradR = rCtx.createRadialGradient(cx, py, 0, cx, py, rad);
        gradR.addColorStop(0, `rgba(${rByte},${rByte},${rByte},0.42)`);
        gradR.addColorStop(1, 'rgba(62,62,62,0)');
        rCtx.fillStyle = gradR;
        rCtx.beginPath();
        rCtx.arc(cx, py, rad, 0, Math.PI * 2);
        rCtx.fill();
      }
    }
  }
  aCtx.globalAlpha = 1.0;

  // 2. Tissue-specific directional striations, sulci/gyri, or lobular septa
  if (theme === 'myocardium' || theme === 'muscle' || theme === 'tendon' || theme === 'endocardium') {
    const fiberCount = Math.round(420 * scaleF + 140);
    for (let i = 0; i < fiberCount; i++) {
      const x0 = seededRand(i * 5.7) * size;
      const y0 = seededRand(i * 9.1) * size;
      const len = (75 + seededRand(i * 13.3) * 140) * scaleF;
      const angle = theme === 'myocardium' ? 0.42 + (seededRand(i) - 0.5) * 0.28 : 1.52 + (seededRand(i) - 0.5) * 0.14;
      const x1 = x0 + Math.cos(angle) * len;
      const y1 = y0 + Math.sin(angle) * len;

      aCtx.strokeStyle = i % 3 === 0 ? pal.light : pal.dark;
      aCtx.globalAlpha = theme === 'muscle' && i % 7 === 0 ? 0.34 : 0.22;
      aCtx.lineWidth = (1.2 + seededRand(i * 2.3) * 2.4) * scaleF;
      aCtx.beginPath();
      aCtx.moveTo(x0, y0);
      aCtx.lineTo(x1, y1);
      aCtx.stroke();

      const fh = i % 2 === 0 ? 195 : 65;
      hCtx.strokeStyle = `rgba(${fh},${fh},${fh},0.32)`;
      hCtx.lineWidth = aCtx.lineWidth;
      hCtx.beginPath();
      hCtx.moveTo(x0, y0);
      hCtx.lineTo(x1, y1);
      hCtx.stroke();

      // Fibrous fascicle ridges have higher roughness (~0.45-0.55)
      rCtx.strokeStyle = i % 4 === 0 ? 'rgba(136,136,136,0.48)' : 'rgba(92,92,92,0.32)';
      rCtx.lineWidth = aCtx.lineWidth;
      rCtx.beginPath();
      rCtx.moveTo(x0, y0);
      rCtx.lineTo(x1, y1);
      rCtx.stroke();
    }
    aCtx.globalAlpha = 1.0;
  }

  // Subtle yellowish epicardial fat streaks along coronary grooves (Myocardium)
  if (pal.fat) {
    for (let f = 0; f < 26; f++) {
      let fx = seededRand(f * 17.1 + 9) * size;
      let fy = seededRand(f * 23.7 + 4) * size;
      for (let step = 0; step < 9; step++) {
        const rad = (14 + seededRand(f * 11 + step) * 22) * scaleF;
        const gFat = aCtx.createRadialGradient(fx, fy, 0, fx, fy, rad);
        gFat.addColorStop(0, 'rgba(232, 206, 132, 0.52)');
        gFat.addColorStop(0.6, 'rgba(218, 178, 102, 0.22)');
        gFat.addColorStop(1, 'rgba(218, 178, 102, 0)');
        aCtx.fillStyle = gFat;
        aCtx.beginPath();
        aCtx.arc(fx, fy, rad, 0, Math.PI * 2);
        aCtx.fill();

        const rFat = rCtx.createRadialGradient(fx, fy, 0, fx, fy, rad);
        rFat.addColorStop(0, 'rgba(132,132,132,0.55)');
        rFat.addColorStop(1, 'rgba(62,62,62,0)');
        rCtx.fillStyle = rFat;
        rCtx.beginPath();
        rCtx.arc(fx, fy, rad, 0, Math.PI * 2);
        rCtx.fill();

        fx += (seededRand(f * 31 + step) - 0.35) * 42 * scaleF;
        fy += (seededRand(f * 41 + step) - 0.25) * 42 * scaleF;
      }
    }
  }

  // Cortical sulci / GI mucosal rugae fissures
  if (theme === 'cortex' || theme === 'mucosa' || theme === 'lung') {
    const foldCount = theme === 'lung' ? 140 : 110;
    for (let i = 0; i < foldCount; i++) {
      let sx = seededRand(i * 19.3) * size;
      let sy = seededRand(i * 29.7) * size;
      const lw = (theme === 'cortex' ? 5.5 : 3.2) * scaleF;

      aCtx.strokeStyle = pal.dark;
      aCtx.globalAlpha = theme === 'cortex' ? 0.52 : 0.34;
      aCtx.lineWidth = lw;
      aCtx.lineCap = 'round';
      aCtx.beginPath();
      aCtx.moveTo(sx, sy);

      hCtx.strokeStyle = 'rgba(28,28,28,0.68)';
      hCtx.lineWidth = lw * 1.15;
      hCtx.lineCap = 'round';
      hCtx.beginPath();
      hCtx.moveTo(sx, sy);

      rCtx.strokeStyle = 'rgba(42,42,42,0.65)';
      rCtx.lineWidth = lw;
      rCtx.beginPath();
      rCtx.moveTo(sx, sy);

      for (let seg = 0; seg < 6; seg++) {
        sx += Math.sin(i * 1.7 + seg * 1.2) * 34 * scaleF;
        sy += Math.cos(i * 1.3 + seg * 0.9) * 34 * scaleF;
        aCtx.lineTo(sx, sy);
        hCtx.lineTo(sx, sy);
        rCtx.lineTo(sx, sy);
      }
      aCtx.stroke();
      hCtx.stroke();
      rCtx.stroke();
    }
    aCtx.globalAlpha = 1.0;
  }

  // 3. Fine branching surface capillaries across organic tissues
  if (theme !== 'bone' && theme !== 'tendon') {
    const capTrees = Math.round(68 * scaleF + 28);
    aCtx.lineCap = 'round';
    for (let t = 0; t < capTrees; t++) {
      let vx = seededRand(t * 43.1) * size;
      let vy = seededRand(t * 61.9) * size;
      let dir = seededRand(t * 17.7) * Math.PI * 2;

      for (let seg = 0; seg < 8; seg++) {
        const stepLen = (18 + seededRand(t * 13 + seg) * 20) * scaleF;
        const nx = vx + Math.cos(dir) * stepLen;
        const ny = vy + Math.sin(dir) * stepLen;

        aCtx.strokeStyle = t % 3 === 0 ? '#b91c1c' : pal.vein;
        aCtx.globalAlpha = 0.34 - seg * 0.03;
        aCtx.lineWidth = Math.max(0.7, (2.2 - seg * 0.22) * scaleF);
        aCtx.beginPath();
        aCtx.moveTo(vx, vy);
        aCtx.lineTo(nx, ny);
        aCtx.stroke();

        // Raised vessel micro-relief + extra wet specular gloss over capillary
        hCtx.strokeStyle = 'rgba(205,205,205,0.28)';
        hCtx.lineWidth = aCtx.lineWidth;
        hCtx.beginPath();
        hCtx.moveTo(vx, vy);
        hCtx.lineTo(nx, ny);
        hCtx.stroke();

        rCtx.strokeStyle = 'rgba(38,38,38,0.55)';
        rCtx.lineWidth = aCtx.lineWidth * 1.4;
        rCtx.beginPath();
        rCtx.moveTo(vx, vy);
        rCtx.lineTo(nx, ny);
        rCtx.stroke();

        // Secondary twig bifurcation
        if (seg === 2 || seg === 5) {
          const bDir = dir + (seg % 2 === 0 ? 0.68 : -0.68);
          aCtx.beginPath();
          aCtx.moveTo(nx, ny);
          aCtx.lineTo(nx + Math.cos(bDir) * stepLen * 0.75, ny + Math.sin(bDir) * stepLen * 0.75);
          aCtx.stroke();
        }

        vx = nx;
        vy = ny;
        dir += (seededRand(t * 71 + seg) - 0.5) * 0.75;
      }
    }
    aCtx.globalAlpha = 1.0;
  }

  // Bone Haversian osteon grain & nutrient pores
  if (theme === 'bone') {
    const poreCount = Math.round(1400 * scaleF);
    for (let i = 0; i < poreCount; i++) {
      const px = seededRand(i * 13.7) * size;
      const py = seededRand(i * 29.1) * size;
      const len = (6 + seededRand(i * 7.1) * 14) * scaleF;
      aCtx.strokeStyle = i % 2 === 0 ? pal.dark : pal.light;
      aCtx.globalAlpha = 0.28;
      aCtx.lineWidth = 1.2 * scaleF;
      aCtx.beginPath();
      aCtx.moveTo(px, py);
      aCtx.lineTo(px + 2 * scaleF, py + len);
      aCtx.stroke();

      const bh = i % 2 === 0 ? 96 : 164;
      hCtx.strokeStyle = `rgba(${bh},${bh},${bh},0.35)`;
      hCtx.beginPath();
      hCtx.moveTo(px, py);
      hCtx.lineTo(px + 2 * scaleF, py + len);
      hCtx.stroke();

      rCtx.fillStyle = 'rgba(138,138,138,0.45)';
      rCtx.fillRect(px, py, 3 * scaleF, len);
    }
    aCtx.globalAlpha = 1.0;
  }

  // Convert heightCanvas -> Sobel Tangent-Space NormalMap & clamped [0.15..0.55] RoughnessMap
  const hPixels = hCtx.getImageData(0, 0, size, size).data;
  const rPixels = rCtx.getImageData(0, 0, size, size).data;

  const normalBytes = new Uint8Array(size * size * 4);
  const roughBytes = new Uint8Array(size * size * 4);
  const strength = theme === 'cortex' ? 3.2 : 2.3;

  const sampleH = (x: number, y: number): number => {
    const wx = (x + size) % size;
    const wy = (y + size) % size;
    return hPixels[(wy * size + wx) * 4] / 255;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;

      const tl = sampleH(x - 1, y - 1);
      const tc = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const ml = sampleH(x - 1, y);
      const mr = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const bc = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * strength;
      const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * strength;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + 1);

      normalBytes[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      normalBytes[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      normalBytes[idx + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      normalBytes[idx + 3] = 255;

      // Clamp roughness strictly within [0.15 (38), 0.55 (140)]
      const rVal = Math.max(38, Math.min(140, rPixels[idx]));
      roughBytes[idx] = rVal;
      roughBytes[idx + 1] = rVal;
      roughBytes[idx + 2] = rVal;
      roughBytes[idx + 3] = 255;
    }
  }

  const map = tracker.track(new THREE.CanvasTexture(albedoCanvas));
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat[0], repeat[1]);
  map.needsUpdate = true;

  const normalMap = tracker.track(
    new THREE.DataTexture(normalBytes, size, size, THREE.RGBAFormat)
  );
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(repeat[0], repeat[1]);
  normalMap.generateMipmaps = true;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.needsUpdate = true;

  const roughnessMap = tracker.track(
    new THREE.DataTexture(roughBytes, size, size, THREE.RGBAFormat)
  );
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeat[0], repeat[1]);
  roughnessMap.generateMipmaps = true;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.magFilter = THREE.LinearFilter;
  roughnessMap.needsUpdate = true;

  return { map, normalMap, roughnessMap };
}

export function createStageOrganicTextures(
  tracker: StageResourceTracker,
  lightweight: boolean
): StageOrganicTextureSet {
  const size = lightweight ? 512 : 1024;
  const cache = new Map<OrganicTissueTheme, PBRTissueTextureTriplet>();

  const getTriplet = (theme: OrganicTissueTheme): PBRTissueTextureTriplet => {
    const existing = cache.get(theme);
    if (existing) return existing;
    const repeat: [number, number] =
      theme === 'cortex' ? [2, 2] : theme === 'muscle' || theme === 'tendon' ? [3, 3] : [2, 2];
    const built = buildTissueTriplet(tracker, size, repeat, theme);
    cache.set(theme, built);
    return built;
  };

  // Lazy getters for compatibility
  const defaultSerosal = getTriplet('mucosa');
  return {
    getTriplet,
    serosalBump: defaultSerosal.normalMap,
    muscleBump: defaultSerosal.normalMap,
    corticalBump: defaultSerosal.normalMap,
    boneBump: defaultSerosal.normalMap,
  };
}

export interface WetTissueMaterialOpts {
  color?: number;
  triplet?: PBRTissueTextureTriplet;
  normalScale?: number;
  roughness?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  sheen?: number;
  sheenColor?: number;
  sheenRoughness?: number;
  bumpMap?: THREE.Texture | null;
  bumpScale?: number;
  transparent?: boolean;
  opacity?: number;
  depthWrite?: boolean;
  side?: THREE.Side;
  emissive?: number;
  emissiveIntensity?: number;
  transmission?: number;
  ior?: number;
  thickness?: number;
  metalness?: number;
}

export function createWetPhysicalMaterial(
  tracker: StageResourceTracker,
  opts: WetTissueMaterialOpts
): THREE.MeshPhysicalMaterial {
  const hasTriplet = Boolean(opts.triplet);
  const mat = new THREE.MeshPhysicalMaterial({
    color: opts.color ?? (hasTriplet ? 0xffffff : 0xb5323e),
    map: opts.triplet?.map ?? null,
    normalMap: opts.triplet?.normalMap ?? null,
    normalScale: new THREE.Vector2(opts.normalScale ?? 0.9, opts.normalScale ?? 0.9),
    roughnessMap: opts.triplet?.roughnessMap ?? null,
    // When roughnessMap is present, roughness=1.0 passes [0.15..0.55] directly from texture
    roughness: hasTriplet ? (opts.roughness ?? 1.0) : (opts.roughness ?? 0.24),
    metalness: opts.metalness ?? 0.02,
    clearcoat: opts.clearcoat ?? 0.9,
    clearcoatRoughness: opts.clearcoatRoughness ?? 0.12,
    ior: opts.ior ?? 1.43,
    sheen: opts.sheen ?? 0.6,
    sheenRoughness: opts.sheenRoughness ?? 0.4,
    sheenColor: new THREE.Color(opts.sheenColor ?? 0xff5a5f),
    bumpMap: !hasTriplet ? (opts.bumpMap ?? null) : null,
    bumpScale: opts.bumpScale ?? 0.0025,
    envMapIntensity: 1.48,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1.0,
    depthWrite: opts.depthWrite ?? !opts.transparent,
    side: opts.side ?? THREE.FrontSide,
    emissive: new THREE.Color(opts.emissive ?? 0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transmission: opts.transmission ?? 0,
    thickness: opts.thickness ?? 0,
  });
  return tracker.track(mat);
}

/**
 * Adds cinematic 3-point surgical studio lighting + warm subsurface-scattering rim (#ff5a5f)
 * plus a soft shadow-receiving surgical stage pedestal underneath for contact shadows.
 */
export function attachDedicatedStudioLights(
  stageRoot: THREE.Group,
  tracker: StageResourceTracker,
  lightweight: boolean
): void {
  // Primary Shadow-Casting Key Light (PCFSoftShadowMap)
  const key = new THREE.SpotLight(0xfff7ee, 3.6, 5.0, Math.PI / 4, 0.52, 1.15);
  key.position.set(0.62, 1.05, 0.88); // Local to stageRoot centered at (0, 1.0, 0)
  key.target.position.set(0, 0, 0);
  key.castShadow = !lightweight;
  key.shadow.mapSize.set(lightweight ? 512 : 1024, lightweight ? 512 : 1024);
  key.shadow.camera.near = 0.35;
  key.shadow.camera.far = 2.6;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.014;
  key.shadow.radius = 3.5;
  key.userData.isStageHelper = true;
  key.target.userData.isStageHelper = true;
  stageRoot.add(key, key.target);

  // Warm Subsurface-Scattering Rim Backlight (#ff5a5f)
  const sssRim = new THREE.SpotLight(0xff5a5f, 4.4, 4.5, Math.PI / 3, 0.65, 1.1);
  sssRim.position.set(-0.55, 0.38, -0.78);
  sssRim.target.position.set(0, 0, 0);
  sssRim.userData.isStageHelper = true;
  sssRim.target.userData.isStageHelper = true;
  stageRoot.add(sssRim, sssRim.target);

  // Crisp Cool Specular Rim Accent
  const specRim = new THREE.PointLight(0xe0f2fe, 1.65, 3.2, 1.4);
  specRim.position.set(0.58, 0.45, -0.62);
  specRim.userData.isStageHelper = true;
  stageRoot.add(specRim);

  // Soft Cool Fill & Under-Bounce
  const coolFill = new THREE.PointLight(0x93c5fd, 1.15, 3.2, 1.5);
  coolFill.position.set(-0.58, -0.18, 0.56);
  coolFill.userData.isStageHelper = true;
  stageRoot.add(coolFill);

  const underBounce = new THREE.PointLight(0xff5a5f, 0.85, 2.2, 1.6);
  underBounce.position.set(0, -0.42, 0.32);
  underBounce.userData.isStageHelper = true;
  stageRoot.add(underBounce);

  // Dark Surgical Contact-Shadow Disc beneath the specimen
  const shadowDiscGeo = tracker.track(new THREE.CircleGeometry(0.42, 64));
  shadowDiscGeo.rotateX(-Math.PI / 2);
  const shadowDiscMat = tracker.track(
    new THREE.MeshStandardMaterial({
      color: 0x09090d,
      roughness: 0.72,
      metalness: 0.12,
      transparent: true,
      opacity: 0.72,
    })
  );
  const shadowDisc = new THREE.Mesh(shadowDiscGeo, shadowDiscMat);
  shadowDisc.position.set(0, -0.265, 0);
  shadowDisc.receiveShadow = true;
  shadowDisc.castShadow = false;
  shadowDisc.userData.isStageHelper = true;
  stageRoot.add(shadowDisc);
}
