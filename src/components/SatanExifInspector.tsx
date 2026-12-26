import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Globe2, Image as ImageIcon, Loader2, Upload } from 'lucide-react';
import { buildGoogleEarth3dUrl } from '../utils/satanRadarTypes';
import { type ExifPhotoReport, formatBytes, parseImageExif } from '../utils/satanExtraIntel';

interface SatanExifInspectorProps {
  onLog: (text: string, tone?: 'accent' | 'warn' | 'info') => void;
  onOpenEarth: (target: {
    title: string;
    subtitle: string;
    lat: number;
    lon: number;
    altM: number;
  }) => void;
}

const TITLE_HEX = '#ff1e1e';
const DATA_HEX = '#00ff41';
const TITLE_SHADOW = '0 1px 8px #000000, 0 0 12px rgba(255, 30, 30, 0.48)';
const DATA_SHADOW = '0 1px 8px #000000, 0 0 10px rgba(0, 255, 65, 0.40)';
const SUBTLE_DIVIDER = 'rgba(255, 30, 30, 0.28)';

export function SatanExifInspector({ onLog, onOpenEarth }: SatanExifInspectorProps) {
  const [report, setReport] = useState<ExifPhotoReport | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const inspectFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      onLog('EXIF REJECTED: SELECT A VALID IMAGE FILE.', 'warn');
      return;
    }
    setLoading(true);
    try {
      const nextUrl = URL.createObjectURL(file);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      const parsed = await parseImageExif(file);
      setReport(parsed);
      if (parsed.gps) {
        onLog(
          `EXIF GPS LOCKED: ${parsed.gps.lat.toFixed(5)}, ${parsed.gps.lon.toFixed(5)} (${file.name}).`,
          'accent'
        );
      } else {
        onLog(`EXIF PARSED: ${file.name} (${parsed.hasExifHeader ? 'NO GPS' : 'NO APP1 EXIF'}).`, 'info');
      }
    } catch {
      onLog('EXIF PARSE FAILED FOR SELECTED FILE.', 'warn');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      <div
        className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b"
        style={{ borderColor: SUBTLE_DIVIDER }}
      >
        <span
          className="text-xs font-bold uppercase tracking-[0.14em]"
          style={{ color: TITLE_HEX, textShadow: TITLE_SHADOW }}
        >
          🔍 Photo EXIF &amp; Hidden GPS Inspector (Local Client Parser)
        </span>
        <span className="text-[10px] uppercase opacity-80" style={{ color: DATA_HEX, textShadow: DATA_SHADOW }}>
          0xFFE1 APP1 · ZERO UPLOAD
        </span>
      </div>

      {/* Drop Zone */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void inspectFile(f);
        }}
        className="py-5 px-3 border border-dashed text-center cursor-pointer transition-colors hover:bg-black/25"
        style={{
          borderColor: dragging ? DATA_HEX : SUBTLE_DIVIDER,
          backgroundColor: dragging ? 'rgba(0, 255, 65, 0.08)' : 'transparent',
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void inspectFile(f);
            e.target.value = '';
          }}
        />
        <div className="flex flex-col items-center gap-1.5">
          {loading ? (
            <Loader2 className="w-5 h-5 animate-spin" style={{ color: TITLE_HEX }} />
          ) : (
            <Upload className="w-5 h-5" style={{ color: TITLE_HEX }} />
          )}
          <span
            className="text-xs font-bold uppercase tracking-[0.12em]"
            style={{ color: TITLE_HEX, textShadow: TITLE_SHADOW }}
          >
            {loading ? 'Decoding Binary Header...' : 'Drop or Select Photo to Scan Hidden EXIF / GPS'}
          </span>
          <span className="text-[10px] opacity-80" style={{ color: DATA_HEX, textShadow: DATA_SHADOW }}>
            Processed 100% locally in RAM via ArrayBuffer DataView
          </span>
        </div>
      </div>

      {/* Decoded EXIF Report */}
      {report && (
        <div className="pt-1 flex flex-col sm:flex-row gap-3 items-start">
          {previewUrl && (
            <img
              src={previewUrl}
              alt={report.fileName}
              className="w-24 h-24 object-cover border shrink-0"
              style={{ borderColor: SUBTLE_DIVIDER }}
            />
          )}
          <div className="flex-1 min-w-0 space-y-1.5 text-[11px]">
            <div className="flex items-center gap-2 font-bold" style={{ color: TITLE_HEX, textShadow: TITLE_SHADOW }}>
              <ImageIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{report.fileName}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1" style={{ color: DATA_HEX, textShadow: DATA_SHADOW }}>
              <div>
                <span className="font-bold" style={{ color: titleTagColor }}>SIZE: </span>
                {formatBytes(report.fileSizeBytes)} ({report.mimeType})
              </div>
              <div>
                <span className="font-bold" style={{ color: titleTagColor }}>RESOLUTION: </span>
                {report.width && report.height ? `${report.width} × ${report.height} px` : 'Unknown'}
              </div>
              <div>
                <span className="font-bold" style={{ color: titleTagColor }}>CAMERA: </span>
                {report.make || report.model
                  ? `${report.make ?? ''} ${report.model ?? ''}`.trim()
                  : 'Not embedded'}
              </div>
              <div>
                <span className="font-bold" style={{ color: titleTagColor }}>CAPTURED: </span>
                {report.dateTime ?? 'Not embedded'}
              </div>
              {(report.exposureTime || report.fNumber || report.iso) && (
                <div className="sm:col-span-2">
                  <span className="font-bold" style={{ color: titleTagColor }}>OPTICS: </span>
                  {[report.exposureTime, report.fNumber, report.iso ? `ISO ${report.iso}` : null]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              )}
              {report.software && (
                <div className="sm:col-span-2">
                  <span className="font-bold" style={{ color: titleTagColor }}>SOFTWARE: </span>
                  {report.software}
                </div>
              )}
            </div>

            {report.gps ? (
              <div
                className="pt-2 border-t space-y-1.5"
                style={{ borderColor: SUBTLE_DIVIDER }}
              >
                <div style={{ color: DATA_HEX, textShadow: DATA_SHADOW }}>
                  <span className="font-bold" style={{ color: TITLE_HEX, textShadow: TITLE_SHADOW }}>
                    EMBEDDED GPS:{' '}
                  </span>
                  {report.gps.lat.toFixed(6)}, {report.gps.lon.toFixed(6)}
                  {report.gps.altitudeM !== null ? ` · ALT ${report.gps.altitudeM} m` : ''}
                </div>
                <div
                  className="flex flex-wrap items-center gap-4 text-[10px] font-bold uppercase tracking-[0.08em]"
                  style={{ color: TITLE_HEX, textShadow: TITLE_SHADOW }}
                >
                  <button
                    type="button"
                    onClick={() =>
                      onOpenEarth({
                        title: `PHOTO GPS · ${report.fileName}`,
                        subtitle: `${report.gps!.lat.toFixed(5)}, ${report.gps!.lon.toFixed(5)}`,
                        lat: report.gps!.lat,
                        lon: report.gps!.lon,
                        altM: Math.max(100, Math.round(report.gps!.altitudeM ?? 200)),
                      })
                    }
                    className="inline-flex items-center gap-1 underline underline-offset-4 hover:opacity-75 cursor-pointer"
                  >
                    <Globe2 className="w-3 h-3" /> 🌍 3D Earth
                  </button>
                  <a
                    href={buildGoogleEarth3dUrl(
                      report.gps.lat,
                      report.gps.lon,
                      Math.max(100, Math.round(report.gps.altitudeM ?? 200)),
                      0,
                      900
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 opacity-90 hover:opacity-100 underline underline-offset-4"
                  >
                    Google Earth 3D <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                </div>
              </div>
            ) : (
              <p className="text-[10px] opacity-85 pt-1" style={{ color: DATA_HEX, textShadow: DATA_SHADOW }}>
                {report.parseNote}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const titleTagColor = '#ff1e1e';
