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

export interface StageOrganicTextureSet {
  serosalBump: THREE.CanvasTexture;
  muscleBump: THREE.CanvasTexture;
  corticalBump: THREE.CanvasTexture;
  boneBump: THREE.CanvasTexture;
}

function buildProceduralCanvasTex(
  size: number,
  repeat: [number, number],
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    draw(ctx, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.needsUpdate = true;
  return tex;
}

export function createStageOrganicTextures(
  tracker: StageResourceTracker,
  lightweight: boolean
): StageOrganicTextureSet {
  const size = lightweight ? 256 : 512;

  // Wet serosal / capillary micro-relief bump map
  const serosalBump = tracker.track(
    buildProceduralCanvasTex(size, [3, 3], (ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);

      // Soft organic lobular mottling
      for (let i = 0; i < 650; i++) {
        const x = (i * 131 + 19) % w;
        const y = (i * 211 + 37) % h;
        const r = 4 + (i % 10);
        const shade = i % 2 === 0 ? 142 : 114;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(${shade},${shade},${shade},0.22)`);
        g.addColorStop(1, 'rgba(128,128,128,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Fine sub-serosal vascular arborization
      ctx.lineWidth = 1.2;
      for (let v = 0; v < 42; v++) {
        let cx = ((v * 73) % w);
        let cy = ((v * 157) % h);
        ctx.strokeStyle = v % 2 === 0 ? 'rgba(168,168,168,0.28)' : 'rgba(98,98,98,0.26)';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        for (let s = 0; s < 6; s++) {
          cx += Math.sin(v * 1.7 + s * 0.9) * (w * 0.045);
          cy += Math.cos(v * 2.3 + s * 0.7) * (h * 0.045);
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }
    })
  );

  // Striated muscle fascicle & sarcomere micro-bump
  const muscleBump = tracker.track(
    buildProceduralCanvasTex(size, [4, 4], (ctx, w, h) => {
      ctx.fillStyle = '#7e7e7e';
      ctx.fillRect(0, 0, w, h);

      for (let x = 0; x < w; x += 3) {
        const ridge = 112 + Math.round(Math.sin(x * 0.38) * 26);
        ctx.fillStyle = `rgb(${ridge},${ridge},${ridge})`;
        ctx.fillRect(x, 0, 2, h);
      }

      // Cross-sarcomere Z-disc striations
      for (let y = 0; y < h; y += 6) {
        const alpha = (y % 12 === 0) ? 0.14 : 0.07;
        ctx.fillStyle = `rgba(210,210,210,${alpha})`;
        ctx.fillRect(0, y, w, 1);
      }
    })
  );

  // Cortical gyri/sulci & mucosal fold relief
  const corticalBump = tracker.track(
    buildProceduralCanvasTex(size, [2, 2], (ctx, w, h) => {
      ctx.fillStyle = '#909090';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 85; i++) {
        let px = (i * 89) % w;
        let py = (i * 149) % h;
        ctx.strokeStyle = 'rgba(42,42,42,0.42)';
        ctx.lineWidth = 4 + (i % 4);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(px, py);
        for (let k = 0; k < 5; k++) {
          px += Math.sin(i * 1.1 + k * 1.3) * (w * 0.06);
          py += Math.cos(i * 0.8 + k * 1.1) * (h * 0.06);
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    })
  );

  // Compact bone / trabecular grain
  const boneBump = tracker.track(
    buildProceduralCanvasTex(size, [3, 3], (ctx, w, h) => {
      ctx.fillStyle = '#848484';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1600; i++) {
        const x = (i * 97) % w;
        const y = (i * 193) % h;
        const shade = 104 + (i % 48);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.fillRect(x, y, 2 + (i % 3), 1);
      }
    })
  );

  return { serosalBump, muscleBump, corticalBump, boneBump };
}

export interface WetTissueMaterialOpts {
  color: number;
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
  const mat = new THREE.MeshPhysicalMaterial({
    color: opts.color,
    roughness: opts.roughness ?? 0.28,
    metalness: opts.metalness ?? 0.02,
    clearcoat: opts.clearcoat ?? 0.85,
    clearcoatRoughness: opts.clearcoatRoughness ?? 0.14,
    ior: opts.ior ?? 1.43,
    sheen: opts.sheen ?? 0.45,
    sheenRoughness: opts.sheenRoughness ?? 0.42,
    sheenColor: new THREE.Color(opts.sheenColor ?? 0xffb3c1),
    bumpMap: opts.bumpMap ?? null,
    bumpScale: opts.bumpScale ?? 0.0028,
    envMapIntensity: 1.38,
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
 * Adds crisp 3-point surgical studio lighting + warm rim light local to the dedicated stage.
 * Automatically removed when stageRoot is cleared.
 */
export function attachDedicatedStudioLights(stageRoot: THREE.Group): void {
  const key = new THREE.SpotLight(0xfff5ec, 3.2, 4.5, Math.PI / 4, 0.45, 1.2);
  key.position.set(0.65, 1.85, 0.95);
  key.target.position.set(0, 1.0, 0);
  key.userData.isStageHelper = true;
  key.target.userData.isStageHelper = true;
  stageRoot.add(key, key.target);

  const rim = new THREE.PointLight(0xff9e80, 1.8, 3.5, 1.4);
  rim.position.set(-0.62, 1.35, -0.72);
  rim.userData.isStageHelper = true;
  stageRoot.add(rim);

  const coolFill = new THREE.PointLight(0x7dd3fc, 1.35, 3.2, 1.5);
  coolFill.position.set(0.55, 0.72, 0.55);
  coolFill.userData.isStageHelper = true;
  stageRoot.add(coolFill);

  const underBounce = new THREE.PointLight(0xfda4af, 0.75, 2.4, 1.6);
  underBounce.position.set(0, 0.48, 0.35);
  underBounce.userData.isStageHelper = true;
  stageRoot.add(underBounce);
}
