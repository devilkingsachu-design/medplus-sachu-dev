import React, { useEffect, useState } from 'react';
import type { JarvisCoreState } from './JarvisCoreOrb';

/**
 * 2-stage cinematic boot sequence stages:
 * - 'waking' (0.0s -> 2.2s): BMW Angel Eyes power on from thin line to full LED height;
 *                            "WAKING UP MEDPLUS..." pulses below; 3D plasma core invisible (opacity: 0)
 * - 'ready'  (2.2s -> ∞   ): "WAKING UP MEDPLUS..." unmounts instantly; 3D plasma core smoothly
 *                            fades in from opacity 0 -> 1 over 1.2s ease-out behind/around the Angel Eyes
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
 * Unmounts the exact millisecond the BMW Angel Eyes reach full open at 2.2s.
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
