import React, { useEffect, useId, useRef, useState } from 'react';
import { getUltronAudioLevel, isUltronAudioPlaying } from '../utils/ultronAudioEngine';
import type { JarvisCoreState } from './JarvisCoreOrb';

interface UltronVisorEyesProps {
  state: JarvisCoreState;
  className?: string;
}

/**
 * Aggressive Twin BMW Angel Eyes (dual sculpted hexagonal/U-shaped LED corona halo rings
 * per headlight, angled slightly inward) with a crisp white-cyan or crimson-white laser core
 * and soft outer neon bloom.
 *
 * - Powers on over exactly 2.2s (cubic-bezier(0.22, 1, 0.36, 1)) from a razor-thin horizontal
 *   ignition line (scaleY: 0.03, dim) to full LED halo height (scaleY: 1, full brightness).
 * - Subtle micro-blinks every 6–8 seconds while idle.
 * - Intensifies & narrows slightly in Crimson-White when thinking/speaking, syncing subtly
 *   with live speech audio amplitude.
 */
export function UltronVisorEyes({ state, className = '' }: UltronVisorEyesProps) {
  const uid = useId().replace(/:/g, '');
  const isRed = state === 'speaking' || state === 'thinking';

  // 'closed' = razor-thin horizontal line on launch; 'opening' = 2.2s cubic-bezier rise; 'ready' = full LED glow
  const [wakePhase, setWakePhase] = useState<'closed' | 'opening' | 'ready'>('closed');
  const [isBlinking, setIsBlinking] = useState(false);

  const glowWrapRef = useRef<HTMLDivElement | null>(null);
  const coreRef = useRef<SVGGElement | null>(null);
  const stateRef = useRef<JarvisCoreState>(state);
  const wakePhaseRef = useRef(wakePhase);
  stateRef.current = state;
  wakePhaseRef.current = wakePhase;

  // Exact 0.0s -> 2.2s BMW Angel Eyes power-on sequence on mount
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

  // Live audio-reactive LED halo bloom pulsing once awake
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
            ? Math.min(1, level * 1.15)
            : 0.34 + 0.3 * Math.abs(Math.sin(elapsed * 9.0));
      } else if (s === 'thinking') {
        pulse = 0.28 + 0.25 * Math.sin(elapsed * 5.8);
      } else if (s === 'listening') {
        pulse = 0.16 + 0.16 * Math.sin(elapsed * 4.4);
      } else {
        pulse = 0.06 * (0.5 + 0.5 * Math.sin(elapsed * 1.6));
      }

      const outerHex = s === 'speaking' || s === 'thinking' ? '#FF1A1A' : '#00A8FF';
      if (glowWrapRef.current && wakePhaseRef.current === 'ready') {
        const b1 = (6 + pulse * 9).toFixed(1);
        const b2 = (16 + pulse * 18).toFixed(1);
        glowWrapRef.current.style.filter = `drop-shadow(0 0 ${b1}px ${outerHex}) drop-shadow(0 0 ${b2}px ${outerHex}8C)`;
      }
      if (coreRef.current) {
        coreRef.current.style.opacity = (0.9 + pulse * 0.1).toFixed(2);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
    };
  }, []);

  const outerHex = isRed ? '#FF1A1A' : '#0088FF';
  const midHex = isRed ? '#FF3B3B' : '#00D4FF';
  const coreHex = isRed ? '#FFE5E5' : '#E8FBFF';
  const housingStroke = isRed ? 'rgba(255, 77, 77, 0.26)' : 'rgba(0, 180, 255, 0.26)';

  const eyeScaleY =
    wakePhase === 'closed'
      ? 0.03
      : isBlinking
        ? 0.04
        : isRed
          ? 0.86
          : 1.0;

  const isWaking = wakePhase === 'closed' || wakePhase === 'opening';
  const eyeTransition = isWaking
    ? 'transform 2.2s cubic-bezier(0.22, 1, 0.36, 1), opacity 2.2s cubic-bezier(0.22, 1, 0.36, 1), filter 2.2s cubic-bezier(0.22, 1, 0.36, 1)'
    : isBlinking
      ? 'transform 100ms cubic-bezier(0.4, 0, 0.2, 1), opacity 100ms ease'
      : 'transform 400ms cubic-bezier(0.22, 1, 0.36, 1), opacity 360ms ease, filter 400ms ease';

  const eyeOpacity = wakePhase === 'closed' ? 0.32 : 1;

  // Sculpted BMW Angel Eyes: dual hexagonal U-shaped LED corona halo rings angled aggressively inward (left side; right side mirrors cleanly)
  // Outer headlight housing silhouette
  const housingPath =
    'M 10 24 L 34 15 L 154 25 L 176 46 L 152 60 L 24 54 L 10 38 Z';

  // Outer-wing LED corona halo (sculpted flattened hexagon / U-ring)
  const outerHaloPath =
    'M 34 23 L 28 36 L 36 47 L 64 50 L 79 44 L 83 31';

  // Inner-kidney LED corona halo (sharper, larger, aggressively slanted toward center nose)
  const innerHaloPath =
    'M 95 28 L 91 41 L 100 52 L 132 54 L 148 48 L 149 34';

  // Crisp upper LED eyebrow accent blade
  const browBladePath = 'M 22 21 L 152 31';

  // Subtle lower LED corner slash ticks (iconic M-series headlight cue)
  const outerTickPath = 'M 33 49 L 61 52';
  const innerTickPath = 'M 98 54 L 131 56.5';

  // Render helper for a single headlight unit (outer bloom + neon halo + crisp laser core)
  const renderHaloUnit = (layer: 'bloom' | 'mid' | 'core') => {
    const stroke =
      layer === 'bloom' ? outerHex : layer === 'mid' ? midHex : '#FFFFFF';
    const outerW = layer === 'bloom' ? 9.5 : layer === 'mid' ? 5.2 : 2.3;
    const innerW = layer === 'bloom' ? 10.5 : layer === 'mid' ? 5.8 : 2.6;
    const browW = layer === 'bloom' ? 4.2 : layer === 'mid' ? 2.1 : 0.95;
    const op = layer === 'bloom' ? 0.34 : layer === 'mid' ? 0.9 : 0.98;

    return (
      <g
        fill="none"
        stroke={stroke}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={op}
        className="transition-[stroke] duration-300"
      >
        {/* Outer hexagonal/U-shaped corona ring */}
        <path d={outerHaloPath} strokeWidth={outerW} />
        {/* Inner hexagonal/U-shaped corona ring */}
        <path d={innerHaloPath} strokeWidth={innerW} />
        {/* Sculpted laser eyebrow */}
        <path d={browBladePath} strokeWidth={browW} opacity={layer === 'core' ? 0.9 : 0.72} />
        {/* Lower crisp horizontal LED ticks */}
        {layer !== 'bloom' && (
          <>
            <path d={outerTickPath} strokeWidth={layer === 'core' ? 0.9 : 1.8} opacity={0.55} />
            <path d={innerTickPath} strokeWidth={layer === 'core' ? 0.9 : 1.8} opacity={0.62} />
          </>
        )}
      </g>
    );
  };

  return (
    <div
      className={`pointer-events-none select-none relative flex items-center justify-center ${className}`}
      aria-hidden="true"
    >
      {/* Thin horizontal ignition laser line visible at t=0.0s before the Angel Eyes power open */}
      <div
        className="absolute w-[220px] sm:w-[290px] h-[1.5px] rounded-full"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${outerHex} 16%, ${coreHex} 50%, ${outerHex} 84%, transparent 100%)`,
          boxShadow: `0 0 10px ${outerHex}, 0 0 22px ${midHex}`,
          opacity: wakePhase === 'closed' ? 0.88 : 0,
          transform: wakePhase === 'closed' ? 'scaleX(0.94)' : 'scaleX(1.16)',
          transition: 'opacity 1.1s cubic-bezier(0.22, 1, 0.36, 1), transform 1.4s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />

      <div
        ref={glowWrapRef}
        className="relative w-[268px] sm:w-[344px]"
        style={{
          transformOrigin: 'center 52%',
          transform: `scaleY(${eyeScaleY})`,
          opacity: eyeOpacity,
          transition: eyeTransition,
          filter:
            wakePhase === 'closed'
              ? `drop-shadow(0 0 3px ${outerHex})`
              : `drop-shadow(0 0 9px ${outerHex}) drop-shadow(0 0 22px ${outerHex}88)`,
        }}
      >
        <svg viewBox="0 0 420 74" className="w-full h-auto block overflow-visible" fill="none">
          <defs>
            {/* Dark smoked projector housing interior */}
            <linearGradient id={`bmw-housing-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#121824" stopOpacity="0.95" />
              <stop offset="55%" stopColor="#05070c" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#010203" stopOpacity="0.9" />
            </linearGradient>

            {/* Projector glass radial core glow inside each twin halo */}
            <radialGradient id={`bmw-proj-${uid}`} cx="50%" cy="52%" r="52%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
              <stop offset="28%" stopColor={midHex} stopOpacity="0.45" />
              <stop offset="68%" stopColor={outerHex} stopOpacity="0.14" />
              <stop offset="100%" stopColor={outerHex} stopOpacity="0" />
            </radialGradient>

            {/* Soft wide headlight ambient aura */}
            <radialGradient id={`bmw-aura-${uid}`} cx="50%" cy="52%" r="55%">
              <stop offset="0%" stopColor={outerHex} stopOpacity="0.34" />
              <stop offset="58%" stopColor={outerHex} stopOpacity="0.09" />
              <stop offset="100%" stopColor={outerHex} stopOpacity="0" />
            </radialGradient>

            <filter id={`bmw-soft-blur-${uid}`} x="-35%" y="-60%" width="170%" height="220%">
              <feGaussianBlur stdDeviation="3.4" />
            </filter>
          </defs>

          {/* Soft ambient neon glow pools behind each twin headlight assembly */}
          <ellipse cx="96" cy="40" rx="88" ry="26" fill={`url(#bmw-aura-${uid})`} />
          <ellipse cx="324" cy="40" rx="88" ry="26" fill={`url(#bmw-aura-${uid})`} />

          {/* LEFT TWIN BMW ANGEL EYES ASSEMBLY */}
          <g>
            {/* Smoked angular housing shell */}
            <path
              d={housingPath}
              fill={`url(#bmw-housing-${uid})`}
              stroke={housingStroke}
              strokeWidth="0.9"
              className="transition-[stroke] duration-300"
            />
            {/* Inner twin projector lens discs */}
            <circle cx="56" cy="37" r="14" fill={`url(#bmw-proj-${uid})`} />
            <circle cx="121" cy="41" r="16" fill={`url(#bmw-proj-${uid})`} />
            {/* Tiny crisp internal laser projector pinpoint dots */}
            <ellipse cx="56" cy="36.5" rx="4.2" ry="2.6" fill={coreHex} opacity="0.9" />
            <ellipse cx="121" cy="40.5" rx="5.2" ry="3" fill="#FFFFFF" opacity="0.95" />
            {/* Soft neon outer LED bloom layer */}
            <g filter={`url(#bmw-soft-blur-${uid})`}>{renderHaloUnit('bloom')}</g>
            {/* Vivid colored corona halo rings */}
            {renderHaloUnit('mid')}
          </g>

          {/* RIGHT TWIN BMW ANGEL EYES ASSEMBLY (exact horizontal mirror) */}
          <g transform="translate(420, 0) scale(-1, 1)">
            <path
              d={housingPath}
              fill={`url(#bmw-housing-${uid})`}
              stroke={housingStroke}
              strokeWidth="0.9"
              className="transition-[stroke] duration-300"
            />
            <circle cx="56" cy="37" r="14" fill={`url(#bmw-proj-${uid})`} />
            <circle cx="121" cy="41" r="16" fill={`url(#bmw-proj-${uid})`} />
            <ellipse cx="56" cy="36.5" rx="4.2" ry="2.6" fill={coreHex} opacity="0.9" />
            <ellipse cx="121" cy="40.5" rx="5.2" ry="3" fill="#FFFFFF" opacity="0.95" />
            <g filter={`url(#bmw-soft-blur-${uid})`}>{renderHaloUnit('bloom')}</g>
            {renderHaloUnit('mid')}
          </g>

          {/* Razor-sharp white-hot LED laser core filament layer (pulses gently with voice cadence) */}
          <g ref={coreRef}>
            {renderHaloUnit('core')}
            <g transform="translate(420, 0) scale(-1, 1)">{renderHaloUnit('core')}</g>
          </g>

          {/* Subtle center nose-divider blade accents echoing aggressive front fascia symmetry */}
          <path
            d="M 192 43 L 200 56 M 228 43 L 220 56"
            stroke={housingStroke}
            strokeWidth="1"
            strokeLinecap="round"
          />
          <rect
            x="209"
            y="45"
            width="2"
            height="10"
            rx="1"
            fill={midHex}
            opacity="0.65"
            className="transition-[fill] duration-300"
          />
        </svg>
      </div>
    </div>
  );
}
