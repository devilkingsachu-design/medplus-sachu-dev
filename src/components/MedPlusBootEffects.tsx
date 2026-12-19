import React, { useEffect, useState } from 'react';
import type { JarvisCoreState } from './JarvisCoreOrb';

/**
 * 2-stage cinematic boot sequence stages:
 * - 'waking' (0.0s -> 2.2s): Clean borderless slanted eyes open from thin horizontal line (scaleY: 0.04);
 *                            "WAKING UP MEDPLUS..." pulses below; 3D plasma core invisible (opacity: 0)
 * - 'ready'  (2.2s -> ∞   ): "WAKING UP MEDPLUS..." unmounts instantly; 3D plasma core smoothly
 *                            fades in from opacity 0 -> 1 over 1.2s ease-out behind/below the eyes
 */
export type MedPlusBootStage = 'waking' | 'ready';

export const BOOT_STAGE_2_MS = 2200;

/**
 * Manages the exact 2.2s startup timeline on mount.
 * If the user immediately submits a prompt (e.g., via voice wake-word),
 * fast-forwards cleanly to 'ready' so the core blends into the ambient background.
 */
export function useMedPlusBootSequence(skipBoot = false): { stage: MedPlusBootStage } {
  const [stage, setStage] = useState<MedPlusBootStage>(skipBoot ? 'ready' : 'waking');

  useEffect(() => {
    if (skipBoot) {
      setStage('ready');
      return;
    }

    const tReady = window.setTimeout(() => {
      setStage('ready');
    }, BOOT_STAGE_2_MS);

    return () => {
      window.clearTimeout(tReady);
    };
  }, [skipBoot]);

  return { stage };
}

/**
 * Sleek glowing sci-fi telemetry text rendered strictly during Stage 1 (0.0s -> 2.2s).
 * Unmounts the exact millisecond the cybernetic angry eyes reach full open at 2.2s.
 */
const TELEMETRY_COLORS: Record<JarvisCoreState, { color: string; shadow: string }> = {
  idle: {
    color: '#00f0ff',
    shadow: '0 0 10px rgba(0, 240, 255, 0.85), 0 0 22px rgba(139, 92, 246, 0.72)',
  },
  listening: {
    color: '#10b981',
    shadow: '0 0 10px rgba(16, 185, 129, 0.85), 0 0 22px rgba(5, 150, 105, 0.72)',
  },
  thinking: {
    color: '#f59e0b',
    shadow: '0 0 10px rgba(245, 158, 11, 0.85), 0 0 22px rgba(217, 119, 6, 0.72)',
  },
  speaking: {
    color: '#ff4d4d',
    shadow: '0 0 10px rgba(255, 30, 30, 0.85), 0 0 22px rgba(217, 4, 41, 0.72)',
  },
};

export function WakingTelemetryText({ state }: { state: JarvisCoreState }) {
  const theme = TELEMETRY_COLORS[state];
  return (
    <div
      className="pointer-events-none select-none flex items-center justify-center gap-0.5 text-[11px] sm:text-xs font-mono font-semibold uppercase transition-colors duration-300"
      style={{
        color: theme.color,
        textShadow: theme.shadow,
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
