import React, { useEffect, useState } from 'react';
import type { JarvisCoreState } from './JarvisCoreOrb';

/**
 * Exact 3-stage cinematic boot sequence stages:
 * - 'waking'    (0.0s  -> 2.2s): Eyes open slowly; "WAKING UP MEDPLUS..." pulses beneath eyes; 3D core hidden (opacity: 0, scale: 0)
 * - 'shockwave' (2.2s  -> 2.6s): Text unmounts instantly; bright radial plasma shockwave & particle burst expand (scale 0.1 -> 2.8 over 450ms)
 * - 'ready'     (2.6s  -> ∞   ): 3D X/Y/Z plasma core ignites (scale 0 -> 1, opacity 0 -> 1 with spring overshoot) out of the shockwave
 */
export type MedPlusBootStage = 'waking' | 'shockwave' | 'ready';

export const BOOT_STAGE_2_MS = 2200;
export const BOOT_STAGE_3_MS = 2600;
const SHOCKWAVE_UNMOUNT_MS = 2720;

interface BootState {
  stage: MedPlusBootStage;
  showShockwave: boolean;
}

/**
 * Manages the exact 3-stage boot sequence timeline on mount.
 * If the user immediately submits a message/prompt (e.g., via voice wake-word),
 * fast-forwards cleanly to 'ready' so the core blends smoothly into the ambient background.
 */
export function useMedPlusBootSequence(skipBoot = false): BootState {
  const [stage, setStage] = useState<MedPlusBootStage>(skipBoot ? 'ready' : 'waking');
  const [showShockwave, setShowShockwave] = useState(false);

  useEffect(() => {
    if (skipBoot) {
      setStage('ready');
      setShowShockwave(false);
      return;
    }

    const tStage2 = window.setTimeout(() => {
      setStage('shockwave');
      setShowShockwave(true);
    }, BOOT_STAGE_2_MS);

    const tStage3 = window.setTimeout(() => {
      setStage('ready');
    }, BOOT_STAGE_3_MS);

    const tHideShockwave = window.setTimeout(() => {
      setShowShockwave(false);
    }, SHOCKWAVE_UNMOUNT_MS);

    return () => {
      window.clearTimeout(tStage2);
      window.clearTimeout(tStage3);
      window.clearTimeout(tHideShockwave);
    };
  }, [skipBoot]);

  return { stage, showShockwave };
}

/**
 * Sleek glowing sci-fi telemetry text rendered strictly during Stage 1 (0.0s -> 2.2s).
 * Unmounts the exact millisecond the eyes reach full open at 2.2s.
 */
export function WakingTelemetryText({ state }: { state: JarvisCoreState }) {
  const isRed = state === 'speaking' || state === 'thinking';
  const primaryHex = isRed ? '#FF3B3B' : '#00D4FF';
  const glowColor = isRed ? 'rgba(255, 26, 26, 0.72)' : 'rgba(0, 212, 255, 0.72)';

  return (
    <div
      className="pointer-events-none select-none flex items-center justify-center gap-0.5 text-[11px] sm:text-xs font-mono font-semibold uppercase"
      style={{
        color: primaryHex,
        textShadow: `0 0 10px ${glowColor}, 0 0 22px ${glowColor}`,
      }}
      role="status"
      aria-live="polite"
    >
      <span className="medplus-telemetry-pulse tracking-[0.26em]">
        WAKING UP MEDPLUS
      </span>
      <span className="inline-flex items-center tracking-normal ml-0.5" aria-hidden="true">
        <span className="medplus-telemetry-dot" style={{ animationDelay: '0ms' }}>
          .
        </span>
        <span className="medplus-telemetry-dot" style={{ animationDelay: '220ms' }}>
          .
        </span>
        <span className="medplus-telemetry-dot" style={{ animationDelay: '440ms' }}>
          .
        </span>
      </span>
    </div>
  );
}

interface BurstSpark {
  angleDeg: number;
  distancePx: number;
  lengthPx: number;
  thicknessPx: number;
  isWhite: boolean;
  delayMs: number;
}

const BURST_SPARKS: BurstSpark[] = Array.from({ length: 28 }, (_, i) => {
  const baseAngle = (360 / 28) * i;
  const jitter = ((i * 37) % 11) - 5;
  return {
    angleDeg: baseAngle + jitter,
    distancePx: 145 + ((i * 53) % 125),
    lengthPx: 18 + ((i * 29) % 28),
    thicknessPx: i % 4 === 0 ? 2.5 : i % 2 === 0 ? 1.8 : 1.2,
    isWhite: i % 3 === 0,
    delayMs: (i % 5) * 14,
  };
});

interface PlasmaShockwaveBurstProps {
  active: boolean;
  state: JarvisCoreState;
  className?: string;
}

/**
 * Bright radial plasma shockwave flash & expanding particle burst erupting from the center
 * (scale 0.1 -> 2.8 over 450ms) at the exact 2.2s ignition mark.
 */
export function PlasmaShockwaveBurst({
  active,
  state,
  className = '',
}: PlasmaShockwaveBurstProps) {
  if (!active) return null;

  const isRed = state === 'speaking' || state === 'thinking';
  const outerHex = isRed ? '#FF1A1A' : '#0088FF';
  const midHex = isRed ? '#FF4D4D' : '#00D4FF';

  return (
    <div
      className={`pointer-events-none select-none absolute inset-0 overflow-hidden z-[6] ${className}`}
      aria-hidden="true"
    >
      {/* Anchor positioned dead-on with the 3D plasma core center */}
      <div className="absolute left-1/2 top-[53%] w-0 h-0">
        {/* Core white-hot radial plasma flash */}
        <div
          className="medplus-shockwave-flash absolute left-0 top-0 w-44 h-44 sm:w-52 sm:h-52 rounded-full"
          style={{
            background: `radial-gradient(circle, rgba(255,255,255,0.98) 0%, ${midHex}E8 24%, ${outerHex}7A 54%, rgba(0,0,0,0) 76%)`,
            boxShadow: `0 0 60px ${midHex}, 0 0 110px ${outerHex}`,
          }}
        />

        {/* Primary razor-sharp expanding shockwave ring */}
        <div
          className="medplus-shockwave-ring absolute left-0 top-0 w-44 h-44 sm:w-52 sm:h-52 rounded-full"
          style={{
            border: `2.5px solid ${midHex}`,
            boxShadow: `0 0 26px ${midHex}, inset 0 0 22px ${outerHex}`,
          }}
        />

        {/* Secondary trailing thin energy ring for depth */}
        <div
          className="medplus-shockwave-ring-late absolute left-0 top-0 w-40 h-40 sm:w-48 sm:h-48 rounded-full"
          style={{
            border: `1.5px solid rgba(255,255,255,0.88)`,
            boxShadow: `0 0 20px ${outerHex}`,
          }}
        />

        {/* Crisp horizontal anamorphic lens flare flash */}
        <div
          className="medplus-lens-streak absolute left-0 top-0 w-[340px] sm:w-[460px] h-[2px] rounded-full"
          style={{
            background: `linear-gradient(90deg, transparent 0%, ${outerHex} 22%, #FFFFFF 50%, ${outerHex} 78%, transparent 100%)`,
            boxShadow: `0 0 18px ${midHex}, 0 0 36px ${outerHex}`,
          }}
        />

        {/* 28 radial plasma particle sparks shooting outward */}
        {BURST_SPARKS.map((spark, idx) => (
          <div
            key={idx}
            className="medplus-burst-spark absolute left-0 top-0 rounded-full"
            style={
              {
                width: `${spark.lengthPx}px`,
                height: `${spark.thicknessPx}px`,
                background: spark.isWhite
                  ? `linear-gradient(90deg, transparent 0%, #FFFFFF 65%, #FFFFFF 100%)`
                  : `linear-gradient(90deg, transparent 0%, ${outerHex} 35%, ${midHex} 100%)`,
                boxShadow: `0 0 8px ${spark.isWhite ? '#FFFFFF' : midHex}`,
                animationDelay: `${spark.delayMs}ms`,
                '--spark-angle': `${spark.angleDeg}deg`,
                '--spark-dist': `${spark.distancePx}px`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}
