import React, { useMemo, useState } from 'react';
import { Download, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { parseSanitizedSvg, SanitizedSvgNode } from '../utils/medicalAiHelpers';

interface SvgDiagramCardProps {
  svgMarkup: string;
  title: string;
}

function renderSanitizedNode(node: SanitizedSvgNode, key: string): React.ReactNode {
  const children = [
    ...(node.text ? [node.text] : []),
    ...node.children.map((child, idx) => renderSanitizedNode(child, `${key}-${idx}`)),
  ];

  return React.createElement(node.tag, { ...node.props, key }, ...children);
}

export function SvgDiagramCard({ svgMarkup, title }: SvgDiagramCardProps) {
  const [zoom, setZoom] = useState(1);

  const { tree, serialized } = useMemo(() => parseSanitizedSvg(svgMarkup), [svgMarkup]);

  if (!tree) {
    return null;
  }

  const handleDownload = () => {
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeFile = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40);
    link.href = url;
    link.download = `${safeFile || 'medical-diagram'}.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const adjustZoom = (delta: number) => {
    setZoom((prev) => Math.min(2.5, Math.max(0.75, Number((prev + delta).toFixed(2)))));
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950 overflow-hidden mb-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-800/80 bg-slate-900/70">
        <span className="text-xs font-medium text-slate-300 truncate max-w-[240px]">
          Visual Schematic
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => adjustZoom(-0.25)}
            disabled={zoom <= 0.75}
            aria-label="Zoom out diagram"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono tabular-nums text-slate-300 min-w-[44px] text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => adjustZoom(0.25)}
            disabled={zoom >= 2.5}
            aria-label="Zoom in diagram"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            aria-label="Reset diagram zoom"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="ml-1 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-teal-600/20 text-teal-300 border border-teal-500/30 hover:bg-teal-600/30 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Diagram</span>
          </button>
        </div>
      </div>

      <div className="overflow-auto max-h-[380px] p-3 bg-[#090d16]">
        <div
          className="origin-top-left transition-transform duration-150"
          style={{
            width: `${Math.round(zoom * 100)}%`,
            minWidth: '100%',
          }}
        >
          {renderSanitizedNode(tree, 'svg-root')}
        </div>
      </div>
    </div>
  );
}
