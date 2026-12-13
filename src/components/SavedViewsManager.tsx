import React from 'react';
import { Box, HardDrive, Trash2, Play, Smartphone } from 'lucide-react';
import { MobilePerformanceProfile, SavedModelView } from '../types/medical';
import { clearAssetCache, detectAndroidMobile, QuizStats } from '../utils/mobileCache';

interface SavedViewsManagerProps {
  savedViews: SavedModelView[];
  onLoadView: (view: SavedModelView) => void;
  onDeleteView: (id: string) => void;
  performanceProfile: MobilePerformanceProfile;
  onChangePerformanceProfile: (p: MobilePerformanceProfile) => void;
  cachedAssetCount: number;
  onRefreshCacheCount: () => void;
  quizStats: QuizStats;
  onOpenAtlas: () => void;
}

export const SavedViewsManager: React.FC<SavedViewsManagerProps> = ({
  savedViews,
  onLoadView,
  onDeleteView,
  performanceProfile,
  onChangePerformanceProfile,
  cachedAssetCount,
  onRefreshCacheCount,
  quizStats,
  onOpenAtlas,
}) => {
  const isAndroid = detectAndroidMobile();
  const accuracy =
    quizStats.totalAnswered > 0
      ? Math.round((quizStats.totalCorrect / quizStats.totalAnswered) * 100)
      : 0;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-8">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-xs font-mono text-teal-700">Personal Library · Offline Cache · Mobile Optimization</p>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mt-1">
          Saved 3D Model Views & Device Settings
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Restore custom 3D dissection cameras, cross-sectional slices, and manage offline asset caching and adaptive LOD for Android devices.
        </p>
      </div>

      {/* Metrics & Mobile Device Controls */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <p className="text-xs font-mono text-slate-500">Saved 3D Views</p>
          <p className="text-3xl font-mono font-bold text-slate-900 tabular-nums">{savedViews.length}</p>
          <p className="text-xs text-slate-600">Stored persistently in local device storage</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <p className="text-xs font-mono text-slate-500">Quiz Accuracy (3D + Image + MCQ)</p>
          <p className="text-3xl font-mono font-bold text-slate-900 tabular-nums">
            {quizStats.totalAnswered > 0 ? `${accuracy}%` : '—'}
          </p>
          <p className="text-xs text-slate-600 font-mono tabular-nums">
            {quizStats.totalCorrect} correct / {quizStats.totalAnswered} answered
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-mono text-slate-500 flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-teal-700" />
              Mobile & Android LOD Profile
            </p>
            <span className="text-[11px] font-mono text-slate-500">
              {isAndroid ? 'Android Detected' : 'Desktop/Web'}
            </span>
          </div>
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            {(['auto', 'high', 'battery-saver'] as MobilePerformanceProfile[]).map((mode) => (
              <button
                key={mode}
                onClick={() => onChangePerformanceProfile(mode)}
                className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  performanceProfile === mode
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode === 'auto' ? 'Auto' : mode === 'high' ? 'High Detail' : 'Battery Saver'}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
            <span className="flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-slate-500" />
              Offline cached plates: <strong className="font-mono">{cachedAssetCount}</strong>
            </span>
            {cachedAssetCount > 0 && (
              <button
                onClick={async () => {
                  await clearAssetCache();
                  onRefreshCacheCount();
                }}
                className="text-rose-700 hover:underline font-medium"
              >
                Clear Cache
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Saved 3D Views Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Your Saved Custom Model Views</h2>
          <button
            onClick={onOpenAtlas}
            className="px-3.5 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
          >
            <Box className="w-3.5 h-3.5 text-sky-400" />
            Open 3D Atlas
          </button>
        </div>

        {savedViews.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-800">No custom 3D model views saved yet.</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Open the Interactive 3D Atlas, adjust layers, dissection, or cross-section slice planes, and click "Save View" in the bottom control dock.
            </p>
            <button
              onClick={onOpenAtlas}
              className="px-4 py-2 bg-teal-700 hover:bg-teal-600 text-white text-xs font-semibold rounded-lg"
            >
              Create Your First 3D View
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {savedViews.map((v) => (
              <div
                key={v.id}
                className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-teal-700">
                    <span>
                      {v.sex === 'female' ? 'Female Model' : 'Male Model'} · Slice: {v.clipPlane}
                    </span>
                    <span className="text-slate-400">
                      {new Date(v.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{v.name}</h3>
                  <p className="text-xs text-slate-600">{v.notes}</p>
                  <p className="text-[11px] font-mono text-slate-500 pt-1">
                    Dissection {Math.round(v.dissectionAmount * 100)}% · Hidden organs: {v.hiddenStructureIds.length}
                  </p>
                </div>

                <div className="flex items-center gap-2 border-t border-slate-100 pt-3">
                  <button
                    onClick={() => onLoadView(v)}
                    className="flex-1 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Restore in 3D Atlas
                  </button>
                  <button
                    onClick={() => onDeleteView(v.id)}
                    className="p-2 text-slate-500 hover:text-rose-700 border border-slate-200 rounded-lg"
                    aria-label="Delete saved view"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
