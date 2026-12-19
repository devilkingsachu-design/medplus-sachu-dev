import React, { useEffect, useId, useRef, useState } from 'react';
import { getUltronAudioLevel, isUltronAudioPlaying } from '../utils/ultronAudioEngine';
import type { JarvisCoreState } from './JarvisCoreOrb';

interface UltronVisorEyesProps {
  state: JarvisCoreState;
  className?: string;
}

/**
 * Isolated fiery crimson-red BMW M3/M4 (G80/G82) twin angular LED daytime running lights (DRLs).
 * Pure floating semi-hexagonal U-shaped light pipes on pitch black (#000000) — no grille,
 * housing shell, projector discs, or car body.
 *
 * - Hot inner filament: #fff5f5 / #ff6b35
 * - Rich crimson outer neon bloom: #ff1e1e / #dc2626 (SVG feGaussianBlur + drop-shadow)
 * - Powers on from a thin horizontal line (scaleY: 0.03, dim) to full LED height (scaleY: 1)
 *   over exactly 2.2s cubic-bezier(0.22, 1, 0.36, 1).
 * - Natural micro-blinks every 6–8 seconds while idle; intensifies & pulses live with speech.
 */
export function UltronVisorEyes({ state, className = '' }: UltronVisorEyesProps) {
  const uid = useId().replace(/:/g, '');
  const isActive = state === 'speaking' || state === 'thinking';

  const [wakePhase, setWakePhase] = useState<'closed' | 'opening' | 'ready'>('closed');
  const [isBlinking, setIsBlinking] = useState(false);

  const glowWrapRef = useRef<HTMLDivElement | null>(null);
  const filamentRef = useRef<SVGGElement | null>(null);
  const stateRef = useRef<JarvisCoreState>(state);
  const wakePhaseRef = useRef(wakePhase);
  stateRef.current = state;
  wakePhaseRef.current = wakePhase;

  // Exact 0.0s -> 2.2s ignition sequence on mount
  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let readyTimer: number | null = null;

    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setWakePhase('opening');
        readyTimer = window.setTimeout(() => {
          setWakePhase('ready');
        }, 2200);
      });
    });

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      if (readyTimer !== null) window.clearTimeout(readyTimer);
    };
  }, []);

  // Subtle natural micro-blinks every 6–8 seconds while idle & awake
  useEffect(() => {
    if (wakePhase !== 'ready') return;
    let blinkTimer: number | null = null;
    let reopenTimer: number | null = null;
    let disposed = false;

    const scheduleBlink = () => {
      if (disposed) return;
      const delay = 6000 + Math.random() * 2000;
      blinkTimer = window.setTimeout(() => {
        if (disposed) return;
        if (stateRef.current === 'idle' || stateRef.current === 'listening') {
          setIsBlinking(true);
          reopenTimer = window.setTimeout(() => {
            if (disposed) return;
            setIsBlinking(false);
            scheduleBlink();
          }, 130);
        } else {
          scheduleBlink();
        }
      }, delay);
    };

    scheduleBlink();
    return () => {
      disposed = true;
      if (blinkTimer !== null) window.clearTimeout(blinkTimer);
      if (reopenTimer !== null) window.clearTimeout(reopenTimer);
    };
  }, [wakePhase]);

  // Live audio-reactive crimson neon bloom & hot filament pulsing once awake
  useEffect(() => {
    let rafId = 0;
    let disposed = false;
    const t0 = performance.now();

    const tick = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(tick);

      if (wakePhaseRef.current === 'closed') return;

      const s = stateRef.current;
      const elapsed = (now - t0) / 1000;
      let pulse = 0;

      if (s === 'speaking') {
        const level = getUltronAudioLevel();
        pulse =
          isUltronAudioPlaying() || level > 0.02
            ? Math.min(1, level * 1.18)
            : 0.34 + 0.32 * Math.abs(Math.sin(elapsed * 9.0));
      } else if (s === 'thinking') {
        pulse = 0.28 + 0.26 * Math.sin(elapsed * 5.8);
      } else if (s === 'listening') {
        pulse = 0.16 + 0.16 * Math.sin(elapsed * 4.4);
      } else {
        pulse = 0.06 * (0.5 + 0.5 * Math.sin(elapsed * 1.6));
      }

      if (glowWrapRef.current && wakePhaseRef.current === 'ready') {
        const b1 = (8 + pulse * 10).toFixed(1);
        const b2 = (22 + pulse * 20).toFixed(1);
        glowWrapRef.current.style.filter = `drop-shadow(0 0 ${b1}px #ff1e1e) drop-shadow(0 0 ${b2}px rgba(220,38,38,0.76))`;
      }
      if (filamentRef.current) {
        filamentRef.current.style.opacity = (0.9 + pulse * 0.1).toFixed(2);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
    };
  }, []);

  const eyeScaleY =
    wakePhase === 'closed'
      ? 0.03
      : isBlinking
        ? 0.04
        : isActive
          ? 0.88
          : 1.0;

  const isWaking = wakePhase === 'closed' || wakePhase === 'opening';
  const eyeTransition = isWaking
    ? 'transform 2.2s cubic-bezier(0.22, 1, 0.36, 1), opacity 2.2s cubic-bezier(0.22, 1, 0.36, 1), filter 2.2s cubic-bezier(0.22, 1, 0.36, 1)'
    : isBlinking
      ? 'transform 100ms cubic-bezier(0.4, 0, 0.2, 1), opacity 100ms ease'
      : 'transform 400ms cubic-bezier(0.22, 1, 0.36, 1), opacity 360ms ease, filter 400ms ease';

  const eyeOpacity = wakePhase === 'closed' ? 0.3 : 1;

  // Iconic BMW M3/M4 (G80/G82) twin angular U-shaped / semi-hexagonal LED DRL light pipes (left eye; right eye mirrors cleanly)
  const outerDrlTube = 'M 20 15 L 27 42 L 38 50 L 82 53 L 92 46 L 97 26';
  const innerDrlTube = 'M 111 23 L 114 47 L 125 55 L 170 58 L 180 50 L 183 31';

  const renderDrlPair = (
    stroke: string,
    strokeWidth: number,
    opacity: number,
    join: 'round' | 'miter' = 'round'
  ) => (
    <g
      fill="none"
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin={join}
      strokeMiterlimit={join === 'miter' ? 4 : undefined}
      opacity={opacity}
    >
      <path d={outerDrlTube} />
      <path d={innerDrlTube} />
    </g>
  );

  return (
    <div
      className={`pointer-events-none select-none relative flex items-center justify-center ${className}`}
      aria-hidden="true"
    >
      {/* Razor-thin horizontal crimson-white ignition line while eyes start closed at t=0.0s */}
      <div
        className="absolute w-[236px] sm:w-[310px] h-[1.5px] rounded-full"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, #dc2626 14%, #ff1e1e 34%, #fff5f5 50%, #ff1e1e 66%, #dc2626 86%, transparent 100%)',
          boxShadow: '0 0 10px #ff1e1e, 0 0 24px #dc2626',
          opacity: wakePhase === 'closed' ? 0.9 : 0,
          transform: wakePhase === 'closed' ? 'scaleX(0.95)' : 'scaleX(1.16)',
          transition:
            'opacity 1.1s cubic-bezier(0.22, 1, 0.36, 1), transform 1.4s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />

      <div
        ref={glowWrapRef}
        className="relative w-[276px] sm:w-[356px]"
        style={{
          transformOrigin: 'center 52%',
          transform: `scaleY(${eyeScaleY})`,
          opacity: eyeOpacity,
          transition: eyeTransition,
          filter:
            wakePhase === 'closed'
              ? 'drop-shadow(0 0 4px #dc2626)'
              : 'drop-shadow(0 0 10px #ff1e1e) drop-shadow(0 0 24px rgba(220,38,38,0.72))',
        }}
      >
        <svg viewBox="0 0 460 74" className="w-full h-auto block overflow-visible" fill="none">
          <defs>
            {/* Wide soft crimson ambient neon bloom */}
            <filter id={`drl-bloom-wide-${uid}`} x="-40%" y="-80%" width="180%" height="260%">
              <feGaussianBlur stdDeviation="8" />
            </filter>

            {/* Tight fiery crimson-red LED outer halo */}
            <filter id={`drl-bloom-tight-${uid}`} x="-30%" y="-60%" width="160%" height="220%">
              <feGaussianBlur stdDeviation="3.1" />
            </filter>

            {/* Subtle soft background crimson glow pool behind each floating eye */}
            <radialGradient id={`drl-pool-${uid}`} cx="50%" cy="54%" r="54%">
              <stop offset="0%" stopColor="#ff1e1e" stopOpacity="0.28" />
              <stop offset="55%" stopColor="#dc2626" stopOpacity="0.09" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Soft fiery atmospheric glow pools behind left and right floating DRL eyes */}
          <ellipse cx="102" cy="40" rx="92" ry="26" fill={`url(#drl-pool-${uid})`} />
          <ellipse cx="358" cy="40" rx="92" ry="26" fill={`url(#drl-pool-${uid})`} />

          {/* LEFT BMW M3/M4 TWIN ANGULAR DRL EYE */}
          <g>
            <g filter={`url(#drl-bloom-wide-${uid})`}>
              {renderDrlPair('#dc2626', 15, 0.52)}
            </g>
            <g filter={`url(#drl-bloom-tight-${uid})`}>
              {renderDrlPair('#ff1e1e', 9.2, 0.9)}
            </g>
            {renderDrlPair('#ff1e1e', 6.8, 0.94, 'miter')}
            {renderDrlPair('#ff6b35', 4.6, 0.96, 'miter')}
          </g>

          {/* RIGHT BMW M3/M4 TWIN ANGULAR DRL EYE (exact horizontal mirror) */}
          <g transform="translate(460, 0) scale(-1, 1)">
            <g filter={`url(#drl-bloom-wide-${uid})`}>
              {renderDrlPair('#dc2626', 15, 0.52)}
            </g>
            <g filter={`url(#drl-bloom-tight-${uid})`}>
              {renderDrlPair('#ff1e1e', 9.2, 0.9)}
            </g>
            {renderDrlPair('#ff1e1e', 6.8, 0.94, 'miter')}
            {renderDrlPair('#ff6b35', 4.6, 0.96, 'miter')}
          </g>

          {/* Razor-sharp white-orange hot inner filament core */}
          <g ref={filamentRef}>
            {renderDrlPair('#fff5f5', 2.25, 1, 'miter')}
            <g transform="translate(460, 0) scale(-1, 1)">
              {renderDrlPair('#fff5f5', 2.25, 1, 'miter')}
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
}
