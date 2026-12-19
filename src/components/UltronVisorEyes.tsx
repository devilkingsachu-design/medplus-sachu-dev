import React, { useEffect, useId, useRef, useState } from 'react';
import type { ActiveThemeColorRefValue } from '../utils/jarvisThemePalette';
import { getUltronAudioLevel, isUltronAudioPlaying } from '../utils/ultronAudioEngine';
import type { JarvisCoreState } from './JarvisCoreOrb';

interface UltronVisorEyesProps {
  state: JarvisCoreState;
  cssHex?: string;
  activeThemeColorRef?: React.MutableRefObject<ActiveThemeColorRefValue>;
  className?: string;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(0, 240, 255, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Clean, minimalist, borderless glowing slanted eyes on pure pitch black (#000000).
 * Reads live `activeThemeColorRef.current.cssHex` directly every animation frame (zero stale closure)
 * so the eyes smoothly shift between Electric Cyan, Neon Emerald, Golden-Amber, and Fiery Crimson-Red
 * in exact lockstep with the 3D plasma core.
 *
 * - Stage 1 (0.0s -> 2.2s): opens slowly from a thin horizontal line (scaleY: 0.04, dim)
 *   to full height (scaleY: 1, full glow) over 2.2s cubic-bezier(0.22, 1, 0.36, 1).
 * - Subtle periodic blinks while idle; narrows & intensifies glow when thinking/speaking.
 */
export function UltronVisorEyes({
  state,
  cssHex,
  activeThemeColorRef,
  className = '',
}: UltronVisorEyesProps) {
  const uid = useId().replace(/:/g, '');
  const isActive = state === 'speaking' || state === 'thinking';
  const currentHex =
    cssHex || activeThemeColorRef?.current?.cssHex || (isActive ? '#ff1e1e' : '#00f0ff');

  const [wakePhase, setWakePhase] = useState<'closed' | 'opening' | 'ready'>('closed');
  const [isBlinking, setIsBlinking] = useState(false);

  const glowWrapRef = useRef<HTMLDivElement | null>(null);
  const coreRef = useRef<SVGGElement | null>(null);
  const stateRef = useRef<JarvisCoreState>(state);
  const wakePhaseRef = useRef(wakePhase);
  const cssHexFallbackRef = useRef(currentHex);
  const themePropRef = useRef(activeThemeColorRef);

  stateRef.current = state;
  wakePhaseRef.current = wakePhase;
  cssHexFallbackRef.current = currentHex;
  themePropRef.current = activeThemeColorRef;

  // Stage 1: Exact 0.0s -> 2.2s smooth opening sequence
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

  // Natural subtle blinks every 6–8 seconds while idle / listening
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
          }, 125);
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

  // Live RAF glow pulsing reading activeThemeColorRef.current directly every frame (zero stale closure!)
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
            : 0.35 + 0.32 * Math.abs(Math.sin(elapsed * 9.2));
      } else if (s === 'thinking') {
        pulse = 0.3 + 0.25 * Math.sin(elapsed * 6.0);
      } else if (s === 'listening') {
        pulse = 0.16 + 0.16 * Math.sin(elapsed * 4.5);
      } else {
        pulse = 0.06 * (0.5 + 0.5 * Math.sin(elapsed * 1.6));
      }

      const liveHex =
        themePropRef.current?.current?.cssHex || cssHexFallbackRef.current || '#00f0ff';

      if (glowWrapRef.current && wakePhaseRef.current === 'ready') {
        const b1 = (8 + pulse * 10).toFixed(1);
        const b2 = (22 + pulse * 20).toFixed(1);
        glowWrapRef.current.style.filter = `drop-shadow(0 0 ${b1}px ${liveHex}) drop-shadow(0 0 ${b2}px ${hexToRgba(liveHex, 0.78)})`;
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

  const eyeScaleY =
    wakePhase === 'closed'
      ? 0.04
      : isBlinking
        ? 0.04
        : isActive
          ? 0.8
          : 1.0;

  const isWaking = wakePhase === 'closed' || wakePhase === 'opening';
  const eyeTransition = isWaking
    ? 'transform 2.2s cubic-bezier(0.22, 1, 0.36, 1), opacity 2.2s cubic-bezier(0.22, 1, 0.36, 1), filter 2.2s cubic-bezier(0.22, 1, 0.36, 1)'
    : isBlinking
      ? 'transform 95ms cubic-bezier(0.4, 0, 0.2, 1), opacity 95ms ease'
      : 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1), opacity 340ms ease, filter 380ms ease';

  const eyeOpacity = wakePhase === 'closed' ? 0.34 : 1;

  // Minimalist sharp inward-angled glowing eye slits (zero strokes, zero borders, zero rings)
  const outerEyePath = 'M 24 16 L 154 46 L 140 55 L 44 37 Z';
  const innerCorePath = 'M 40 22 L 142 47 L 132 52 L 54 36 Z';

  return (
    <div
      className={`pointer-events-none select-none relative flex items-center justify-center ${className}`}
      aria-hidden="true"
    >
      <div
        ref={glowWrapRef}
        className="relative w-[240px] sm:w-[300px]"
        style={{
          transformOrigin: 'center 52%',
          transform: `scaleY(${eyeScaleY})`,
          opacity: eyeOpacity,
          transition: eyeTransition,
          filter:
            wakePhase === 'closed'
              ? `drop-shadow(0 0 4px ${currentHex})`
              : `drop-shadow(0 0 10px ${currentHex}) drop-shadow(0 0 24px ${hexToRgba(currentHex, 0.78)})`,
        }}
      >
        <svg viewBox="0 0 360 72" className="w-full h-auto block overflow-visible" fill="none">
          <defs>
            <filter id={`eye-neon-wide-${uid}`} x="-45%" y="-90%" width="190%" height="280%">
              <feGaussianBlur stdDeviation="7.5" />
            </filter>
            <filter id={`eye-neon-soft-${uid}`} x="-30%" y="-60%" width="160%" height="220%">
              <feGaussianBlur stdDeviation="2.6" />
            </filter>
          </defs>

          {/* Soft dynamic outer neon bloom */}
          <g filter={`url(#eye-neon-wide-${uid})`} opacity="0.7">
            <path d={outerEyePath} fill={currentHex} className="transition-[fill] duration-500" />
            <g transform="translate(360, 0) scale(-1, 1)">
              <path d={outerEyePath} fill={currentHex} className="transition-[fill] duration-500" />
            </g>
          </g>

          {/* Clean filled slanted eye bodies matching dynamic theme color */}
          <g filter={`url(#eye-neon-soft-${uid})`} opacity="0.92">
            <path d={outerEyePath} fill={currentHex} className="transition-[fill] duration-500" />
            <g transform="translate(360, 0) scale(-1, 1)">
              <path d={outerEyePath} fill={currentHex} className="transition-[fill] duration-500" />
            </g>
          </g>
          <g>
            <path d={outerEyePath} fill={currentHex} className="transition-[fill] duration-500" />
            <g transform="translate(360, 0) scale(-1, 1)">
              <path d={outerEyePath} fill={currentHex} className="transition-[fill] duration-500" />
            </g>
          </g>

          {/* Crisp white-hot inner core light-slits */}
          <g ref={coreRef}>
            <path d={innerCorePath} fill="#ffffff" />
            <g transform="translate(360, 0) scale(-1, 1)">
              <path d={innerCorePath} fill="#ffffff" />
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
}
