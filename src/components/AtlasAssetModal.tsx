import React, { useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, FileUp, Info, X } from 'lucide-react';
import { DATASET_COVERAGE_REPORT } from '../data/anatomyCatalogService';

interface AtlasAssetModalProps {
  loadedPackCount: number;
  customMeshCount: number;
  onImportCustomGlb: (file: File) => Promise<void>;
  onClose: () => void;
}

export const AtlasAssetModal: React.FC<AtlasAssetModalProps> = ({
  loadedPackCount,
  customMeshCount,
  onImportCustomGlb,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importing, setImporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setStatusMsg(null);
    try {
      await onImportCustomGlb(file);
      setStatusMsg(
        `Imported "${file.name}" into active 3D scene with full selection, opacity, and clipping support.`
      );
    } catch {
      setStatusMsg(
        `Could not parse "${file.name}". Ensure it is a valid binary .glb or .gltf 2.0 file.`
      );
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-2xl max-h-[90vh] bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Info className="w-4 h-4 text-sky-400 shrink-0" />
            <h2 className="text-sm font-semibold text-white">
              Dual-Sex 3D Dataset Coverage, Licensing &amp; Custom GLB Import
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-white rounded-lg"
            aria-label="Close asset modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          <div className="p-3.5 bg-zinc-900 border border-zinc-800 rounded-lg space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-sky-400">Open Medical 3D Source Attribution</span>
              <span className="font-mono text-zinc-400">
                {loadedPackCount} packs active ·{' '}
                {DATASET_COVERAGE_REPORT.maleTotalStructures.toLocaleString()} Male &amp;{' '}
                {DATASET_COVERAGE_REPORT.femaleTotalStructures.toLocaleString()} Female meshes
              </span>
            </div>
            <p className="text-zinc-300 leading-relaxed">
              <strong>License:</strong> {DATASET_COVERAGE_REPORT.license}. Authentic medical mesh
              datasets without synthetic low-poly primitives.
            </p>
            <div className="grid grid-cols-1 gap-1.5 pt-1 text-[11px] text-zinc-300">
              {DATASET_COVERAGE_REPORT.availablePacks.map((pack) => (
                <div key={pack} className="flex items-start gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{pack}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-3.5 bg-amber-950/30 border border-amber-800/50 rounded-lg space-y-2">
            <p className="font-semibold text-amber-300 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              Remaining Upstream Anatomical Omissions (Custom .glb Supported)
            </p>
            <div className="space-y-2 text-zinc-300">
              {DATASET_COVERAGE_REPORT.upstreamOmissions.map((item) => (
                <div key={item.name} className="border-l-2 border-amber-700/70 pl-2.5">
                  <p className="font-medium text-white">{item.name}</p>
                  <p className="text-[11px] text-zinc-400">{item.status}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 bg-zinc-900 border border-zinc-800 rounded-lg space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-white">
                  Custom GLB / GLTF Anatomical Asset Slot
                </h3>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Import supplementary <code className="text-sky-300">.glb</code> /{' '}
                  <code className="text-sky-300">.gltf</code> meshes (e.g., Thoracic Duct, Inner Ear
                  Cochlea, or DICOM reconstructions). Offline local Draco decoder is built in.
                </p>
              </div>
              {customMeshCount > 0 && (
                <span className="text-[11px] font-mono text-emerald-400 whitespace-nowrap">
                  {customMeshCount} custom meshes active
                </span>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".glb,.gltf"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="px-4 py-2 bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-zinc-950 font-semibold rounded-lg inline-flex items-center gap-2 transition-colors"
            >
              <FileUp className="w-4 h-4" />
              {importing ? 'Loading & Calibrating Mesh...' : 'Import Custom .glb / .gltf File'}
            </button>

            {statusMsg && (
              <p className="text-[11px] text-emerald-300 font-medium">{statusMsg}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
