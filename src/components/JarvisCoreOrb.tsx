import React, { useId } from 'react';

export type JarvisCoreState = 'idle' | 'listening' | 'thinking' | 'speaking';

interface JarvisCoreOrbProps {
  state?: JarvisCoreState;
  size?: number;
  className?: string;
  primaryHex?: string;
  secondaryHex?: string;
}

function hexToRgbaSafe(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(0, 240, 255, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Dynamic 4-state palette matching activeThemeColorRef:
// idle: Cyan (#00f0ff) + Violet (#8b5cf6) | listening: Emerald (#10b981) + Cyan (#00f0ff)
// thinking: Gold (#f59e0b) + Amber (#fb923c) | speaking: Crimson (#ff1e1e) + Deep Red (#dc2626)
const STATE_PALETTE: Record<
  JarvisCoreState,
  {
    primary: string;
    secondary: string;
    coreInner: string;
    glow: string;
    spark: string;
    outerDuration: string;
    midDuration: string;
    innerDuration: string;
    rippleDuration: string;
    breatheDuration: string;
    orbitDuration: string;
  }
> = {
  idle: {
    primary: '#00f0ff',
    secondary: '#8b5cf6',
    coreInner: '#FFFFFF',
    glow: 'rgba(0, 240, 255, 0.36)',
    spark: '#00f0ff',
    outerDuration: '16s',
    midDuration: '22s',
    innerDuration: '9s',
    rippleDuration: '3.2s',
    breatheDuration: '3.0s',
    orbitDuration: '7s',
  },
  listening: {
    primary: '#10b981',
    secondary: '#00f0ff',
    coreInner: '#FFFFFF',
    glow: 'rgba(16, 185, 129, 0.48)',
    spark: '#FFFFFF',
    outerDuration: '5.5s',
    midDuration: '4.5s',
    innerDuration: '2.6s',
    rippleDuration: '1.1s',
    breatheDuration: '0.8s',
    orbitDuration: '3.0s',
  },
  thinking: {
    primary: '#f59e0b',
    secondary: '#fb923c',
    coreInner: '#FFFFFF',
    glow: 'rgba(245, 158, 11, 0.50)',
    spark: '#fbbf24',
    outerDuration: '2.0s',
    midDuration: '1.5s',
    innerDuration: '1.0s',
    rippleDuration: '1.25s',
    breatheDuration: '0.75s',
    orbitDuration: '1.6s',
  },
  speaking: {
    primary: '#ff1e1e',
    secondary: '#dc2626',
    coreInner: '#FFFFFF',
    glow: 'rgba(255, 30, 30, 0.58)',
    spark: '#FFFFFF',
    outerDuration: '3.2s',
    midDuration: '2.4s',
    innerDuration: '1.6s',
    rippleDuration: '1.05s',
    breatheDuration: '0.68s',
    orbitDuration: '2.1s',
  },
};

const TICK_ANGLES = Array.from({ length: 24 }, (_, idx) => idx * 15);
const WAVE_DELAYS = ['0ms', '130ms', '260ms', '130ms', '0ms'];

/**
 * Compact holographic orb synced to the live active hologram theme palette.
 */
export function JarvisCoreOrb({
  state = 'idle',
  size = 56,
  className = '',
  primaryHex,
  secondaryHex,
}: JarvisCoreOrbProps) {
  const uid = useId().replace(/:/g, '');
  const basePal = STATE_PALETTE[state];
  const pal = primaryHex
    ? {
        ...basePal,
        primary: primaryHex,
        secondary: secondaryHex || basePal.secondary,
        glow: hexToRgbaSafe(primaryHex, 0.44),
        spark: primaryHex,
      }
    : basePal;
  const isCompact = size < 30;
  const showWaveBars = (state === 'speaking' || state === 'listening') && !isCompact;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: `${size}px`, height: `${size}px` }}
      aria-hidden="true"
    >
      {/* Ambient Plasma Aura */}
      <div
        className="jarvis-anim absolute inset-0 rounded-full pointer-events-none transition-colors duration-500"
        style={{
          background: `radial-gradient(circle, ${pal.glow} 0%, transparent 72%)`,
          filter: isCompact ? 'blur(2px)' : 'blur(6px)',
          animation: `jarvis-breathe ${pal.breatheDuration} ease-in-out infinite`,
        }}
      />

      {/* Expanding Radial Energy Wave Ripples */}
      {!isCompact &&
        [0, 1, 2].map((ringIdx) => (
          <span
            key={ringIdx}
            className="jarvis-anim absolute inset-0 rounded-full pointer-events-none"
            style={{
              border: `1px solid ${ringIdx % 2 === 0 ? pal.primary : pal.secondary}`,
              animation: `jarvis-ripple ${pal.rippleDuration} ease-out infinite`,
              animationDelay: `${(ringIdx * parseFloat(pal.rippleDuration)) / 3}s`,
            }}
          />
        ))}

      {/* Concentric Counter-Rotating Fine Plasma Streak SVG */}
      <svg viewBox="0 0 120 120" className="relative w-full h-full overflow-visible" fill="none">
        <defs>
          <linearGradient id={`jgrad-outer-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={pal.primary} stopOpacity="0.98" />
            <stop offset="55%" stopColor={pal.secondary} stopOpacity="0.92" />
            <stop offset="100%" stopColor={pal.primary} stopOpacity="0.98" />
          </linearGradient>
          <radialGradient id={`jgrad-core-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={pal.coreInner} stopOpacity="1" />
            <stop offset="38%" stopColor={pal.primary} stopOpacity="0.96" />
            <stop offset="76%" stopColor={pal.secondary} stopOpacity="0.4" />
            <stop offset="100%" stopColor={pal.secondary} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Outer Fine Streak Arc (CW) */}
        <g
          className="jarvis-anim"
          style={{
            transformOrigin: '60px 60px',
            animation: `jarvis-spin-cw ${pal.outerDuration} linear infinite`,
          }}
        >
          <circle
            cx="60"
            cy="60"
            r="53"
            stroke={`url(#jgrad-outer-${uid})`}
            strokeWidth={isCompact ? 3.2 : 1.4}
            strokeDasharray="34 14 12 10 42 16 18 12"
            strokeLinecap="round"
          />
          {!isCompact && (
            <>
              <circle
                cx="60"
                cy="60"
                r="57"
                stroke={pal.secondary}
                strokeWidth="0.7"
                strokeOpacity="0.55"
                strokeDasharray="5 13"
              />
              {TICK_ANGLES.map((angle) => {
                const rad = (angle * Math.PI) / 180;
                const r1 = angle % 90 === 0 ? 46 : 48.5;
                const r2 = 50.8;
                return (
                  <line
                    key={angle}
                    x1={60 + Math.cos(rad) * r1}
                    y1={60 + Math.sin(rad) * r1}
                    x2={60 + Math.cos(rad) * r2}
                    y2={60 + Math.sin(rad) * r2}
                    stroke={angle % 90 === 0 ? pal.coreInner : pal.primary}
                    strokeWidth={angle % 90 === 0 ? 1.2 : 0.7}
                    strokeOpacity={angle % 90 === 0 ? 0.95 : 0.55}
                    strokeLinecap="round"
                  />
                );
              })}
            </>
          )}
        </g>

        {/* Middle Streak Ring (CCW) */}
        <g
          className="jarvis-anim"
          style={{
            transformOrigin: '60px 60px',
            animation: `jarvis-spin-ccw ${pal.midDuration} linear infinite`,
          }}
        >
          <circle
            cx="60"
            cy="60"
            r="40"
            stroke={pal.secondary}
            strokeWidth={isCompact ? 2.4 : 1.2}
            strokeDasharray="18 10 4 8 24 10"
            strokeOpacity="0.9"
            strokeLinecap="round"
          />
        </g>

        {/* Inner Filament Ring (Fast CW) */}
        <g
          className="jarvis-anim"
          style={{
            transformOrigin: '60px 60px',
            animation: `jarvis-spin-cw ${pal.innerDuration} linear infinite`,
          }}
        >
          <circle
            cx="60"
            cy="60"
            r="27"
            stroke={`url(#jgrad-outer-${uid})`}
            strokeWidth={isCompact ? 2.2 : 1.15}
            strokeDasharray="9 7"
            strokeLinecap="round"
          />
        </g>

        {/* Orbiting Sparks */}
        {!isCompact && (
          <>
            <g
              className="jarvis-anim"
              style={{
                transformOrigin: '60px 60px',
                animation: `jarvis-orbit-a ${pal.orbitDuration} linear infinite`,
              }}
            >
              <circle cx="60" cy="10" r="1.8" fill={pal.spark} />
              <circle cx="106" cy="72" r="1.3" fill={pal.primary} opacity="0.9" />
              <circle cx="20" cy="86" r="1.2" fill={pal.secondary} opacity="0.9" />
            </g>
            <g
              className="jarvis-anim"
              style={{
                transformOrigin: '60px 60px',
                animation: `jarvis-orbit-b ${parseFloat(pal.orbitDuration) * 1.35}s linear infinite`,
              }}
            >
              <circle cx="60" cy="92" r="1.5" fill={pal.spark} opacity="0.9" />
              <circle cx="90" cy="40" r="1.1" fill={pal.coreInner} opacity="0.9" />
            </g>
          </>
        )}

        {/* White-Hot Pulsing Center Core */}
        <g
          className="jarvis-anim"
          style={{
            transformOrigin: '60px 60px',
            animation: `jarvis-breathe ${pal.breatheDuration} ease-in-out infinite`,
          }}
        >
          <circle cx="60" cy="60" r="24" fill={`url(#jgrad-core-${uid})`} />
          {!showWaveBars && (
            <circle cx="60" cy="60" r={isCompact ? 7.5 : 6.8} fill={pal.coreInner} opacity="1" />
          )}
        </g>
      </svg>

      {/* Audio-Reactive Waveform Bars (Speaking / Listening) */}
      {showWaveBars && (
        <div className="absolute inset-0 flex items-center justify-center gap-[2.5px] pointer-events-none">
          {WAVE_DELAYS.map((delay, i) => (
            <span
              key={i}
              className="jarvis-anim block rounded-full"
              style={{
                width: size >= 52 ? '2.5px' : '2px',
                height: `${Math.round(size * (i === 2 ? 0.25 : i === 1 || i === 3 ? 0.2 : 0.14))}px`,
                backgroundColor: i % 2 === 0 ? '#FFFFFF' : pal.primary,
                boxShadow: `0 0 6px ${pal.secondary}`,
                animation: `jarvis-wave-bar ${state === 'listening' ? '0.5s' : '0.68s'} ease-in-out infinite`,
                animationDelay: delay,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface HudCornerBracketsProps {
  tone?: 'cyan' | 'amber' | 'red';
  colorHex?: string;
  className?: string;
}

/**
 * Minimal sci-fi HUD corner brackets (┌ ┐ └ ┘) synced to live theme color.
 */
export function HudCornerBrackets({ tone = 'cyan', colorHex, className = '' }: HudCornerBracketsProps) {
  const hex =
    colorHex ||
    (tone === 'red' ? '#ff1e1e' : tone === 'amber' ? '#f59e0b' : '#00f0ff');
  const style: React.CSSProperties = {
    borderColor: hexToRgbaSafe(hex, 0.78),
    boxShadow: `0 0 6px ${hexToRgbaSafe(hex, 0.32)}`,
  };

  return (
    <div className={`pointer-events-none absolute inset-0 ${className}`} aria-hidden="true">
      <span style={style} className="absolute top-1 left-1 w-3 h-3 border-t-2 border-l-2 rounded-tl-[2px] transition-[border-color,box-shadow] duration-300" />
      <span style={style} className="absolute top-1 right-1 w-3 h-3 border-t-2 border-r-2 rounded-tr-[2px] transition-[border-color,box-shadow] duration-300" />
      <span style={style} className="absolute bottom-1 left-1 w-3 h-3 border-b-2 border-l-2 rounded-bl-[2px] transition-[border-color,box-shadow] duration-300" />
      <span style={style} className="absolute bottom-1 right-1 w-3 h-3 border-b-2 border-r-2 rounded-br-[2px] transition-[border-color,box-shadow] duration-300" />
    </div>
  );
}

interface HudTelemetryPillProps {
  prefix: string;
  state: JarvisCoreState;
  colorHex?: string;
}

const STATE_STATUS_LABEL: Record<JarvisCoreState, string> = {
  idle: 'ONLINE',
  listening: 'LISTENING',
  thinking: 'ANALYZING',
  speaking: 'SPEAKING',
};

/**
 * Sleek monospace telemetry status pill synced to live hologram theme color.
 */
export function HudTelemetryPill({ prefix, state, colorHex }: HudTelemetryPillProps) {
  const hex = colorHex || STATE_PALETTE[state].primary;

  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase tracking-[0.14em] border bg-black transition-all duration-300 whitespace-nowrap"
      style={{
        borderColor: hexToRgbaSafe(hex, 0.72),
        color: hex,
        boxShadow: `0 0 10px ${hexToRgbaSafe(hex, 0.28)}`,
      }}
    >
      <span
        className="w-1.5 h-1.5 rounded-full animate-pulse transition-colors duration-300"
        style={{
          backgroundColor: hex,
          boxShadow: `0 0 6px ${hex}`,
        }}
      />
      <span>
        {prefix} // {STATE_STATUS_LABEL[state]}
      </span>
    </span>
  );
}
