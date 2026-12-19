import React, { useEffect, useId, useRef, useState } from 'react';
import { getUltronAudioLevel, isUltronAudioPlaying } from '../utils/ultronAudioEngine';
import type { JarvisCoreState } from './JarvisCoreOrb';

interface UltronVisorEyesProps {
  state: JarvisCoreState;
  className?: string;
}

/**
 * Sculpted, armored Ultron / Jarvis optical visor eyes with multi-layered mechanical
 * housing, clipped internal iris reticle segmentation, white-hot curved core filament,
 * and a dramatic 2.2-second "waking up" power-on sequence.
 *
 * - Opens smoothly from a razor-thin 1.5px horizontal light line (scaleY: 0.03) to full
 *   optical height (scaleY: 1.0) over 2.2s cubic-bezier(0.22, 1, 0.36, 1).
 * - Performs natural micro-blinks every 6–8 seconds while idle.
 * - Narrows & intensifies fiercely in Crimson Red (#FF1A1A / #FFD6D6) when thinking or speaking
 *   (pulsing live with speech cadence), shifting back to Electric Blue (#00A8FF / #E0F7FF) online.
 */
export function UltronVisorEyes({ state, className = '' }: UltronVisorEyesProps) {
  const uid = useId().replace(/:/g, '');
  const isRed = state === 'speaking' || state === 'thinking';

  // 'closed' = razor-thin 1.5px slit on initial open; 'opening' = 2.2s cubic-bezier rise; 'ready' = active idle/blink/glare
  const [wakePhase, setWakePhase] = useState<'closed' | 'opening' | 'ready'>('closed');
  const [isBlinking, setIsBlinking] = useState(false);

  const glowWrapRef = useRef<HTMLDivElement | null>(null);
  const filamentRef = useRef<SVGGElement | null>(null);
  const stateRef = useRef<JarvisCoreState>(state);
  const wakePhaseRef = useRef(wakePhase);
  stateRef.current = state;
  wakePhaseRef.current = wakePhase;

  // Exact 0.0s -> 2.2s cinematic wake-up sequence on mount (synchronized with shockwave trigger at 2200ms)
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
        // Keep fierce focus uninterrupted if actively speaking/thinking
        if (stateRef.current === 'idle' || stateRef.current === 'listening') {
          setIsBlinking(true);
          reopenTimer = window.setTimeout(() => {
            if (disposed) return;
            setIsBlinking(false);
            scheduleBlink();
          }, 135);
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

  // Real-time subtle voice-synced glow & filament pulsing once awake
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
            : 0.35 + 0.32 * Math.abs(Math.sin(elapsed * 9.2));
      } else if (s === 'thinking') {
        pulse = 0.28 + 0.26 * Math.sin(elapsed * 6.0);
      } else if (s === 'listening') {
        pulse = 0.18 + 0.18 * Math.sin(elapsed * 4.5);
      } else {
        pulse = 0.06 * (0.5 + 0.5 * Math.sin(elapsed * 1.6));
      }

      const outerHex = s === 'speaking' || s === 'thinking' ? '#FF1A1A' : '#00A8FF';
      if (glowWrapRef.current && wakePhaseRef.current === 'ready') {
        const b1 = (7 + pulse * 10).toFixed(1);
        const b2 = (18 + pulse * 18).toFixed(1);
        glowWrapRef.current.style.filter = `drop-shadow(0 0 ${b1}px ${outerHex}) drop-shadow(0 0 ${b2}px ${outerHex}88)`;
      }
      if (filamentRef.current) {
        filamentRef.current.style.opacity = (0.88 + pulse * 0.12).toFixed(2);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
    };
  }, []);

  const outerHex = isRed ? '#FF1A1A' : '#00A8FF';
  const midHex = isRed ? '#FF4D4D' : '#38C8FF';
  const coreHex = isRed ? '#FFD6D6' : '#E0F7FF';
  const armorRim = isRed ? 'rgba(255, 77, 77, 0.52)' : 'rgba(0, 168, 255, 0.48)';

  // Compute eyelid vertical opening scaleY across wake-up, blink, and fierce thinking/speaking states
  const eyeScaleY =
    wakePhase === 'closed'
      ? 0.03
      : isBlinking
        ? 0.04
        : isRed
          ? 0.78 // Narrow fierce mechanical glare while thinking or speaking
          : 1.0;

  const isWaking = wakePhase === 'closed' || wakePhase === 'opening';
  const eyeTransition = isWaking
    ? 'transform 2.2s cubic-bezier(0.22, 1, 0.36, 1), opacity 2.2s cubic-bezier(0.22, 1, 0.36, 1), filter 2.2s cubic-bezier(0.22, 1, 0.36, 1)'
    : isBlinking
      ? 'transform 105ms cubic-bezier(0.4, 0, 0.2, 1), opacity 105ms ease'
      : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 380ms ease, filter 420ms ease';

  const irisTransform = wakePhase === 'closed' ? 'scale(0.65) rotate(-18deg)' : 'scale(1) rotate(0deg)';
  const eyeOpacity = wakePhase === 'closed' ? 0.38 : 1;

  // Sculpted armored optic contour (smooth curved sci-fi aperture instead of flat triangles)
  const opticPath =
    'M 22 25 C 32 16, 62 21, 98 31 C 122 37, 144 43, 152 47 C 142 52, 118 53, 86 48 C 54 43, 30 34, 22 25 Z';
  const coreFilamentPath =
    'M 34 27 C 58 29, 92 38, 138 46.5 C 110 46, 66 37, 34 27 Z';

  return (
    <div
      className={`pointer-events-none select-none relative flex items-center justify-center ${className}`}
      aria-hidden="true"
    >
      {/* Razor-thin 1.5px horizontal ignition seam visible while eyes start closed */}
      <div
        className="absolute w-[184px] sm:w-[228px] h-[1.5px] rounded-full"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${outerHex} 18%, ${coreHex} 50%, ${outerHex} 82%, transparent 100%)`,
          boxShadow: `0 0 10px ${outerHex}, 0 0 22px ${outerHex}`,
          opacity: wakePhase === 'closed' ? 0.85 : 0,
          transform: wakePhase === 'closed' ? 'scaleX(0.92)' : 'scaleX(1.18)',
          transition: 'opacity 1.1s cubic-bezier(0.22, 1, 0.36, 1), transform 1.4s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />

      <div
        ref={glowWrapRef}
        className="relative w-[224px] sm:w-[276px]"
        style={{
          transformOrigin: 'center 55%',
          transform: `scaleY(${eyeScaleY})`,
          opacity: eyeOpacity,
          transition: eyeTransition,
          filter:
            wakePhase === 'closed'
              ? `drop-shadow(0 0 4px ${outerHex})`
              : `drop-shadow(0 0 10px ${outerHex}) drop-shadow(0 0 22px ${outerHex}80)`,
        }}
      >
        <svg viewBox="0 0 360 76" className="w-full h-auto block overflow-visible" fill="none">
          <defs>
            {/* Armored titanium/carbon brow gradient */}
            <linearGradient id={`armor-metal-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#1c2433" />
              <stop offset="52%" stopColor="#0b0f17" />
              <stop offset="100%" stopColor="#030508" />
            </linearGradient>

            {/* Deep internal plasma radial gradient */}
            <radialGradient id={`optic-plasma-${uid}`} cx="58%" cy="56%" r="58%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="22%" stopColor={coreHex} stopOpacity="0.98" />
              <stop offset="54%" stopColor={midHex} stopOpacity="0.9" />
              <stop offset="82%" stopColor={outerHex} stopOpacity="0.72" />
              <stop offset="100%" stopColor={outerHex} stopOpacity="0.18" />
            </radialGradient>

            {/* Soft outer bloom halo */}
            <radialGradient id={`optic-bloom-${uid}`} cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor={outerHex} stopOpacity="0.34" />
              <stop offset="60%" stopColor={outerHex} stopOpacity="0.08" />
              <stop offset="100%" stopColor={outerHex} stopOpacity="0" />
            </radialGradient>

            {/* Scanline pattern for crisp optical reticle texture */}
            <pattern id={`optic-scan-${uid}`} width="4" height="3" patternUnits="userSpaceOnUse">
              <line x1="0" y1="0" x2="4" y2="0" stroke="rgba(0,0,0,0.42)" strokeWidth="0.9" />
            </pattern>

            <clipPath id={`clip-left-eye-${uid}`}>
              <path d={opticPath} />
            </clipPath>
          </defs>

          {/* Subtle ambient plasma bloom behind each eye */}
          <ellipse cx="92" cy="40" rx="78" ry="22" fill={`url(#optic-bloom-${uid})`} />
          <ellipse cx="268" cy="40" rx="78" ry="22" fill={`url(#optic-bloom-${uid})`} />

          {/* Left Sculpted Armored Optical Visor Eye */}
          <g>
            {/* Outer armored brow cowl plate */}
            <path
              d="M 8 14 L 44 10 C 82 15, 134 29, 166 43 L 158 51 C 122 39, 72 25, 22 20 Z"
              fill={`url(#armor-metal-${uid})`}
              stroke={armorRim}
              strokeWidth="0.85"
              className="transition-[stroke] duration-300"
            />
            {/* Recessed lower armored cheek shutter plate */}
            <path
              d="M 20 31 C 46 42, 86 52, 138 56 L 157 52 L 146 60 C 98 58, 52 48, 16 36 Z"
              fill={`url(#armor-metal-${uid})`}
              stroke="rgba(148,163,184,0.22)"
              strokeWidth="0.65"
            />
            {/* Outer temple armored seam vent */}
            <path
              d="M 6 20 L 22 25 L 19 29 L 4 23 Z"
              fill={outerHex}
              opacity="0.58"
              className="transition-[fill] duration-300"
            />

            {/* Clipped Internal Optical Cavity */}
            <g clipPath={`url(#clip-left-eye-${uid})`}>
              {/* Base deep glowing plasma cavity */}
              <path d={opticPath} fill={`url(#optic-plasma-${uid})`} />

              {/* Subtle precision scanlines */}
              <rect x="18" y="14" width="140" height="44" fill={`url(#optic-scan-${uid})`} />

              {/* Segmented mechanical iris reticle (shutter-focuses during 2.2s wake-up) */}
              <g
                style={{
                  transformOrigin: '100px 41px',
                  transform: irisTransform,
                  transition: 'transform 2.2s cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                <circle
                  cx="100"
                  cy="41"
                  r="14"
                  stroke="#FFFFFF"
                  strokeOpacity="0.62"
                  strokeWidth="0.8"
                  strokeDasharray="6 3 2 3"
                />
                <circle
                  cx="100"
                  cy="41"
                  r="8.5"
                  stroke={coreHex}
                  strokeOpacity="0.85"
                  strokeWidth="0.9"
                  strokeDasharray="3.5 2.5"
                />
                {/* Radial optical aperture segmentation ticks */}
                <line x1="80" y1="37" x2="88" y2="39" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="0.7" />
                <line x1="112" y1="43" x2="120" y2="45" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="0.7" />
                <line x1="97" y1="25" x2="98" y2="31" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="0.7" />
                <line x1="102" y1="51" x2="103" y2="56" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="0.7" />
              </g>

              {/* Micro-etched inner calibration bracket lines */}
              <path
                d="M 52 24 L 56 38 M 68 27 L 70 42 M 130 41 L 127 50"
                stroke="rgba(0,0,0,0.34)"
                strokeWidth="0.9"
              />
            </g>

            {/* Razor-sharp luminous inner socket bevel rim */}
            <path
              d={opticPath}
              stroke={coreHex}
              strokeOpacity="0.68"
              strokeWidth="0.9"
              className="transition-[stroke] duration-300"
            />
          </g>

          {/* Right Sculpted Armored Optical Visor Eye (exact horizontal mirror) */}
          <g transform="translate(360, 0) scale(-1, 1)">
            <path
              d="M 8 14 L 44 10 C 82 15, 134 29, 166 43 L 158 51 C 122 39, 72 25, 22 20 Z"
              fill={`url(#armor-metal-${uid})`}
              stroke={armorRim}
              strokeWidth="0.85"
              className="transition-[stroke] duration-300"
            />
            <path
              d="M 20 31 C 46 42, 86 52, 138 56 L 157 52 L 146 60 C 98 58, 52 48, 16 36 Z"
              fill={`url(#armor-metal-${uid})`}
              stroke="rgba(148,163,184,0.22)"
              strokeWidth="0.65"
            />
            <path
              d="M 6 20 L 22 25 L 19 29 L 4 23 Z"
              fill={outerHex}
              opacity="0.58"
              className="transition-[fill] duration-300"
            />

            <g clipPath={`url(#clip-left-eye-${uid})`}>
              <path d={opticPath} fill={`url(#optic-plasma-${uid})`} />
              <rect x="18" y="14" width="140" height="44" fill={`url(#optic-scan-${uid})`} />
              <g
                style={{
                  transformOrigin: '100px 41px',
                  transform: irisTransform,
                  transition: 'transform 2.2s cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                <circle
                  cx="100"
                  cy="41"
                  r="14"
                  stroke="#FFFFFF"
                  strokeOpacity="0.62"
                  strokeWidth="0.8"
                  strokeDasharray="6 3 2 3"
                />
                <circle
                  cx="100"
                  cy="41"
                  r="8.5"
                  stroke={coreHex}
                  strokeOpacity="0.85"
                  strokeWidth="0.9"
                  strokeDasharray="3.5 2.5"
                />
                <line x1="80" y1="37" x2="88" y2="39" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="0.7" />
                <line x1="112" y1="43" x2="120" y2="45" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="0.7" />
                <line x1="97" y1="25" x2="98" y2="31" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="0.7" />
                <line x1="102" y1="51" x2="103" y2="56" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="0.7" />
              </g>
              <path
                d="M 52 24 L 56 38 M 68 27 L 70 42 M 130 41 L 127 50"
                stroke="rgba(0,0,0,0.34)"
                strokeWidth="0.9"
              />
            </g>

            <path
              d={opticPath}
              stroke={coreHex}
              strokeOpacity="0.68"
              strokeWidth="0.9"
              className="transition-[stroke] duration-300"
            />
          </g>

          {/* Bright white-hot curved core filaments & focal iris flares */}
          <g ref={filamentRef}>
            <path d={coreFilamentPath} fill="#FFFFFF" opacity="0.96" />
            <ellipse cx="100" cy="41" rx="7" ry="1.9" fill="#FFFFFF" transform="rotate(14 100 41)" />
            <g transform="translate(360, 0) scale(-1, 1)">
              <path d={coreFilamentPath} fill="#FFFFFF" opacity="0.96" />
              <ellipse cx="100" cy="41" rx="7" ry="1.9" fill="#FFFFFF" transform="rotate(14 100 41)" />
            </g>
          </g>

          {/* Precision center nose-bridge titanium seam & micro-sensor */}
          <path
            d="M 171 42 L 180 56 L 189 42 L 180 46 Z"
            fill="#0b0f17"
            stroke={armorRim}
            strokeWidth="0.75"
          />
          <rect
            x="179"
            y="45.5"
            width="2"
            height="9"
            rx="0.8"
            fill={outerHex}
            opacity="0.75"
            className="transition-[fill] duration-300"
          />
        </svg>
      </div>
    </div>
  );
}
