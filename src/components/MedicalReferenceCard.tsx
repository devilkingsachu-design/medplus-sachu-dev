import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  GitBranch,
  Image as ImageIcon,
  Maximize2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { MedicalReferenceImage } from '../utils/medicalAiHelpers';
import { SvgDiagramCard } from './SvgDiagramCard';

interface MedicalReferenceCardProps {
  images?: MedicalReferenceImage[];
  svgMarkup?: string;
  title: string;
}

export function MedicalReferenceCard({
  images = [],
  svgMarkup,
  title,
}: MedicalReferenceCardProps) {
  const [candidateIdx, setCandidateIdx] = useState(0);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const [zoom, setZoom] = useState(1);
  const [viewMode, setViewMode] = useState<'image' | 'schematic'>('image');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxZoom, setLightboxZoom] = useState(1);

  const validImages = images.filter((img) => img.url && !failedUrls[img.url]);
  const safeIdx = validImages.length > 0 ? Math.min(candidateIdx, validImages.length - 1) : 0;
  const activeImage = validImages[safeIdx] ?? null;

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen]);

  // Automatic fallback to organic animated SVG schematic when no Wikimedia image matches
  if (!activeImage || viewMode === 'schematic') {
    if (svgMarkup) {
      return (
        <div>
          {activeImage && (
            <div className="flex justify-end mb-1.5">
              <button
                type="button"
                onClick={() => setViewMode('image')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-teal-300 hover:bg-slate-800 transition-colors"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Show Reference Illustration</span>
              </button>
            </div>
          )}
          <SvgDiagramCard svgMarkup={svgMarkup} title={title} />
        </div>
      );
    }
    return null;
  }

  const adjustZoom = (delta: number) => {
    setZoom((prev) => Math.min(2.5, Math.max(0.75, Number((prev + delta).toFixed(2)))));
  };

  const adjustLightboxZoom = (delta: number) => {
    setLightboxZoom((prev) =>
      Math.min(3, Math.max(0.75, Number((prev + delta).toFixed(2))))
    );
  };

  const handleImageError = () => {
    setFailedUrls((prev) => ({ ...prev, [activeImage.url]: true }));
    setCandidateIdx(0);
    setZoom(1);
  };

  return (
    <>
      <div className="rounded-xl border border-slate-800 bg-slate-950 overflow-hidden mb-4">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-800/80 bg-slate-900/70">
          <div className="flex items-center gap-2 min-w-0">
            <ImageIcon className="w-4 h-4 text-teal-400 shrink-0" />
            <div className="min-w-0">
              <span className="text-xs font-semibold text-slate-100 block truncate">
                Medical Reference Illustration
              </span>
              {activeImage.title && (
                <span className="text-[11px] text-slate-400 block truncate max-w-[260px]">
                  {activeImage.title}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 shrink-0">
            {validImages.length > 1 && (
              <div className="flex items-center gap-0.5 mr-1 pr-1.5 border-r border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setCandidateIdx((prev) =>
                      prev === 0 ? validImages.length - 1 : prev - 1
                    );
                    setZoom(1);
                  }}
                  aria-label="Previous medical image"
                  className="p-1 rounded text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-mono tabular-nums text-slate-400 px-1">
                  {safeIdx + 1}/{validImages.length}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCandidateIdx((prev) => (prev + 1) % validImages.length);
                    setZoom(1);
                  }}
                  aria-label="Next medical image"
                  className="p-1 rounded text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => adjustZoom(-0.25)}
              disabled={zoom <= 0.75}
              aria-label="Zoom out illustration"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono tabular-nums text-slate-300 min-w-[42px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => adjustZoom(0.25)}
              disabled={zoom >= 2.5}
              aria-label="Zoom in illustration"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              aria-label="Reset illustration zoom"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setLightboxZoom(1);
                setLightboxOpen(true);
              }}
              aria-label="Expand illustration"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>

            {svgMarkup && (
              <button
                type="button"
                onClick={() => setViewMode('schematic')}
                className="ml-1 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
              >
                <GitBranch className="w-3.5 h-3.5 text-teal-400" />
                <span>Schematic</span>
              </button>
            )}
          </div>
        </div>

        {/* Light anatomical canvas preserves dark labels/lines in transparent Wikimedia diagrams */}
        <div className="overflow-auto max-h-[420px] p-3 bg-white flex justify-center items-start">
          <div
            className="transition-all duration-150 mx-auto"
            style={{
              width: `${Math.round(zoom * 100)}%`,
              maxWidth: zoom <= 1 ? '640px' : 'none',
            }}
          >
            <img
              src={activeImage.url}
              alt={activeImage.title || title}
              onError={handleImageError}
              loading="lazy"
              onClick={() => {
                setLightboxZoom(1);
                setLightboxOpen(true);
              }}
              className="w-full h-auto max-h-[380px] object-contain mx-auto rounded cursor-zoom-in select-none"
            />
          </div>
        </div>

        {(activeImage.caption || activeImage.attribution) && (
          <div className="px-3.5 py-2.5 border-t border-slate-800/80 bg-slate-900/70 space-y-0.5">
            {activeImage.caption && (
              <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">
                {activeImage.caption}
              </p>
            )}
            {activeImage.attribution && (
              <p className="text-[11px] text-slate-400 truncate">
                {activeImage.attribution}
              </p>
            )}
          </div>
        )}
      </div>

      {lightboxOpen && (
        <div
          className="fixed inset-0 z-[10000] bg-slate-950/95 flex flex-col"
          role="dialog"
          aria-modal="true"
          aria-label={activeImage.title || 'Medical Reference Illustration'}
        >
          <div className="h-14 px-4 sm:px-6 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h4 className="text-sm font-semibold text-white truncate">
                {activeImage.title || 'Medical Reference Illustration'}
              </h4>
              {activeImage.attribution && (
                <p className="text-xs text-slate-400 truncate">{activeImage.attribution}</p>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => adjustLightboxZoom(-0.25)}
                disabled={lightboxZoom <= 0.75}
                aria-label="Zoom out fullscreen illustration"
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-40"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="text-xs font-mono tabular-nums text-slate-200 min-w-[44px] text-center">
                {Math.round(lightboxZoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => adjustLightboxZoom(0.25)}
                disabled={lightboxZoom >= 3}
                aria-label="Zoom in fullscreen illustration"
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-40"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setLightboxZoom(1)}
                aria-label="Reset fullscreen zoom"
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Close illustration lightbox"
                className="ml-1 p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto p-4 sm:p-6 flex items-center justify-center">
            <div
              className="bg-white rounded-xl p-3 shadow-2xl transition-all duration-150"
              style={{
                width: `${Math.round(lightboxZoom * 100)}%`,
                maxWidth: lightboxZoom <= 1 ? '920px' : 'none',
              }}
            >
              <img
                src={activeImage.fullUrl || activeImage.url}
                alt={activeImage.title || title}
                className="w-full h-auto max-h-[78vh] object-contain mx-auto"
              />
            </div>
          </div>

          {activeImage.caption && (
            <div className="px-4 sm:px-6 py-3 border-t border-slate-800 bg-slate-900/90 text-xs text-slate-300 text-center">
              {activeImage.caption}
            </div>
          )}
        </div>
      )}
    </>
  );
}
