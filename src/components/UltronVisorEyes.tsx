import React, { useEffect, useId, useRef, useState } from 'react';
import { getUltronAudioLevel, isUltronAudioPlaying } from '../utils/ultronAudioEngine';
import type { JarvisCoreState } from './JarvisCoreOrb';

interface UltronVisorEyesProps {
  state: JarvisCoreState;
  className?: string;
}

const APERTURE_BLADE_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

/**
 * Ultra-sharp, sculpted sci-fi cybernetic angry robotic eyes (multi-layered SVG + plasma glow).
 * - Steeply angled heavy gunmetal/titanium upper brow shields & sleek tapered lower eyelids.
 * - Multi-ring glowing mechanical irises with counter-rotating targeting reticles, 8 segmented
 *   micro-aperture blades, crimson-red (#ff1e1e) / fiery amber-orange (#ff5e1a) plasma glow,
 *   and a white-hot pinpoint pupil core (#ffffff).
 * - Exact 2.2s wake-up sequence from a razor-thin 1.5px glowing slit (scaleY: 0.03) to full
 *   fierce eye height (scaleY: 1, cubic-bezier(0.22, 1, 0.36, 1)).
 * - Living micro-animations: robotic blinks every 5–7s while idle, subtle micro-scanning iris
 *   shifts, and a narrowed glare + brighter core flare when thinking or speaking.
 */
export function UltronVisorEyes({ state, className = '' }: UltronVisorEyesProps) {
  const uid = useId().replace(/:/g, '');
  const isActive = state === 'speaking' || state === 'thinking';

  const [wakePhase, setWakePhase] = useState<'closed' | 'opening' | 'ready'>('closed');
  const [isBlinking, setIsBlinking] = useState(false);
  const [scanOffset, setScanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const glowWrapRef = useRef<HTMLDivElement | null>(null);
  const leftOuterReticleRef = useRef<SVGGElement | null>(null);
  const leftInnerReticleRef = useRef<SVGGElement | null>(null);
  const rightOuterReticleRef = useRef<SVGGElement | null>(null);
  const rightInnerReticleRef = useRef<SVGGElement | null>(null);
  const leftPupilFlareRef = useRef<SVGGElement | null>(null);
  const rightPupilFlareRef = useRef<SVGGElement | null>(null);

  const stateRef = useRef<JarvisCoreState>(state);
  const wakePhaseRef = useRef(wakePhase);
  stateRef.current = state;
  wakePhaseRef.current = wakePhase;

  // Stage 1: Exact 0.0s -> 2.2s slow robotic eye-opening sequence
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

  // Natural periodic robotic blinks every 5–7 seconds while idle / listening
  useEffect(() => {
    if (wakePhase !== 'ready') return;
    let blinkTimer: number | null = null;
    let reopenTimer: number | null = null;
    let disposed = false;

    const scheduleBlink = () => {
      if (disposed) return;
      const delay = 5000 + Math.random() * 2000;
      blinkTimer = window.setTimeout(() => {
        if (disposed) return;
        if (stateRef.current === 'idle' || stateRef.current === 'listening') {
          setIsBlinking(true);
          reopenTimer = window.setTimeout(() => {
            if (disposed) return;
            setIsBlinking(false);
            scheduleBlink();
          }, 115);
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

  // Subtle micro-scanning iris tracking shifts while idle; locks dead-center when thinking/speaking
  useEffect(() => {
    if (wakePhase !== 'ready') return;
    if (isActive) {
      setScanOffset({ x: 0, y: 0 });
      return;
    }

    let scanTimer: number | null = null;
    let disposed = false;

    const scheduleScan = () => {
      if (disposed) return;
      const delay = 2200 + Math.random() * 2100;
      scanTimer = window.setTimeout(() => {
        if (disposed) return;
        if (stateRef.current === 'idle' || stateRef.current === 'listening') {
          const rx = Number(((Math.random() - 0.5) * 6.4).toFixed(2));
          const ry = Number(((Math.random() - 0.5) * 3.0).toFixed(2));
          setScanOffset({ x: rx, y: ry });
        } else {
          setScanOffset({ x: 0, y: 0 });
        }
        scheduleScan();
      }, delay);
    };

    scheduleScan();
    return () => {
      disposed = true;
      if (scanTimer !== null) window.clearTimeout(scanTimer);
    };
  }, [wakePhase, isActive]);

  // Smooth RAF loop: counter-rotating mechanical iris reticles + audio-reactive pupil flare & bloom
  useEffect(() => {
    let rafId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let outerAngle = 0;
    let innerAngle = 0;
    const t0 = lastTime;

    const tick = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(tick);

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const s = stateRef.current;
      const elapsed = (now - t0) / 1000;
      const speedMul =
        s === 'speaking' ? 3.2 : s === 'thinking' ? 2.6 : s === 'listening' ? 1.55 : 0.65;

      outerAngle = (outerAngle + dt * 20 * speedMul) % 360;
      innerAngle = (innerAngle - dt * 31 * speedMul) % 360;

      const outerTransform = `rotate(${outerAngle.toFixed(1)} 124 58)`;
      const innerTransform = `rotate(${innerAngle.toFixed(1)} 124 58)`;
      leftOuterReticleRef.current?.setAttribute('transform', outerTransform);
      rightOuterReticleRef.current?.setAttribute('transform', outerTransform);
      leftInnerReticleRef.current?.setAttribute('transform', innerTransform);
      rightInnerReticleRef.current?.setAttribute('transform', innerTransform);

      if (wakePhaseRef.current === 'closed') return;

      let pulse = 0;
      if (s === 'speaking') {
        const level = getUltronAudioLevel();
        pulse =
          isUltronAudioPlaying() || level > 0.02
            ? Math.min(1, level * 1.25)
            : 0.42 + 0.34 * Math.abs(Math.sin(elapsed * 9.6));
      } else if (s === 'thinking') {
        pulse = 0.38 + 0.28 * Math.sin(elapsed * 6.4);
      } else if (s === 'listening') {
        pulse = 0.18 + 0.18 * Math.sin(elapsed * 4.5);
      } else {
        pulse = 0.06 * (0.5 + 0.5 * Math.sin(elapsed * 1.7));
      }

      if (glowWrapRef.current && wakePhaseRef.current === 'ready') {
        const b1 = (9 + pulse * 11).toFixed(1);
        const b2 = (22 + pulse * 22).toFixed(1);
        const flareColor = s === 'thinking' ? 'rgba(255,94,26,0.78)' : 'rgba(255,30,30,0.82)';
        glowWrapRef.current.style.filter = `drop-shadow(0 0 ${b1}px #ff1e1e) drop-shadow(0 0 ${b2}px ${flareColor})`;
      }

      const pupilScale = (1 + pulse * (s === 'speaking' || s === 'thinking' ? 0.34 : 0.12)).toFixed(3);
      const pupilOp = (0.9 + pulse * 0.1).toFixed(2);
      const pTransform = `translate(124 58) scale(${pupilScale}) translate(-124 -58)`;
      if (leftPupilFlareRef.current) {
        leftPupilFlareRef.current.setAttribute('transform', pTransform);
        leftPupilFlareRef.current.style.opacity = pupilOp;
      }
      if (rightPupilFlareRef.current) {
        rightPupilFlareRef.current.setAttribute('transform', pTransform);
        rightPupilFlareRef.current.style.opacity = pupilOp;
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
          ? 0.76 // Intense narrowed glare when thinking or speaking
          : 1.0;

  const isWaking = wakePhase === 'closed' || wakePhase === 'opening';
  const eyeTransition = isWaking
    ? 'transform 2.2s cubic-bezier(0.22, 1, 0.36, 1), opacity 2.2s cubic-bezier(0.22, 1, 0.36, 1), filter 2.2s cubic-bezier(0.22, 1, 0.36, 1)'
    : isBlinking
      ? 'transform 95ms cubic-bezier(0.4, 0, 0.2, 1), opacity 95ms ease'
      : 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1), opacity 340ms ease, filter 380ms ease';

  const eyeOpacity = wakePhase === 'closed' ? 0.32 : 1;

  // Aggressive sculpted ocular aperture (left side; right side mirrors cleanly across x=460)
  const aperturePath =
    'M 36 42 L 76 33 L 160 51 L 194 67 L 176 76 L 114 76 L 62 66 L 40 54 Z';
  const upperBrowPath =
    'M 20 28 L 78 21 L 172 42 L 207 63 L 196 70 L 158 50 L 75 31 L 34 39 Z';
  const lowerLidPath =
    'M 35 55 L 62 67 L 115 77 L 178 77 L 197 68 L 200 73 L 180 83 L 111 83 L 55 72 L 29 59 Z';

  // Micro-aperture blade scale contracts tightly when waking or aggressively focusing
  const apertureBladeScale =
    wakePhase === 'closed' ? 0.62 : isActive ? 0.84 : 1.0;

  // Render helper for one complete sculpted cybernetic eye assembly
  const renderEyeAssembly = (side: 'left' | 'right') => {
    const outerReticleRef = side === 'left' ? leftOuterReticleRef : rightOuterReticleRef;
    const innerReticleRef = side === 'left' ? leftInnerReticleRef : rightInnerReticleRef;
    const pupilFlareRef = side === 'left' ? leftPupilFlareRef : rightPupilFlareRef;
    const clipId = `cyb-clip-${uid}`;
    // Mirror horizontal scan offset for right side so both eyes track in the SAME screen direction
    const tx = side === 'left' ? scanOffset.x : -scanOffset.x;
    const ty = scanOffset.y;

    return (
      <g transform={side === 'right' ? 'translate(460, 0) scale(-1, 1)' : undefined}>
        {/* Deep ambient fiery glow pool behind socket */}
        <ellipse cx="122" cy="58" rx="88" ry="30" fill={`url(#cyb-pool-${uid})`} />

        {/* Secondary armored temple flange & vent notch */}
        <path
          d="M 14 37 L 34 40 L 38 55 L 24 51 Z"
          fill={`url(#cyb-armor-${uid})`}
          stroke="rgba(255,94,26,0.34)"
          strokeWidth="0.8"
        />
        <line x1="20" y1="43" x2="31" y2="45" stroke="#ff5e1a" strokeWidth="1" opacity="0.65" />

        {/* Clipped Recessed Optical Cavity */}
        <g clipPath={`url(#${clipId})`}>
          {/* Smoked dark cybernetic sclera interior */}
          <path d={aperturePath} fill={`url(#cyb-sclera-${uid})`} />

          {/* Subtle optical grid scanlines */}
          <rect x="30" y="28" width="172" height="54" fill={`url(#cyb-scan-${uid})`} />

          {/* Curved inner sclera calibration arcs */}
          <path
            d="M 52 46 Q 62 58 58 67 M 181 62 Q 174 68 168 72"
            stroke="#ff5e1a"
            strokeOpacity="0.34"
            strokeWidth="0.85"
            fill="none"
          />

          {/* Living micro-scanning mechanical iris group */}
          <g
            style={{
              transform: `translate(${tx}px, ${ty}px)`,
              transition: isActive
                ? 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)'
                : 'transform 680ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            {/* Rich crimson/amber radial iris plasma glow */}
            <circle cx="124" cy="58" r="28" fill={`url(#cyb-iris-glow-${uid})`} />

            {/* Outer counter-rotating targeting reticle ring */}
            <g ref={outerReticleRef}>
              <circle
                cx="124"
                cy="58"
                r="21.5"
                stroke="#ff5e1a"
                strokeOpacity="0.82"
                strokeWidth="1.1"
                strokeDasharray="7 3.5 2 3.5"
                fill="none"
              />
              {/* 4 cardinal targeting notch ticks */}
              <line x1="124" y1="33.5" x2="124" y2="38.5" stroke="#fff5f5" strokeWidth="1" opacity="0.72" />
              <line x1="124" y1="77.5" x2="124" y2="82.5" stroke="#fff5f5" strokeWidth="1" opacity="0.72" />
              <line x1="99.5" y1="58" x2="104.5" y2="58" stroke="#fff5f5" strokeWidth="1" opacity="0.72" />
              <line x1="143.5" y1="58" x2="148.5" y2="58" stroke="#fff5f5" strokeWidth="1" opacity="0.72" />
            </g>

            {/* Middle counter-rotating precision reticle ring */}
            <g ref={innerReticleRef}>
              <circle
                cx="124"
                cy="58"
                r="16.2"
                stroke="#ff1e1e"
                strokeOpacity="0.92"
                strokeWidth="1.6"
                strokeDasharray="11 4.5 4 4.5"
                fill="none"
              />
              <circle
                cx="124"
                cy="58"
                r="12.8"
                stroke="#ff5e1a"
                strokeOpacity="0.72"
                strokeWidth="0.75"
                strokeDasharray="2.5 2.5"
                fill="none"
              />
            </g>

            {/* 8 segmented mechanical micro-aperture shutter blades */}
            <g
              style={{
                transformOrigin: '124px 58px',
                transform: `scale(${apertureBladeScale})`,
                transition: isWaking
                  ? 'transform 2.2s cubic-bezier(0.22, 1, 0.36, 1)'
                  : 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              {APERTURE_BLADE_ANGLES.map((deg) => (
                <path
                  key={deg}
                  transform={`rotate(${deg} 124 58)`}
                  d="M 124 44 L 132 48.5 L 128.5 53 L 122 48.5 Z"
                  fill="#180707"
                  fillOpacity="0.78"
                  stroke="#ff5e1a"
                  strokeWidth="0.75"
                  strokeOpacity="0.88"
                />
              ))}
            </g>

            {/* Fiery inner plasma collar ring */}
            <circle
              cx="124"
              cy="58"
              r="9.2"
              stroke="#ff5e1a"
              strokeWidth="1.5"
              fill={`url(#cyb-core-${uid})`}
            />

            {/* White-hot pinpoint pupil core & crisp specular flare */}
            <g ref={pupilFlareRef}>
              <circle
                cx="124"
                cy="58"
                r="7.4"
                fill="#ff1e1e"
                opacity="0.58"
                filter={`url(#cyb-blur-tight-${uid})`}
              />
              <circle cx="124" cy="58" r="4.1" fill="#ffffff" />
              {/* Razor horizontal anamorphic iris glint */}
              <line
                x1="106"
                y1="58"
                x2="142"
                y2="58"
                stroke="#ffffff"
                strokeWidth="0.9"
                strokeOpacity="0.72"
              />
              {/* Tiny diagonal optical specular reflection */}
              <circle cx="122.4" cy="56.3" r="1.25" fill="#ffffff" />
            </g>
          </g>

          {/* Subtle upper brow cast shadow inside socket for deep 3D sculpted depth */}
          <path
            d="M 34 38 L 76 31 L 164 50 L 196 67 L 194 71 L 158 55 L 76 38 L 36 45 Z"
            fill="rgba(0,0,0,0.62)"
          />
        </g>

        {/* Razor glowing inner ocular socket bevel rim */}
        <path
          d={aperturePath}
          fill="none"
          stroke="#ff5e1a"
          strokeOpacity="0.86"
          strokeWidth="1.2"
          filter={`url(#cyb-blur-tight-${uid})`}
        />
        <path
          d={aperturePath}
          fill="none"
          stroke="#fff0e8"
          strokeOpacity="0.72"
          strokeWidth="0.85"
        />

        {/* Steeply Angled Heavy Upper Brow Armor Shield */}
        <path
          d={upperBrowPath}
          fill={`url(#cyb-armor-${uid})`}
          stroke="rgba(255,94,26,0.52)"
          strokeWidth="1"
        />
        {/* Sculpted upper gunmetal ridge bevel highlight */}
        <path
          d="M 27 28 L 78 22.5 L 170 43.5 L 203 62"
          stroke="rgba(226,232,240,0.3)"
          strokeWidth="0.9"
          fill="none"
        />
        {/* Fiery under-brow ember reflection edge */}
        <path
          d="M 35 39 L 75 31.5 L 158 50 L 196 69"
          stroke="#ff1e1e"
          strokeWidth="1.5"
          strokeOpacity="0.9"
          fill="none"
        />

        {/* Sleek Tapered Lower Eyelid Armor Plate */}
        <path
          d={lowerLidPath}
          fill={`url(#cyb-armor-${uid})`}
          stroke="rgba(255,94,26,0.38)"
          strokeWidth="0.85"
        />
        <path
          d="M 35 55 L 62 67 L 115 77 L 178 77 L 196 68"
          stroke="#ff5e1a"
          strokeOpacity="0.7"
          strokeWidth="0.95"
          fill="none"
        />
      </g>
    );
  };

  return (
    <div
      className={`pointer-events-none select-none relative flex items-center justify-center ${className}`}
      aria-hidden="true"
    >
      {/* Razor-thin 1.5px glowing slit visible at t=0.0s before cybernetic eyes open */}
      <div
        className="absolute w-[240px] sm:w-[320px] h-[1.5px] rounded-full"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, #dc2626 14%, #ff1e1e 32%, #fff5f5 50%, #ff5e1a 68%, #dc2626 86%, transparent 100%)',
          boxShadow: '0 0 10px #ff1e1e, 0 0 24px #ff5e1a',
          opacity: wakePhase === 'closed' ? 0.92 : 0,
          transform: wakePhase === 'closed' ? 'scaleX(0.94)' : 'scaleX(1.16)',
          transition:
            'opacity 1.1s cubic-bezier(0.22, 1, 0.36, 1), transform 1.4s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />

      <div
        ref={glowWrapRef}
        className="relative w-[290px] sm:w-[384px]"
        style={{
          transformOrigin: 'center 55%',
          transform: `scaleY(${eyeScaleY})`,
          opacity: eyeOpacity,
          transition: eyeTransition,
          filter:
            wakePhase === 'closed'
              ? 'drop-shadow(0 0 4px #ff1e1e)'
              : 'drop-shadow(0 0 10px #ff1e1e) drop-shadow(0 0 24px rgba(255,30,30,0.72))',
        }}
      >
        <svg viewBox="0 0 460 108" className="w-full h-auto block overflow-visible" fill="none">
          <defs>
            {/* Armored dark gunmetal/titanium brow & eyelid gradient */}
            <linearGradient id={`cyb-armor-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#262d3b" />
              <stop offset="48%" stopColor="#0f131b" />
              <stop offset="100%" stopColor="#040507" />
            </linearGradient>

            {/* Recessed smoky ocular socket gradient */}
            <radialGradient id={`cyb-sclera-${uid}`} cx="56%" cy="54%" r="60%">
              <stop offset="0%" stopColor="#3a0a0a" />
              <stop offset="55%" stopColor="#140404" />
              <stop offset="100%" stopColor="#040101" />
            </radialGradient>

            {/* Fiery crimson-amber iris plasma glow */}
            <radialGradient id={`cyb-iris-glow-${uid}`} cx="50%" cy="50%" r="54%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
              <stop offset="22%" stopColor="#ff5e1a" stopOpacity="0.96" />
              <stop offset="56%" stopColor="#ff1e1e" stopOpacity="0.72" />
              <stop offset="85%" stopColor="#b91c1c" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </radialGradient>

            {/* Hot pupil inner chamber gradient */}
            <radialGradient id={`cyb-core-${uid}`} cx="50%" cy="50%" r="52%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
              <stop offset="46%" stopColor="#ff9457" stopOpacity="0.95" />
              <stop offset="82%" stopColor="#ff1e1e" stopOpacity="0.92" />
              <stop offset="100%" stopColor="#7f1d1d" stopOpacity="0.95" />
            </radialGradient>

            {/* Wide soft socket neon glow pool */}
            <radialGradient id={`cyb-pool-${uid}`} cx="50%" cy="50%" r="52%">
              <stop offset="0%" stopColor="#ff1e1e" stopOpacity="0.34" />
              <stop offset="52%" stopColor="#ff5e1a" stopOpacity="0.11" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </radialGradient>

            {/* Precision optical scanline overlay */}
            <pattern id={`cyb-scan-${uid}`} width="4" height="3" patternUnits="userSpaceOnUse">
              <line x1="0" y1="0" x2="4" y2="0" stroke="rgba(0,0,0,0.44)" strokeWidth="0.85" />
            </pattern>

            <filter id={`cyb-blur-tight-${uid}`} x="-35%" y="-35%" width="170%" height="170%">
              <feGaussianBlur stdDeviation="2.4" />
            </filter>

            <clipPath id={`cyb-clip-${uid}`}>
              <path d={aperturePath} />
            </clipPath>
          </defs>

          {renderEyeAssembly('left')}
          {renderEyeAssembly('right')}
        </svg>
      </div>
    </div>
  );
}
