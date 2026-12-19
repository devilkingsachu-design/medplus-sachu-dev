import React, { useEffect, useId, useRef, useState } from 'react';
import { getUltronAudioLevel, isUltronAudioPlaying } from '../utils/ultronAudioEngine';
import type { JarvisCoreState } from './JarvisCoreOrb';

interface UltronVisorEyesProps {
  state: JarvisCoreState;
  className?: string;
}

/**
 * Futuristic, angular "Ultron-style" glowing mechanical visor eyes positioned cleanly
 * above the 3D plasma core.
 *
 * - Wake-up animation: opens from thin horizontal slits (scaleY: 0.05) to full angry visor (1.0)
 *   over 0.6s with an energetic mechanical boot flicker.
 * - Living micro-animations: fast mechanical blink every 5–8 seconds + live audio-reactive
 *   intensity pulsing synced to speech cadence during SPEAKING state.
 * - Strict Blue / Red states:
 *   * Idle / Online / Listening -> Electric Blue (#00A8FF outer glow, #E0F7FF white-blue core)
 *   * Thinking / Speaking       -> Ultron Crimson Red (#FF1A1A outer glow, #FFD6D6 white-red core)
 */
export function UltronVisorEyes({ state, className = '' }: UltronVisorEyesProps) {
  const uid = useId().replace(/:/g, '');
  const isRed = state === 'speaking' || state === 'thinking';
  const [awake, setAwake] = useState(false);
  const [isBlinking, setIsBlinking] = useState(false);

  const glowLayerRef = useRef<HTMLDivElement | null>(null);
  const coreGroupRef = useRef<SVGGElement | null>(null);
  const stateRef = useRef<JarvisCoreState>(state);
  const awakeRef = useRef<boolean>(false);
  stateRef.current = state;
  awakeRef.current = awake;

  // Complete wake-up slit-opening animation after 0.65s so blink transforms take over cleanly
  useEffect(() => {
    const t = window.setTimeout(() => setAwake(true), 660);
    return () => window.clearTimeout(t);
  }, []);

  // Occasional fast mechanical blink every 5–8 seconds once awake
  useEffect(() => {
    if (!awake) return;
    let blinkTimer: number | null = null;
    let reopenTimer: number | null = null;
    let disposed = false;

    const scheduleNextBlink = () => {
      if (disposed) return;
      const delayMs = 5000 + Math.random() * 3000;
      blinkTimer = window.setTimeout(() => {
        if (disposed) return;
        setIsBlinking(true);
        reopenTimer = window.setTimeout(() => {
          if (disposed) return;
          setIsBlinking(false);
          scheduleNextBlink();
        }, 140);
      }, delayMs);
    };

    scheduleNextBlink();
    return () => {
      disposed = true;
      if (blinkTimer !== null) window.clearTimeout(blinkTimer);
      if (reopenTimer !== null) window.clearTimeout(reopenTimer);
    };
  }, [awake]);

  // Subtle voice-synced intensity pulsing while speaking (smooth DOM style updates, zero React re-renders)
  useEffect(() => {
    let rafId = 0;
    let disposed = false;
    const startMs = performance.now();

    const tick = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(tick);

      const s = stateRef.current;
      const elapsed = (now - startMs) / 1000;
      let pulse = 0;

      if (s === 'speaking') {
        const level = getUltronAudioLevel();
        pulse = isUltronAudioPlaying() || level > 0.02
          ? Math.min(1, level * 1.15)
          : 0.35 + 0.35 * Math.abs(Math.sin(elapsed * 9.5));
      } else if (s === 'thinking') {
        pulse = 0.28 + 0.28 * Math.sin(elapsed * 6.4);
      } else if (s === 'listening') {
        pulse = 0.2 + 0.2 * Math.sin(elapsed * 4.8);
      } else {
        pulse = 0.08 * (0.5 + 0.5 * Math.sin(elapsed * 1.7));
      }

      if (glowLayerRef.current) {
        const outerHex = s === 'speaking' || s === 'thinking' ? '#FF1A1A' : '#00A8FF';
        const blurA = (8 + pulse * 10).toFixed(1);
        const blurB = (18 + pulse * 16).toFixed(1);
        const alphaA = (0.65 + pulse * 0.35).toFixed(2);
        glowLayerRef.current.style.filter = `drop-shadow(0 0 ${blurA}px ${outerHex}) drop-shadow(0 0 ${blurB}px ${outerHex})`;
        if (awakeRef.current) {
          glowLayerRef.current.style.opacity = alphaA;
        }
      }

      if (coreGroupRef.current) {
        coreGroupRef.current.style.opacity = (0.86 + pulse * 0.14).toFixed(2);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
    };
  }, []);

  const outerColor = isRed ? '#FF1A1A' : '#00A8FF';
  const innerCoreColor = isRed ? '#FFD6D6' : '#E0F7FF';
  const browStroke = isRed ? 'rgba(255, 26, 26, 0.55)' : 'rgba(0, 168, 255, 0.55)';

  return (
    <div
      className={`pointer-events-none select-none flex flex-col items-center justify-center ${className}`}
      aria-hidden="true"
    >
      <div
        ref={glowLayerRef}
        className={`relative w-[216px] sm:w-[258px] transition-[filter,opacity] duration-300 ${
          !awake ? 'ultron-eye-wakeup' : ''
        }`}
        style={{
          transformOrigin: 'center center',
          transform: awake
            ? isBlinking
              ? 'scaleY(0.06) scaleX(1.02)'
              : 'scaleY(1) scaleX(1)'
            : undefined,
          transition: awake
            ? 'transform 110ms cubic-bezier(0.4, 0, 0.2, 1), filter 350ms ease'
            : undefined,
          filter: `drop-shadow(0 0 10px ${outerColor}) drop-shadow(0 0 22px ${outerColor})`,
        }}
      >
        <svg viewBox="0 0 360 72" className="w-full h-auto block overflow-visible" fill="none">
          <defs>
            <linearGradient id={`ultron-eye-grad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={outerColor} stopOpacity="0.95" />
              <stop offset="48%" stopColor={innerCoreColor} stopOpacity="1" />
              <stop offset="100%" stopColor={outerColor} stopOpacity="1" />
            </linearGradient>
            <radialGradient id={`ultron-eye-halo-${uid}`} cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor={outerColor} stopOpacity="0.34" />
              <stop offset="65%" stopColor={outerColor} stopOpacity="0.08" />
              <stop offset="100%" stopColor={outerColor} stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Subtle horizontal visor bloom strip behind both eyes on pure pitch black */}
          <ellipse cx="94" cy="36" rx="74" ry="22" fill={`url(#ultron-eye-halo-${uid})`} />
          <ellipse cx="266" cy="36" rx="74" ry="22" fill={`url(#ultron-eye-halo-${uid})`} />

          {/* Left Eye (Sharp, angular downward-slanted Ultron mechanical brow & slit) */}
          <g>
            {/* Outer visor armor bevel line */}
            <path
              d="M 18 11 L 156 40 L 146 54 L 50 38 Z"
              stroke={browStroke}
              strokeWidth="1.2"
              fill="rgba(0,0,0,0.45)"
              className="transition-[stroke] duration-300"
            />
            {/* Temple mechanical energy vent notch */}
            <path
              d="M 8 7 L 36 16 L 33 20 L 6 10 Z"
              fill={outerColor}
              opacity="0.72"
              className="transition-[fill] duration-300"
            />
            {/* Primary glowing angular eye polygon */}
            <path
              d="M 28 17 L 150 42 L 140 51 L 54 36 Z"
              fill={`url(#ultron-eye-grad-${uid})`}
              className="transition-[fill] duration-300"
            />
            {/* Inner fierce white-blue / white-red glowing slit */}
            <path
              d="M 52 26 L 138 43.5 L 132 48 L 62 34 Z"
              fill={innerCoreColor}
              className="transition-[fill] duration-300"
            />
            {/* Precision lower metallic jaw/cheek underline */}
            <path
              d="M 60 44 L 143 57"
              stroke={outerColor}
              strokeWidth="1.1"
              strokeOpacity="0.48"
              strokeLinecap="round"
              className="transition-[stroke] duration-300"
            />
          </g>

          {/* Right Eye (Exact horizontal mirror of Left Eye) */}
          <g transform="translate(360, 0) scale(-1, 1)">
            <path
              d="M 18 11 L 156 40 L 146 54 L 50 38 Z"
              stroke={browStroke}
              strokeWidth="1.2"
              fill="rgba(0,0,0,0.45)"
              className="transition-[stroke] duration-300"
            />
            <path
              d="M 8 7 L 36 16 L 33 20 L 6 10 Z"
              fill={outerColor}
              opacity="0.72"
              className="transition-[fill] duration-300"
            />
            <path
              d="M 28 17 L 150 42 L 140 51 L 54 36 Z"
              fill={`url(#ultron-eye-grad-${uid})`}
              className="transition-[fill] duration-300"
            />
            <path
              d="M 52 26 L 138 43.5 L 132 48 L 62 34 Z"
              fill={innerCoreColor}
              className="transition-[fill] duration-300"
            />
            <path
              d="M 60 44 L 143 57"
              stroke={outerColor}
              strokeWidth="1.1"
              strokeOpacity="0.48"
              strokeLinecap="round"
              className="transition-[stroke] duration-300"
            />
          </g>

          {/* Extra crisp central optical iris bars pulsing with speech */}
          <g ref={coreGroupRef}>
            <path
              d="M 96 36 L 122 41 L 119 43.8 L 93 38.6 Z"
              fill="#FFFFFF"
            />
            <path
              d="M 264 36 L 238 41 L 241 43.8 L 267 38.6 Z"
              fill="#FFFFFF"
            />
          </g>

          {/* Subtle center nose-bridge sensor slit */}
          <rect
            x="178.5"
            y="43"
            width="3"
            height="12"
            rx="1"
            fill={outerColor}
            opacity="0.45"
            className="transition-[fill] duration-300"
          />
        </svg>
      </div>
    </div>
  );
}
