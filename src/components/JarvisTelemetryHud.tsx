import React from 'react';
import type { JarvisCoreState } from './JarvisCoreOrb';

interface JarvisTelemetryHudProps {
  state: JarvisCoreState;
  handActive: boolean;
  coreIdLabel?: string;
  visible: boolean;
  ambient: boolean;
  className?: string;
}

/**
 * Sci-fi cyan HUD frame surrounding the 3D hologram viewport:
 * - Crisp cyan corner brackets (┌ ┐ └ ┘)
 * - Top-Left: CORE // MEDPLUS-VIII, CONSCIOUSNESS // ACTIVE, NODES // 1024-SYNC
 * - Top-Right: QUANTUM // SYNCED, STABILITY // 99.8%, CHIRALITY // NOMINAL
 * - Top-Center glowing status pill (READY | COMPUTING | SPEAKING | HAND-SYNC)
 * - Subtle bottom telemetry line (COMPUTING RESPONSE... when active)
 */
export function JarvisTelemetryHud({
  state,
  handActive,
  coreIdLabel = 'CORE // MEDPLUS-VIII',
  visible,
  ambient,
  className = '',
}: JarvisTelemetryHudProps) {
  const pillLabel = handActive
    ? 'HAND-SYNC'
    : state === 'thinking'
      ? 'COMPUTING'
      : state === 'speaking'
        ? 'SPEAKING'
        : state === 'listening'
          ? 'HAND-SYNC'
          : 'READY';

  const pillColors =
    pillLabel === 'COMPUTING'
      ? {
          border: 'rgba(245, 158, 11, 0.72)',
          text: '#fbbf24',
          glow: '0 0 14px rgba(245, 158, 11, 0.32)',
          dot: '#fbbf24',
        }
      : pillLabel === 'SPEAKING'
        ? {
            border: 'rgba(192, 132, 252, 0.78)',
            text: '#e9d5ff',
            glow: '0 0 16px rgba(168, 85, 247, 0.42)',
            dot: '#c084fc',
          }
        : pillLabel === 'HAND-SYNC'
          ? {
              border: 'rgba(163, 230, 53, 0.75)',
              text: '#bef264',
              glow: '0 0 14px rgba(163, 230, 53, 0.32)',
              dot: '#a3e635',
            }
          : {
              border: 'rgba(0, 240, 255, 0.72)',
              text: '#00f0ff',
              glow: '0 0 14px rgba(0, 240, 255, 0.32)',
              dot: '#00f0ff',
            };

  const bottomLine =
    state === 'thinking'
      ? 'COMPUTING RESPONSE...'
      : state === 'speaking'
        ? 'VOCALIZING TELEMETRY...'
        : handActive
          ? 'HAND-SYNC // KINEMATICS LOCKED'
          : 'DRAG TO ROTATE X / Y / Z · PINCH OR SCROLL TO ZOOM';

  const bracketStyle: React.CSSProperties = {
    borderColor: 'rgba(0, 240, 255, 0.85)',
    boxShadow: '0 0 8px rgba(0, 240, 255, 0.38)',
  };

  return (
    <div
      className={`pointer-events-none select-none absolute inset-2 sm:inset-3 z-[6] transition-opacity duration-700 ease-in-out ${className}`}
      style={{ opacity: !visible ? 0 : ambient ? 0.14 : 1 }}
      aria-hidden="true"
    >
      {/* Crisp Cyan Corner Brackets (┌ ┐ └ ┘) */}
      <span style={bracketStyle} className="absolute top-0 left-0 w-5 h-5 sm:w-6 sm:h-6 border-t-2 border-l-2 rounded-tl-[2px]" />
      <span style={bracketStyle} className="absolute top-0 right-0 w-5 h-5 sm:w-6 sm:h-6 border-t-2 border-r-2 rounded-tr-[2px]" />
      <span style={bracketStyle} className="absolute bottom-0 left-0 w-5 h-5 sm:w-6 sm:h-6 border-b-2 border-l-2 rounded-bl-[2px]" />
      <span style={bracketStyle} className="absolute bottom-0 right-0 w-5 h-5 sm:w-6 sm:h-6 border-b-2 border-r-2 rounded-br-[2px]" />

      {/* Top-Left Telemetry Readout */}
      <div className="hidden sm:flex flex-col gap-0.5 absolute top-3 left-4 font-mono text-[9.5px] leading-tight tracking-[0.14em] uppercase text-[#00f0ff]/85">
        <span>{coreIdLabel}</span>
        <span className="text-[#00f0ff]/65">CONSCIOUSNESS // ACTIVE</span>
        <span className="text-[#a3e635]/80">NODES // 1024-SYNC</span>
      </div>

      {/* Top-Right Telemetry Readout */}
      <div className="hidden sm:flex flex-col items-end gap-0.5 absolute top-3 right-4 font-mono text-[9.5px] leading-tight tracking-[0.14em] uppercase text-[#00f0ff]/85 text-right">
        <span>QUANTUM // SYNCED</span>
        <span className="text-[#00f0ff]/65">STABILITY // 99.8%</span>
        <span className="text-[#c084fc]/85">CHIRALITY // NOMINAL</span>
      </div>

      {/* Top-Center Glowing Status Pill */}
      <div className="absolute top-2.5 sm:top-3 left-1/2 -translate-x-1/2">
        <span
          className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full font-mono text-[10px] font-semibold tracking-[0.2em] uppercase border bg-black/75 transition-all duration-300 whitespace-nowrap"
          style={{
            borderColor: pillColors.border,
            color: pillColors.text,
            boxShadow: pillColors.glow,
          }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{
              backgroundColor: pillColors.dot,
              boxShadow: `0 0 6px ${pillColors.dot}`,
            }}
          />
          <span>{pillLabel}</span>
        </span>
      </div>

      {/* Subtle Bottom Telemetry Line */}
      <div className="absolute bottom-2.5 sm:bottom-3 left-1/2 -translate-x-1/2 max-w-[90%] text-center">
        <span
          className={`font-mono text-[9.5px] sm:text-[10px] tracking-[0.18em] uppercase whitespace-nowrap ${
            state === 'thinking'
              ? 'text-amber-300'
              : state === 'speaking'
                ? 'text-purple-200'
                : handActive
                  ? 'text-[#bef264]'
                  : 'text-[#00f0ff]/70'
          }`}
        >
          {bottomLine}
        </span>
      </div>
    </div>
  );
}
