import React from 'react';
import type { HandTrackingStatus } from '../utils/useHandGestureControl';

interface HandTrackingHudPreviewProps {
  enabled: boolean;
  status: HandTrackingStatus;
  isSplit?: boolean;
  errorMessage: string | null;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  overlayCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  className?: string;
}

/**
 * Tiny translucent corner HUD badge displaying the mirrored front camera feed with
 * live MediaPipe 2-hand skeleton overlay (`HAND TRACKING // LOCKED`).
 * Kept mounted only while Hand Control is enabled.
 */
export function HandTrackingHudPreview({
  enabled,
  status,
  isSplit = false,
  errorMessage,
  videoRef,
  overlayCanvasRef,
  className = '',
}: HandTrackingHudPreviewProps) {
  if (!enabled) return null;

  const isLocked = status === 'locked';
  const isError = status === 'error';
  const label = isSplit
    ? 'DUAL CORE // SPLIT'
    : status === 'locked'
      ? 'HAND TRACKING // LOCKED'
      : status === 'scanning'
        ? 'HAND TRACKING // SCANNING'
        : status === 'error'
          ? 'HAND TRACKING // OFFLINE'
          : 'HAND TRACKING // INIT';

  const borderClass = isSplit
    ? 'border-[#00f0ff]/75 shadow-[0_0_18px_rgba(0,240,255,0.34)]'
    : isLocked
      ? 'border-[#ff1e1e]/70 shadow-[0_0_18px_rgba(255,30,30,0.34)]'
      : isError
        ? 'border-amber-500/60 shadow-[0_0_12px_rgba(245,158,11,0.2)]'
        : 'border-[#1E293B] shadow-[0_0_14px_rgba(0,0,0,0.75)]';

  const dotClass = isSplit
    ? 'bg-[#00f0ff] shadow-[0_0_8px_#00f0ff] animate-pulse'
    : isLocked
      ? 'bg-[#ff1e1e] shadow-[0_0_8px_#ff1e1e] animate-pulse'
      : isError
        ? 'bg-amber-400'
        : 'bg-[#ff6b35]/80 animate-pulse';

  return (
    <div
      className={`pointer-events-none select-none w-[152px] sm:w-[172px] rounded-xl border bg-black/80 backdrop-blur-md overflow-hidden transition-colors duration-300 ${borderClass} ${className}`}
      aria-live="polite"
    >
      {/* Top tiny telemetry header */}
      <div className="flex items-center gap-1.5 px-2 py-1 border-b border-white/10 bg-black/90">
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} />
        <span
          className={`text-[8.5px] font-mono font-semibold tracking-[0.08em] uppercase truncate ${
            isSplit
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
          width={172}
          height={129}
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
              Loading sensor...
            </span>
          </div>
        )}
        {!isError && status === 'scanning' && (
          <div className="absolute inset-x-0 bottom-1 text-center">
            <span className="text-[8px] font-mono tracking-[0.12em] uppercase text-white/65 bg-black/60 px-1.5 py-0.5 rounded">
              {isSplit ? 'Show 2 hands to fuse' : 'Show 1 or 2 hands'}
            </span>
          </div>
        )}
      </div>

      {/* Micro gesture legend */}
      {(isLocked || isSplit) && (
        <div className="px-2 py-1 border-t border-white/10 bg-black/90 flex items-center justify-between text-[7.5px] font-mono tracking-wider uppercase text-slate-300/85">
          <span>{isSplit ? 'Bring 2 hands: Fuse' : 'Pull 2 hands: Split'}</span>
          <span>Pinch: Zoom</span>
        </div>
      )}
    </div>
  );
}
