import React, { useEffect, useRef } from 'react';

export type SatanRevealPhase = 'blackout' | 'eyes-storm' | 'smoke-reveal' | 'terminal';

interface SatanStormSmokeCanvasProps {
  phase: SatanRevealPhase;
  className?: string;
}

interface SmokePuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  phase: number;
  crimson: boolean;
}

interface BoltSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
}

function buildLightningBolt(startX: number, startY: number, endY: number, spread: number): BoltSegment[] {
  const segs: BoltSegment[] = [];
  let x = startX;
  let y = startY;
  const steps = 14;
  const stepY = (endY - startY) / steps;

  for (let i = 0; i < steps; i++) {
    const nx = x + (Math.random() - 0.5) * spread;
    const ny = y + stepY * (0.78 + Math.random() * 0.44);
    segs.push({ x1: x, y1: y, x2: nx, y2: ny, width: Math.max(1.2, 3.6 - i * 0.16) });

    // Organic side branches
    if (i > 1 && i < steps - 2 && Math.random() < 0.42) {
      let bx = nx;
      let by = ny;
      const dir = Math.random() < 0.5 ? -1 : 1;
      for (let b = 0; b < 4; b++) {
        const bnx = bx + dir * (18 + Math.random() * 44);
        const bny = by + stepY * (0.45 + Math.random() * 0.55);
        segs.push({ x1: bx, y1: by, x2: bnx, y2: bny, width: Math.max(0.7, 1.8 - b * 0.35) });
        bx = bnx;
        by = bny;
      }
    }
    x = nx;
    y = ny;
  }
  return segs;
}

/**
 * Pure HTML5 2D Canvas atmospheric effects layer for the Satan Overdrive reveal:
 * - Stage 2 ('eyes-storm'): branching electric lightning bolts & sky flashes synced to thunderclaps
 * - Stage 3 ('smoke-reveal'): dense swirling crimson smoke billowing outward across the viewport
 * - Stage 4 ('terminal'): gentle continuous crimson smoke wisps drifting behind the Hacker Terminal
 */
export function SatanStormSmokeCanvas({ phase, className = '' }: SatanStormSmokeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef<SatanRevealPhase>(phase);
  phaseRef.current = phase;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = Math.max(canvas.clientWidth || window.innerWidth, 1);
    let height = Math.max(canvas.clientHeight || window.innerHeight, 1);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);

    const resize = () => {
      width = Math.max(canvas.clientWidth || window.innerWidth, 1);
      height = Math.max(canvas.clientHeight || window.innerHeight, 1);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Pre-seed swirling crimson smoke particles
    const puffs: SmokePuff[] = Array.from({ length: 34 }, (_, i) => ({
      x: Math.random() * width,
      y: height * (0.25 + Math.random() * 0.85),
      vx: (Math.random() - 0.5) * 26,
      vy: -(16 + Math.random() * 28),
      radius: 90 + Math.random() * 170,
      alpha: 0.08 + Math.random() * 0.14,
      phase: i * 0.65,
      crimson: i % 3 !== 0,
    }));

    // Cached offscreen puff sprite for super smooth 60fps smoke blending
    const makeSmokeSprite = (r: number, g: number, b: number) => {
      const sz = 128;
      const off = document.createElement('canvas');
      off.width = sz;
      off.height = sz;
      const octx = off.getContext('2d');
      if (octx) {
        const grad = octx.createRadialGradient(sz / 2, sz / 2, 0, sz / 2, sz / 2, sz / 2);
        grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.55)`);
        grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, 0.20)`);
        grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
        octx.fillStyle = grad;
        octx.fillRect(0, 0, sz, sz);
      }
      return off;
    };
    const crimsonSprite = makeSmokeSprite(195, 22, 22);
    const emberSprite = makeSmokeSprite(255, 72, 28);

    // Schedule lightning bolts matching audio thunderclaps across the 5s storm + smoke reveal
    const startMs = performance.now();
    const boltSchedule = [2.20, 3.55, 4.95, 6.25, 7.60];
    const firedBolts = new Set<number>();
    let activeBolt: BoltSegment[] = [];
    let boltLife = 0;
    let skyFlash = 0;

    let rafId = 0;
    let lastMs = startMs;
    let disposed = false;

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastMs) / 1000));
      lastMs = now;
      const elapsedSec = (now - startMs) / 1000;
      const p = phaseRef.current;

      ctx.clearRect(0, 0, width, height);

      if (p === 'blackout') {
        rafId = requestAnimationFrame(tick);
        return;
      }

      // 1) Fire branching lightning bolts synced to audio thunderclaps
      for (let i = 0; i < boltSchedule.length; i++) {
        if (!firedBolts.has(i) && elapsedSec >= boltSchedule[i] && p !== 'terminal') {
          firedBolts.add(i);
          const bx = width * (0.2 + Math.random() * 0.6);
          activeBolt = buildLightningBolt(bx, 0, height * (0.72 + Math.random() * 0.25), 95);
          boltLife = 0.28;
          skyFlash = i === 2 ? 0.62 : 0.44;
        }
      }

      // 2) Render swirling crimson smoke particles
      const smokeMultiplier =
        p === 'eyes-storm' ? 0.32 : p === 'smoke-reveal' ? 1.0 : 0.48;

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < puffs.length; i++) {
        const puff = puffs[i];
        if (!prefersReduced) {
          puff.x += (puff.vx + Math.sin(elapsedSec * 0.65 + puff.phase) * 18) * dt;
          puff.y += puff.vy * dt * (p === 'smoke-reveal' ? 1.55 : 0.72);
          if (puff.y + puff.radius < -20) {
            puff.y = height + puff.radius * 0.7;
            puff.x = Math.random() * width;
          }
          if (puff.x < -puff.radius) puff.x = width + puff.radius * 0.6;
          if (puff.x > width + puff.radius) puff.x = -puff.radius * 0.6;
        }
        const a = puff.alpha * smokeMultiplier;
        ctx.globalAlpha = a;
        const sprite = puff.crimson ? crimsonSprite : emberSprite;
        ctx.drawImage(sprite, puff.x - puff.radius, puff.y - puff.radius, puff.radius * 2, puff.radius * 2);
      }
      ctx.restore();

      // 3) Render ambient sky flash & jagged lightning fork
      if (skyFlash > 0.01 && !prefersReduced) {
        const flashGrad = ctx.createRadialGradient(
          width * 0.5,
          height * 0.22,
          10,
          width * 0.5,
          height * 0.35,
          Math.max(width, height) * 0.75
        );
        flashGrad.addColorStop(0, `rgba(255, 235, 225, ${skyFlash * 0.65})`);
        flashGrad.addColorStop(0.45, `rgba(255, 36, 36, ${skyFlash * 0.35})`);
        flashGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = flashGrad;
        ctx.fillRect(0, 0, width, height);
        skyFlash = Math.max(0, skyFlash - dt * 2.2);
      }

      if (boltLife > 0.01 && activeBolt.length > 0 && !prefersReduced) {
        const alpha = Math.min(1, boltLife / 0.22);
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Outer fiery crimson glow
        ctx.strokeStyle = `rgba(255, 30, 30, ${alpha * 0.75})`;
        ctx.shadowColor = '#ff1e1e';
        ctx.shadowBlur = 18;
        for (const s of activeBolt) {
          ctx.lineWidth = s.width * 2.8;
          ctx.beginPath();
          ctx.moveTo(s.x1, s.y1);
          ctx.lineTo(s.x2, s.y2);
          ctx.stroke();
        }
        // White-hot electric core
        ctx.strokeStyle = `rgba(255, 248, 240, ${alpha})`;
        ctx.shadowBlur = 6;
        for (const s of activeBolt) {
          ctx.lineWidth = s.width * 0.9;
          ctx.beginPath();
          ctx.moveTo(s.x1, s.y1);
          ctx.lineTo(s.x2, s.y2);
          ctx.stroke();
        }
        ctx.restore();
        boltLife = Math.max(0, boltLife - dt);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className={`pointer-events-none absolute inset-0 w-full h-full ${className}`}
      aria-hidden="true"
    />
  );
}
