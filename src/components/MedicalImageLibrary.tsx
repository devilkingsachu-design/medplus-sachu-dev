import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Columns2,
  Download,
  Eye,
  EyeOff,
  HelpCircle,
  Search,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Box,
} from 'lucide-react';
import { MEDICAL_IMAGE_ASSETS } from '../data/imageLibraryData';
import { MedicalAssetCategory, MedicalImageAsset } from '../types/medical';
import { prefetchImageAssetsForOffline, recordQuizResult } from '../utils/mobileCache';
import { MedicalVectorPlate } from './MedicalVectorPlates';

interface MedicalImageLibraryProps {
  initialImageId?: string | null;
  onOpen3DStructure: (structureId: string) => void;
  onOpenTopic: (topicId: string) => void;
  cachedAssetCount: number;
  onRefreshCacheCount: () => void;
}

const CATEGORIES: ('All' | MedicalAssetCategory)[] = [
  'All',
  'Gross Anatomy',
  'Cadaver & Prosection',
  'Histology & Pathology',
  'Radiology (X-Ray / CT / MRI)',
  'Clinical Photographs',
  'Medical Illustrations',
  'Physiology Graphs',
  'ECGs & Tracings',
];

export const MedicalImageLibrary: React.FC<MedicalImageLibraryProps> = ({
  initialImageId,
  onOpen3DStructure,
  onOpenTopic,
  cachedAssetCount,
  onRefreshCacheCount,
}) => {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | MedicalAssetCategory>('All');
  const [activeId, setActiveId] = useState<string>(initialImageId || MEDICAL_IMAGE_ASSETS[0].id);
  const [compareMode, setCompareMode] = useState(false);
  const [compareId, setCompareId] = useState<string>(MEDICAL_IMAGE_ASSETS[3].id);

  // Viewer zoom/pan & pins
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [showPins, setShowPins] = useState(true);
  const [activePinId, setActivePinId] = useState<string | null>(null);
  const [quizMode, setQuizMode] = useState(false);
  const [quizChoice, setQuizChoice] = useState<number | null>(null);
  const [cachingBusy, setCachingBusy] = useState(false);
  const [cacheMessage, setCacheMessage] = useState<string | null>(null);

  React.useEffect(() => {
    if (initialImageId && MEDICAL_IMAGE_ASSETS.some((a) => a.id === initialImageId)) {
      setActiveId(initialImageId);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setQuizChoice(null);
    }
  }, [initialImageId]);

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return MEDICAL_IMAGE_ASSETS.filter((asset) => {
      const catMatch = selectedCategory === 'All' || asset.category === selectedCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        asset.title.toLowerCase().includes(q) ||
        asset.system.toLowerCase().includes(q) ||
        asset.modality.toLowerCase().includes(q) ||
        asset.description.toLowerCase().includes(q)
      );
    });
  }, [search, selectedCategory]);

  const activeAsset: MedicalImageAsset =
    MEDICAL_IMAGE_ASSETS.find((a) => a.id === activeId) ?? MEDICAL_IMAGE_ASSETS[0];
  const compareAsset: MedicalImageAsset =
    MEDICAL_IMAGE_ASSETS.find((a) => a.id === compareId) ?? MEDICAL_IMAGE_ASSETS[1];

  const handleCacheAllOffline = async () => {
    setCachingBusy(true);
    const urls = MEDICAL_IMAGE_ASSETS.filter((a) => a.imageSrc).map((a) => a.imageSrc!);
    const res = await prefetchImageAssetsForOffline(urls);
    setCachingBusy(false);
    onRefreshCacheCount();
    setCacheMessage(
      res.supported
        ? `Cached ${res.cachedCount} high-res medical plates for offline Android/mobile access.`
        : 'Browser Cache API unavailable in this context.'
    );
    setTimeout(() => setCacheMessage(null), 3500);
  };

  const renderAssetViewport = (asset: MedicalImageAsset, isPrimary: boolean) => {
    const activePin = asset.annotations.find((p) => p.id === activePinId);
    return (
      <div className="relative bg-slate-950 rounded-xl border border-slate-800 overflow-hidden">
        <div
          className="relative w-full aspect-[4/3] overflow-hidden flex items-center justify-center"
          style={{
            cursor: zoom > 1 ? 'move' : 'default',
          }}
        >
          <div
            className="w-full h-full transition-transform duration-150 ease-out relative"
            style={{
              transform: isPrimary ? `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` : undefined,
            }}
          >
            {asset.renderType === 'photo' && asset.imageSrc ? (
              <img
                src={asset.imageSrc}
                alt={asset.title}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain bg-black"
              />
            ) : (
              <MedicalVectorPlate
                renderType={asset.renderType === 'photo' ? 'radiology-vector' : asset.renderType}
                variant={asset.vectorVariant}
              />
            )}

            {/* Numbered Annotation Pins */}
            {showPins &&
              asset.annotations.map((pin) => {
                const isSelected = activePinId === pin.id;
                return (
                  <button
                    key={pin.id}
                    onClick={() => setActivePinId(isSelected ? null : pin.id)}
                    style={{ left: `${pin.xPercent}%`, top: `${pin.yPercent}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full text-[11px] font-mono font-semibold flex items-center justify-center border transition-transform ${
                      isSelected
                        ? 'bg-amber-400 text-slate-950 border-white scale-110 z-20'
                        : 'bg-slate-900/90 text-white border-sky-400 hover:scale-105 z-10'
                    }`}
                    title={pin.label}
                  >
                    {pin.number}
                  </button>
                );
              })}
          </div>
        </div>

        {/* Active Pin Callout Bar */}
        {isPrimary && activePin && (
          <div className="px-4 py-2.5 bg-slate-900 border-t border-slate-800 flex items-start justify-between gap-4 text-xs">
            <div>
              <p className="font-semibold text-amber-300">
                Pin {activePin.number}: {activePin.label}
              </p>
              <p className="text-slate-300 mt-0.5">{activePin.detail}</p>
            </div>
            <button
              onClick={() => setActivePinId(null)}
              className="text-slate-400 hover:text-white font-mono text-[11px] whitespace-nowrap"
            >
              Close
            </button>
          </div>
        )}
      </div>
    );
  };

  const activeQuestion = activeAsset.quiz[0];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Search, Filter & Offline Cache Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            High-Resolution Medical Image Library
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Verified cadaver prosections, histopathology slides, radiographs, clinical photographs, ECGs, and interactive physiology plots with open educational licensing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search anatomy, CT, ECG, stain..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
            />
          </div>

          <button
            onClick={handleCacheAllOffline}
            disabled={cachingBusy}
            className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-200 hover:border-slate-300 text-slate-700 rounded-lg flex items-center gap-2 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-teal-700" />
            {cachingBusy ? 'Caching...' : `Offline Cache (${cachedAssetCount})`}
          </button>
        </div>
      </div>

      {cacheMessage && (
        <div className="px-4 py-2.5 bg-teal-50 border border-teal-200 text-teal-900 text-xs font-medium rounded-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
          <span>{cacheMessage}</span>
        </div>
      )}

      {/* Category Filter Bar (Interactive Buttons) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              selectedCategory === cat
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Main Split Workspace: Left Asset Catalog + Right Interactive Lightbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Catalog List */}
        <div className="lg:col-span-4 space-y-2.5 max-h-[340px] lg:max-h-[760px] overflow-y-auto pr-1">
          {filteredAssets.length === 0 ? (
            <div className="p-6 bg-white border border-slate-200 rounded-xl text-center text-sm text-slate-500">
              No medical plates match "{search}".
            </div>
          ) : (
            filteredAssets.map((asset) => {
              const isSelected = asset.id === activeAsset.id;
              return (
                <button
                  key={asset.id}
                  onClick={() => {
                    setActiveId(asset.id);
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                    setActivePinId(null);
                    setQuizChoice(null);
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition-colors flex gap-3 items-start ${
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-900 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="w-20 h-16 rounded-lg overflow-hidden bg-slate-950 shrink-0 border border-slate-800/30 flex items-center justify-center">
                    {asset.renderType === 'photo' && asset.imageSrc ? (
                      <img
                        src={asset.imageSrc}
                        alt={asset.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-[10px] font-mono text-sky-400 px-1 text-center">
                        {asset.renderType.toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={`text-[11px] font-mono truncate ${isSelected ? 'text-sky-300' : 'text-teal-700'}`}>
                      {asset.category} · {asset.phaseHint}
                    </p>
                    <h3 className="text-sm font-semibold leading-snug mt-0.5 line-clamp-2">
                      {asset.title}
                    </h3>
                    <p className={`text-xs mt-1 truncate ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                      {asset.annotations.length} pins · {asset.license}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Interactive Viewer & Side-by-Side / Quiz Panel */}
        <div className="lg:col-span-8 space-y-4">
          {/* Toolbar */}
          <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => setZoom((z) => Math.min(4, +(z + 0.5).toFixed(1)))}
                className="px-2.5 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg flex items-center gap-1"
              >
                <ZoomIn className="w-3.5 h-3.5" />
                Zoom ({zoom}x)
              </button>
              <button
                onClick={() => setZoom((z) => Math.max(1, +(z - 0.5).toFixed(1)))}
                className="px-2.5 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg flex items-center gap-1"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              {zoom > 1 && (
                <>
                  <button
                    onClick={() => setPan((p) => ({ ...p, x: p.x + 30 }))}
                    className="px-2 py-1.5 text-xs bg-slate-100 rounded-lg"
                  >
                    Pan ←
                  </button>
                  <button
                    onClick={() => setPan((p) => ({ ...p, x: p.x - 30 }))}
                    className="px-2 py-1.5 text-xs bg-slate-100 rounded-lg"
                  >
                    Pan →
                  </button>
                </>
              )}
              <button
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                className="px-2.5 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => setShowPins((s) => !s)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg flex items-center gap-1.5 border ${
                  showPins ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                {showPins ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                Labels ({activeAsset.annotations.length})
              </button>
              <button
                onClick={() => setCompareMode((m) => !m)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg flex items-center gap-1.5 border ${
                  compareMode ? 'bg-teal-700 text-white border-teal-700' : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                Compare Side-by-Side
              </button>
              <button
                onClick={() => {
                  setQuizMode((q) => !q);
                  setQuizChoice(null);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg flex items-center gap-1.5 border ${
                  quizMode ? 'bg-sky-600 text-white border-sky-600' : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5" />
                Image Quiz
              </button>
            </div>
          </div>

          {/* Primary or Side-by-Side Viewport */}
          <div className={`grid gap-4 ${compareMode ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
            <div className="space-y-2">
              {compareMode && (
                <p className="text-xs font-mono text-slate-600">Primary Plate: {activeAsset.title}</p>
              )}
              {renderAssetViewport(activeAsset, true)}
            </div>

            {compareMode && (
              <div className="space-y-2">
                <select
                  value={compareId}
                  onChange={(e) => setCompareId(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-medium text-slate-800"
                >
                  {MEDICAL_IMAGE_ASSETS.map((a) => (
                    <option key={a.id} value={a.id}>
                      Compare with: {a.title}
                    </option>
                  ))}
                </select>
                {renderAssetViewport(compareAsset, false)}
              </div>
            )}
          </div>

          {/* Image-Based Quiz Panel */}
          {quizMode && activeQuestion && (
            <div className="bg-white border border-sky-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-sky-700">
                  Image-Based Spotter Quiz {activeQuestion.targetPinNumber ? `· Refer to Pin #${activeQuestion.targetPinNumber}` : ''}
                </span>
              </div>
              <p className="text-sm font-semibold text-slate-900">{activeQuestion.prompt}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activeQuestion.options.map((opt, idx) => {
                  const chosen = quizChoice === idx;
                  const isCorrect = idx === activeQuestion.correctIndex;
                  let cls = 'bg-slate-50 border-slate-200 text-slate-800 hover:border-slate-300';
                  if (quizChoice !== null) {
                    if (isCorrect) cls = 'bg-emerald-50 border-emerald-500 text-emerald-950 font-medium';
                    else if (chosen) cls = 'bg-rose-50 border-rose-500 text-rose-950';
                  }
                  return (
                    <button
                      key={idx}
                      disabled={quizChoice !== null}
                      onClick={() => {
                        setQuizChoice(idx);
                        recordQuizResult(idx === activeQuestion.correctIndex);
                      }}
                      className={`text-left px-3.5 py-2.5 text-xs rounded-lg border transition-colors ${cls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {quizChoice !== null && (
                <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <strong>Explanation:</strong> {activeQuestion.explanation}
                </p>
              )}
            </div>
          )}

          {/* Asset Metadata, Annotations Index, Attribution & Cross-Links */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono text-teal-700">{activeAsset.modality}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeAsset.system}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeAsset.resolutionLabel}</span>
                </div>
                <h2 className="text-lg font-bold text-slate-900">{activeAsset.title}</h2>
                <p className="text-sm text-slate-600 leading-relaxed">{activeAsset.description}</p>
              </div>

              <div className="flex flex-wrap gap-2">
                {activeAsset.linkedStructureId && (
                  <button
                    onClick={() => onOpen3DStructure(activeAsset.linkedStructureId!)}
                    className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Box className="w-3.5 h-3.5" />
                    Inspect in 3D Atlas
                  </button>
                )}
                {activeAsset.linkedTopicId && (
                  <button
                    onClick={() => onOpenTopic(activeAsset.linkedTopicId!)}
                    className="px-3.5 py-2 bg-teal-700 hover:bg-teal-600 text-white text-xs font-semibold rounded-lg whitespace-nowrap"
                  >
                    Open MBBS Topic
                  </button>
                )}
              </div>
            </div>

            {/* Numbered Annotations List */}
            <div className="border-t border-slate-100 pt-4">
              <h3 className="text-xs font-mono text-slate-500 mb-2.5">Annotated Landmarks</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {activeAsset.annotations.map((pin) => (
                  <button
                    key={pin.id}
                    onClick={() => setActivePinId(pin.id)}
                    className={`text-left p-2.5 rounded-lg border text-xs transition-colors ${
                      activePinId === pin.id
                        ? 'bg-amber-50 border-amber-300 text-slate-900'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="font-mono font-semibold text-teal-800 mr-1.5">
                      {String(pin.number).padStart(2, '0')}.
                    </span>
                    <span className="font-semibold text-slate-900">{pin.label}</span>
                    <p className="text-slate-600 mt-0.5 leading-snug">{pin.detail}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Source Attribution & Licensing Metadata */}
            <div className="border-t border-slate-100 pt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                Attribution: <strong className="font-medium text-slate-700">{activeAsset.attribution}</strong>
              </span>
              <span className="font-mono">License: {activeAsset.license}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
