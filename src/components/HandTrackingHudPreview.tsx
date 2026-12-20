import React from 'react';
import type { HandTrackingStatus } from '../utils/useHandGestureControl';

interface HandTrackingHudPreviewProps {
  enabled: boolean;
  status: HandTrackingStatus;
  isSplit?: boolean;
  isExploded?: boolean;
  doublePinchActive?: boolean;
  eyeSyncActive?: boolean;
  reformingSeconds?: number;
  errorMessage: string | null;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  overlayCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  className?: string;
}

/**
 * Tiny translucent corner HUD badge displaying the mirrored front camera feed with
 * live MediaPipe 2-hand skeleton overlay, `EYE-SYNC // ACTIVE` badge, and
 * `REFORMING CORE // 0.0s -> 5.0s` open-palm reformation progress bar.
 */
export function HandTrackingHudPreview({
  enabled,
  status,
  isSplit = false,
  isExploded = false,
  doublePinchActive = false,
  eyeSyncActive = false,
  reformingSeconds = 0,
  errorMessage,
  videoRef,
  overlayCanvasRef,
  className = '',
}: HandTrackingHudPreviewProps) {
  if (!enabled) return null;

  const isLocked = status === 'locked';
  const isError = status === 'error';
  const isReforming = isExploded && reformingSeconds > 0.05;
  const reformPct = Math.min(100, Math.max(0, (reformingSeconds / 5.0) * 100));

  const label = doublePinchActive
    ? 'PINCH ZOOM // LOCKED'
    : isReforming
      ? `REFORMING CORE // ${reformingSeconds.toFixed(1)}s -> 5.0s`
      : isExploded
        ? 'PARTICLE FIELD // FREE'
        : isSplit
          ? 'DUAL CORE // SPLIT'
          : status === 'locked'
            ? 'HAND TRACKING // LOCKED'
            : status === 'scanning'
              ? 'HAND TRACKING // SCANNING'
              : status === 'error'
                ? 'HAND TRACKING // OFFLINE'
                : 'HAND TRACKING // INIT';

  const borderClass = doublePinchActive
    ? 'border-[#00f0ff]/85 shadow-[0_0_20px_rgba(0,240,255,0.42)]'
    : isReforming
      ? 'border-emerald-400/80 shadow-[0_0_18px_rgba(16,185,129,0.36)]'
      : isExploded || isSplit
        ? 'border-[#00f0ff]/75 shadow-[0_0_18px_rgba(0,240,255,0.34)]'
        : isLocked
          ? 'border-[#ff1e1e]/70 shadow-[0_0_18px_rgba(255,30,30,0.34)]'
          : isError
            ? 'border-amber-500/60 shadow-[0_0_12px_rgba(245,158,11,0.2)]'
            : 'border-[#1E293B] shadow-[0_0_14px_rgba(0,0,0,0.75)]';

  const dotClass = doublePinchActive
    ? 'bg-[#00f0ff] shadow-[0_0_10px_#00f0ff]'
    : isReforming
      ? 'bg-emerald-400 shadow-[0_0_8px_#10b981]'
      : isExploded || isSplit
        ? 'bg-[#00f0ff] shadow-[0_0_8px_#00f0ff]'
        : isLocked
          ? 'bg-[#ff1e1e] shadow-[0_0_8px_#ff1e1e]'
          : isError
            ? 'bg-amber-400'
            : 'bg-[#ff6b35]/80';

  return (
    <div
      className={`pointer-events-none select-none w-[164px] sm:w-[186px] rounded-xl border bg-black/85 overflow-hidden transition-colors duration-300 ${borderClass} ${className}`}
      aria-live="polite"
    >
      {/* Top tiny telemetry header */}
      <div className="flex items-center gap-1.5 px-2 py-1 border-b border-white/10 bg-black/95">
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} />
        <span
          className={`text-[8px] font-mono font-semibold tracking-[0.07em] uppercase truncate ${
            doublePinchActive
              ? 'text-[#00f0ff]'
              : isReforming
                ? 'text-emerald-300'
                : isExploded || isSplit
                  ? 'text-[#00f0ff]'
                  : isLocked
                    ? 'text-[#ff6b6b]'
                    : isError
                      ? 'text-amber-300'
                      : 'text-slate-300'
          }`}
        >
          {label}
        </span>
      </div>

      {/* Continuous 5.0s Open-Palm Reformation Progress Bar */}
      {isExploded && (
        <div className="h-1 w-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#00f0ff] via-emerald-400 to-white transition-[width] duration-75"
            style={{ width: `${reformPct}%` }}
          />
        </div>
      )}

      {/* Independent FaceLandmarker Eye-Sync Status Strip */}
      {eyeSyncActive && (
        <div className="flex items-center gap-1.5 px-2 py-0.5 border-b border-emerald-400/20 bg-emerald-950/50">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
          <span className="text-[7.5px] font-mono font-semibold tracking-[0.1em] uppercase text-emerald-300 truncate">
            EYE-SYNC // ACTIVE
          </span>
        </div>
      )}

      {/* Mirrored mini camera + 2-hand skeleton canvas */}
      <div className="relative w-full aspect-[4/3] bg-black">
        <video
          ref={videoRef}
          muted
          playsInline
          autoPlay
          className="absolute inset-0 w-full h-full object-cover -scale-x-100 opacity-35"
        />
        <canvas
          ref={overlayCanvasRef}
          width={186}
          height={140}
          className="absolute inset-0 w-full h-full"
        />
        {isError && (
          <div className="absolute inset-0 flex items-center justify-center p-2 text-center bg-black/85">
            <span className="text-[9.5px] font-mono leading-tight text-amber-200/95">
              {errorMessage || 'Camera unavailable'}
            </span>
          </div>
        )}
        {!isError && status === 'initializing' && (
          <div className="absolute inset-0 flex items-center justify-center p-2 text-center bg-black/60">
            <span className="text-[9px] font-mono tracking-wider uppercase text-slate-300">
              Loading sensors...
            </span>
          </div>
        )}
        {!isError && status === 'scanning' && (
          <div className="absolute inset-x-0 bottom-1 text-center">
            <span className="text-[7.5px] font-mono tracking-[0.1em] uppercase text-white/75 bg-black/70 px-1.5 py-0.5 rounded">
              {isExploded ? 'Hold open palm 5s' : 'Show 1 or 2 hands'}
            </span>
          </div>
        )}
      </div>

      {/* Micro gesture legend */}
      {(isLocked || isExploded || isSplit || doublePinchActive) && (
        <div className="px-2 py-1 border-t border-white/10 bg-black/95 flex items-center justify-between gap-1 text-[7px] font-mono tracking-wider uppercase text-slate-300/85">
          <span>{isExploded ? 'Open Palm 5s: Reform' : '1H: Rotate'}</span>
          <span className={doublePinchActive ? 'text-[#00f0ff] font-semibold' : ''}>
            2H Pinch: Zoom
          </span>
        </div>
      )}
    </div>
  );
}
