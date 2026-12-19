import React, { useId } from 'react';

export type JarvisCoreState = 'idle' | 'listening' | 'thinking' | 'speaking';

interface JarvisCoreOrbProps {
  state?: JarvisCoreState;
  size?: number;
  className?: string;
}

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
    coreInner: '#e0faff',
    glow: 'rgba(0, 240, 255, 0.42)',
    spark: '#7dd3fc',
    outerDuration: '18s',
    midDuration: '24s',
    innerDuration: '10s',
    rippleDuration: '3.6s',
    breatheDuration: '3.4s',
    orbitDuration: '7.5s',
  },
  listening: {
    primary: '#00f0ff',
    secondary: '#22d3ee',
    coreInner: '#ffffff',
    glow: 'rgba(0, 240, 255, 0.72)',
    spark: '#a5f3fc',
    outerDuration: '6s',
    midDuration: '5s',
    innerDuration: '3s',
    rippleDuration: '1.15s',
    breatheDuration: '0.85s',
    orbitDuration: '3.2s',
  },
  thinking: {
    primary: '#f59e0b',
    secondary: '#8b5cf6',
    coreInner: '#fef3c7',
    glow: 'rgba(245, 158, 11, 0.68)',
    spark: '#fde68a',
    outerDuration: '2.1s',
    midDuration: '1.55s',
    innerDuration: '1.1s',
    rippleDuration: '1.35s',
    breatheDuration: '0.9s',
    orbitDuration: '1.65s',
  },
  speaking: {
    primary: '#00f0ff',
    secondary: '#8b5cf6',
    coreInner: '#f0f9ff',
    glow: 'rgba(139, 92, 246, 0.62)',
    spark: '#c4b5fd',
    outerDuration: '7.5s',
    midDuration: '9s',
    innerDuration: '4.2s',
    rippleDuration: '1.45s',
    breatheDuration: '1.1s',
    orbitDuration: '3.8s',
  },
};

const TICK_ANGLES = Array.from({ length: 24 }, (_, idx) => idx * 15);
const WAVE_DELAYS = ['0ms', '130ms', '260ms', '130ms', '0ms'];

/**
 * Multi-layered holographic Arc-Reactor core with concentric counter-rotating SVG HUD rings,
 * segmented ticks, degree markers, orbiting sparks, radial sonar ripples, and a pulsing plasma core.
 */
export function JarvisCoreOrb({ state = 'idle', size = 56, className = '' }: JarvisCoreOrbProps) {
  const uid = useId().replace(/:/g, '');
  const pal = STATE_PALETTE[state];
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
          background: `radial-gradient(circle, ${pal.glow} 0%, rgba(139,92,246,0.16) 46%, transparent 72%)`,
          filter: isCompact ? 'blur(2px)' : 'blur(6px)',
          animation: `jarvis-breathe ${pal.breatheDuration} ease-in-out infinite`,
        }}
      />

      {/* Expanding Radial Sonar / Audio-Visualizer Wave Ripples */}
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

      {/* Multi-Layer Concentric Counter-Rotating Holographic SVG */}
      <svg
        viewBox="0 0 120 120"
        className="relative w-full h-full overflow-visible"
        fill="none"
      >
        <defs>
          <linearGradient id={`jgrad-outer-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={pal.primary} stopOpacity="0.95" />
            <stop offset="55%" stopColor={pal.secondary} stopOpacity="0.9" />
            <stop offset="100%" stopColor={pal.primary} stopOpacity="0.95" />
          </linearGradient>
          <radialGradient id={`jgrad-core-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={pal.coreInner} stopOpacity="1" />
            <stop offset="42%" stopColor={pal.primary} stopOpacity="0.95" />
            <stop offset="78%" stopColor={pal.secondary} stopOpacity="0.45" />
            <stop offset="100%" stopColor={pal.secondary} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Outer Segmented Arc Ring + Degree Ticks (CW) */}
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
            strokeWidth={isCompact ? 4.5 : 2.6}
            strokeDasharray="36 16 14 12 46 18 22 14"
            strokeLinecap="round"
          />
          {!isCompact && (
            <>
              <circle
                cx="60"
                cy="60"
                r="57"
                stroke={pal.primary}
                strokeWidth="0.9"
                strokeOpacity="0.55"
                strokeDasharray="6 14"
              />
              {TICK_ANGLES.map((angle) => {
                const isMajor = angle % 90 === 0;
                const isMid = angle % 45 === 0;
                const rad = (angle * Math.PI) / 180;
                const r1 = isMajor ? 45.5 : isMid ? 47 : 48.2;
                const r2 = 50.8;
                return (
                  <line
                    key={angle}
                    x1={60 + Math.cos(rad) * r1}
                    y1={60 + Math.sin(rad) * r1}
                    x2={60 + Math.cos(rad) * r2}
                    y2={60 + Math.sin(rad) * r2}
                    stroke={isMajor ? pal.coreInner : pal.primary}
                    strokeWidth={isMajor ? 1.8 : 0.9}
                    strokeOpacity={isMajor ? 0.95 : 0.55}
                    strokeLinecap="round"
                  />
                );
              })}
            </>
          )}
        </g>

        {/* Middle Precision Reticle Ring (CCW) */}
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
            r="39"
            stroke={pal.secondary}
            strokeWidth={isCompact ? 3.5 : 2}
            strokeDasharray="18 10 4 8 24 10"
            strokeOpacity="0.88"
            strokeLinecap="round"
          />
          {!isCompact && (
            <>
              <circle
                cx="60"
                cy="60"
                r="34"
                stroke={pal.primary}
                strokeWidth="0.8"
                strokeOpacity="0.4"
                strokeDasharray="2 6"
              />
              {/* Cardinal HUD Reticle Notches */}
              <polygon points="60,18 57.5,22.5 62.5,22.5" fill={pal.primary} opacity="0.9" />
              <polygon points="60,102 57.5,97.5 62.5,97.5" fill={pal.secondary} opacity="0.9" />
              <polygon points="18,60 22.5,57.5 22.5,62.5" fill={pal.primary} opacity="0.75" />
              <polygon points="102,60 97.5,57.5 97.5,62.5" fill={pal.secondary} opacity="0.75" />
            </>
          )}
        </g>

        {/* Inner Arc-Reactor Coil Ring (Fast CW) */}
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
            r="26"
            stroke={`url(#jgrad-outer-${uid})`}
            strokeWidth={isCompact ? 3.2 : 2.2}
            strokeDasharray="10 7"
            strokeLinecap="round"
          />
        </g>

        {/* Orbiting Particle Sparks */}
        {!isCompact && (
          <>
            <g
              className="jarvis-anim"
              style={{
                transformOrigin: '60px 60px',
                animation: `jarvis-orbit-a ${pal.orbitDuration} linear infinite`,
              }}
            >
              <circle cx="60" cy="10" r="2.2" fill={pal.spark} />
              <circle cx="106" cy="72" r="1.6" fill={pal.primary} opacity="0.85" />
              <circle cx="20" cy="86" r="1.4" fill={pal.secondary} opacity="0.9" />
            </g>
            <g
              className="jarvis-anim"
              style={{
                transformOrigin: '60px 60px',
                animation: `jarvis-orbit-b ${parseFloat(pal.orbitDuration) * 1.35}s linear infinite`,
              }}
            >
              <circle cx="60" cy="92" r="1.8" fill={pal.spark} opacity="0.9" />
              <circle cx="90" cy="40" r="1.3" fill={pal.coreInner} opacity="0.85" />
            </g>
          </>
        )}

        {/* Central Pulsing Plasma Core */}
        <g
          className="jarvis-anim"
          style={{
            transformOrigin: '60px 60px',
            animation: `jarvis-breathe ${pal.breatheDuration} ease-in-out infinite`,
          }}
        >
          <circle cx="60" cy="60" r="22" fill={`url(#jgrad-core-${uid})`} />
          <circle
            cx="60"
            cy="60"
            r="14"
            fill="#071226"
            fillOpacity="0.45"
            stroke={pal.coreInner}
            strokeWidth={isCompact ? 2 : 1.1}
            strokeOpacity="0.85"
          />
          {!showWaveBars && (
            <circle cx="60" cy="60" r={isCompact ? 7 : 6.2} fill={pal.coreInner} opacity="0.96" />
          )}
        </g>
      </svg>

      {/* Rhythmic Waveform Bars Inside Core (Speaking / Listening States) */}
      {showWaveBars && (
        <div className="absolute inset-0 flex items-center justify-center gap-[2.5px] pointer-events-none">
          {WAVE_DELAYS.map((delay, i) => (
            <span
              key={i}
              className="jarvis-anim block rounded-full"
              style={{
                width: size >= 52 ? '2.5px' : '2px',
                height: `${Math.round(size * (i === 2 ? 0.25 : i === 1 || i === 3 ? 0.2 : 0.14))}px`,
                backgroundColor: i % 2 === 0 ? '#ffffff' : pal.primary,
                boxShadow: `0 0 6px ${pal.primary}`,
                animation: `jarvis-wave-bar ${state === 'listening' ? '0.52s' : '0.78s'} ease-in-out infinite`,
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
  tone?: 'cyan' | 'amber';
  className?: string;
}

/**
 * Minimal sci-fi HUD corner brackets (┌ ┐ └ ┘) for holographic header and panel framing.
 */
export function HudCornerBrackets({ tone = 'cyan', className = '' }: HudCornerBracketsProps) {
  const borderClass =
    tone === 'amber'
      ? 'border-amber-400/75 shadow-[0_0_8px_rgba(245,158,11,0.4)]'
      : 'border-cyan-400/65 shadow-[0_0_8px_rgba(0,240,255,0.32)]';

  return (
    <div className={`pointer-events-none absolute inset-0 ${className}`} aria-hidden="true">
      <span className={`absolute top-1 left-1 w-3 h-3 border-t-2 border-l-2 rounded-tl-[2px] transition-colors duration-300 ${borderClass}`} />
      <span className={`absolute top-1 right-1 w-3 h-3 border-t-2 border-r-2 rounded-tr-[2px] transition-colors duration-300 ${borderClass}`} />
      <span className={`absolute bottom-1 left-1 w-3 h-3 border-b-2 border-l-2 rounded-bl-[2px] transition-colors duration-300 ${borderClass}`} />
      <span className={`absolute bottom-1 right-1 w-3 h-3 border-b-2 border-r-2 rounded-br-[2px] transition-colors duration-300 ${borderClass}`} />
    </div>
  );
}

interface HudTelemetryPillProps {
  prefix: string;
  state: JarvisCoreState;
}

const STATE_STATUS_LABEL: Record<JarvisCoreState, string> = {
  idle: 'ONLINE',
  listening: 'LISTENING',
  thinking: 'ANALYZING',
  speaking: 'SPEAKING',
};

/**
 * Sleek monospace telemetry status pill paired with the holographic Jarvis core.
 */
export function HudTelemetryPill({ prefix, state }: HudTelemetryPillProps) {
  const toneClass =
    state === 'thinking'
      ? 'border-amber-400/50 bg-amber-500/15 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.28)]'
      : state === 'listening'
        ? 'border-cyan-300/65 bg-cyan-500/20 text-cyan-100 shadow-[0_0_14px_rgba(0,240,255,0.35)]'
        : state === 'speaking'
          ? 'border-violet-400/55 bg-violet-500/20 text-violet-100 shadow-[0_0_14px_rgba(139,92,246,0.32)]'
          : 'border-cyan-400/40 bg-cyan-500/10 text-cyan-200 shadow-[0_0_10px_rgba(0,240,255,0.18)]';

  const dotClass =
    state === 'thinking'
      ? 'bg-amber-400 shadow-[0_0_8px_#f59e0b]'
      : state === 'listening'
        ? 'bg-cyan-300 shadow-[0_0_8px_#00f0ff]'
        : state === 'speaking'
          ? 'bg-violet-400 shadow-[0_0_8px_#8b5cf6]'
          : 'bg-cyan-400 shadow-[0_0_6px_#00f0ff]';

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase tracking-[0.14em] border transition-all duration-300 whitespace-nowrap ${toneClass}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${dotClass}`} />
      <span>
        {prefix} // {STATE_STATUS_LABEL[state]}
      </span>
    </span>
  );
}

interface JarvisBackdropStageProps {
  state: JarvisCoreState;
  ambient: boolean;
}

/**
 * Full-viewport holographic centerpiece stage with sci-fi HUD grid lines, radial radar arcs,
 * crosshairs, and a 292px Jarvis Arc-Reactor core. Smoothly fades into an unobtrusive 0.12
 * ambient background layer (700ms ease-in-out) as soon as the user sends their first prompt.
 */
export function JarvisBackdropStage({ state, ambient }: JarvisBackdropStageProps) {
  const pal = STATE_PALETTE[state];
  const lineRgb = state === 'thinking' ? '245,158,11' : '0,240,255';
  const accentRgb = state === 'thinking' ? '251,191,36' : '139,92,246';

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden flex items-center justify-center z-0 transition-opacity duration-700 ease-in-out"
      style={{ opacity: ambient ? 0.12 : 1 }}
      aria-hidden="true"
    >
      {/* Full-Screen Sci-Fi Perspective HUD Grid with Radial Mask */}
      <div
        className="absolute inset-0 transition-all duration-700 ease-in-out"
        style={{
          backgroundImage: `
            linear-gradient(to right, rgba(${lineRgb}, 0.08) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(${lineRgb}, 0.08) 1px, transparent 1px)
          `,
          backgroundSize: '44px 44px',
          maskImage: 'radial-gradient(ellipse 75% 70% at 50% 48%, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.35) 60%, transparent 100%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 75% 70% at 50% 48%, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.35) 60%, transparent 100%)',
        }}
      />

      {/* Full-Screen Subtle Crosshair Axis Lines */}
      <div
        className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 transition-colors duration-500"
        style={{
          background: `linear-gradient(90deg, transparent 0%, rgba(${lineRgb}, 0.16) 28%, rgba(${lineRgb}, 0.05) 50%, rgba(${lineRgb}, 0.16) 72%, transparent 100%)`,
        }}
      />
      <div
        className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 transition-colors duration-500"
        style={{
          background: `linear-gradient(180deg, transparent 0%, rgba(${accentRgb}, 0.18) 25%, rgba(${lineRgb}, 0.04) 50%, rgba(${accentRgb}, 0.18) 75%, transparent 100%)`,
        }}
      />

      {/* Large Ambient Radial Energy Wash */}
      <div
        className="absolute w-[520px] h-[520px] sm:w-[680px] sm:h-[680px] rounded-full transition-all duration-700 ease-in-out"
        style={{
          background: `radial-gradient(circle, rgba(${lineRgb}, 0.18) 0%, rgba(${accentRgb}, 0.11) 36%, transparent 70%)`,
          filter: 'blur(26px)',
        }}
      />

      {/* Giant Outer Radar & Degree Halo Rings */}
      <svg
        viewBox="0 0 600 600"
        className="jarvis-anim absolute w-[380px] h-[380px] sm:w-[540px] sm:h-[540px] opacity-65"
        style={{
          animation: `jarvis-spin-ccw ${state === 'thinking' ? '9s' : '42s'} linear infinite`,
        }}
        fill="none"
      >
        <circle
          cx="300"
          cy="300"
          r="268"
          stroke={pal.primary}
          strokeOpacity="0.22"
          strokeWidth="1"
          strokeDasharray="18 12 4 12"
        />
        <circle
          cx="300"
          cy="300"
          r="242"
          stroke={pal.secondary}
          strokeOpacity="0.28"
          strokeWidth="1.2"
          strokeDasharray="64 26 16 26"
        />
        <circle
          cx="300"
          cy="300"
          r="210"
          stroke={pal.primary}
          strokeOpacity="0.18"
          strokeWidth="0.9"
          strokeDasharray="2 10"
        />
      </svg>

      {/* Main 292px Hero Holographic Arc-Reactor Core */}
      <div
        className={`relative flex items-center justify-center transition-transform duration-700 ease-in-out ${
          ambient ? 'scale-[1.08]' : 'scale-[0.82] sm:scale-100 -translate-y-3 sm:-translate-y-2'
        }`}
      >
        <JarvisCoreOrb state={state} size={292} />
      </div>
    </div>
  );
}

