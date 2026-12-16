import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
  Focus,
  FolderTree,
  Heart,
  Layers,
  RotateCcw,
  Scissors,
  Search,
  Tag,
  X,
} from 'lucide-react';
import {
  DISSECTION_LAYERS,
  getOrganPresetsForSex,
  MBBS_SYSTEM_DEFINITIONS,
  VISCERAL_SUBSYSTEMS,
} from '../data/anatomyCatalogService';
import {
  AnatomicalCatalogEntry,
  AnatomicalSex,
  CrossSectionPlane,
  DissectionLayerId,
  InventorySortMode,
  MBBSInspectorCategory,
  MBBSInspectorField,
  MBBSSystemKey,
  OrganExplorationId,
  RichStructureInfo,
  VisceralSubSystem,
} from '../types/medical';
import { RadiologySliceSync } from './RadiologySliceSync';

export type AtlasDrawerTab = 'none' | 'inspector' | 'systems' | 'layers' | 'organs' | 'radiology' | 'save';

interface AtlasStructureDrawerProps {
  activeDrawer: AtlasDrawerTab;
  onClose: () => void;
  onChangeDrawer: (tab: AtlasDrawerTab) => void;
  sex: AnatomicalSex;
  // Catalog & selection
  catalog: AnatomicalCatalogEntry[];
  loadedFiles: Set<string>;
  selectedEntry: AnatomicalCatalogEntry | null;
  richInfo: RichStructureInfo | null;
  aiEnrichedInfo?: {
    latinName: string;
    fields: MBBSInspectorField[];
    modelUsed: string;
  } | null;
  aiEnriching?: boolean;
  onSelectEntry: (entry: AnatomicalCatalogEntry, focusCamera?: boolean) => void;
  // Per-structure & 12-system isolation controls
  isolatedStructureId: string | null;
  onToggleIsolate: (id: string) => void;
  isolatedSystemId: MBBSSystemKey | null;
  isolatedSubCategory: string | null;
  onSelectSystemIsolation: (sysId: MBBSSystemKey | null) => void;
  onSelectSubCategoryIsolation: (sysId: MBBSSystemKey, subName: string | null) => void;
  onFocusStructure: (entry: AnatomicalCatalogEntry) => void;
  hiddenIds: Set<string>;
  onToggleHideStructure: (id: string) => void;
  onRestoreAllHidden: () => void;
  showLabels: boolean;
  onToggleLabels: () => void;
  // Dissection layers & visceral filters
  layerVisibility: Record<DissectionLayerId, boolean>;
  onToggleLayer: (id: DissectionLayerId) => void;
  visceralFilters: Record<VisceralSubSystem, boolean>;
  onToggleVisceralFilter: (sub: VisceralSubSystem) => void;
  // Organ focus mode
  organFocus: OrganExplorationId;
  onSelectOrganFocus: (focus: OrganExplorationId) => void;
  onApplyHeartSubPreset: (mode: 'full' | 'valves-chambers' | 'coronaries') => void;
  // Radiology & Curriculum deep-links
  clipPlane: CrossSectionPlane;
  clipOffset: number;
  onOpenTopic: (topicId: string) => void;
  onOpenImage: (imageId: string) => void;
  // Save view form
  viewName: string;
  viewNotes: string;
  onChangeViewName: (v: string) => void;
  onChangeViewNotes: (v: string) => void;
  onSubmitSaveView: (e: React.FormEvent) => void;
}

function sortEntries(list: AnatomicalCatalogEntry[], mode: InventorySortMode): AnatomicalCatalogEntry[] {
  const arr = [...list];
  if (mode === 'alpha') {
    return arr.sort((a, b) => a.name.localeCompare(b.name));
  }
  if (mode === 'size-asc') {
    return arr.sort((a, b) => a.mm - b.mm || a.name.localeCompare(b.name));
  }
  if (mode === 'size-desc') {
    return arr.sort((a, b) => b.mm - a.mm || a.name.localeCompare(b.name));
  }
  return arr.sort((a, b) => a.reg.localeCompare(b.reg) || a.name.localeCompare(b.name));
}

export const AtlasStructureDrawer: React.FC<AtlasStructureDrawerProps> = ({
  activeDrawer,
  onClose,
  onChangeDrawer,
  sex,
  catalog,
  loadedFiles,
  selectedEntry,
  richInfo,
  aiEnrichedInfo,
  aiEnriching,
  onSelectEntry,
  isolatedStructureId,
  onToggleIsolate,
  isolatedSystemId,
  isolatedSubCategory,
  onSelectSystemIsolation,
  onSelectSubCategoryIsolation,
  onFocusStructure,
  hiddenIds,
  onToggleHideStructure,
  onRestoreAllHidden,
  showLabels,
  onToggleLabels,
  layerVisibility,
  onToggleLayer,
  visceralFilters,
  onToggleVisceralFilter,
  organFocus,
  onSelectOrganFocus,
  onApplyHeartSubPreset,
  clipPlane,
  clipOffset,
  onOpenTopic,
  onOpenImage,
  viewName,
  viewNotes,
  onChangeViewName,
  onChangeViewNotes,
  onSubmitSaveView,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterLayer, setFilterLayer] = useState<DissectionLayerId | 'all'>('all');
  const [sortMode, setSortMode] = useState<InventorySortMode>('region');
  const activeSystem: MBBSSystemKey | 'all' = isolatedSystemId ?? 'all';

  const systemTree = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

    return MBBS_SYSTEM_DEFINITIONS.map((def) => {
      const items = catalog.filter((c) => {
        if (c.sys !== def.id) return false;
        if (tokens.length === 0) return true;
        const hay = `${c.name} ${c.raw} ${c.sub} ${c.reg} ${def.label}`.toLowerCase();
        return tokens.every((t) => hay.includes(t));
      });

      const subMap = new Map<string, AnatomicalCatalogEntry[]>();
      for (const item of items) {
        const subKey = item.sub || 'General';
        const bucket = subMap.get(subKey);
        if (bucket) bucket.push(item);
        else subMap.set(subKey, [item]);
      }

      const subGroups = Array.from(subMap.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([subName, subItems]) => ({
          subName,
          items: sortEntries(subItems, sortMode),
        }));

      return {
        def,
        count: items.length,
        subGroups,
      };
    });
  }, [catalog, searchQuery, sortMode]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = catalog;
    if (filterLayer !== 'all') {
      list = list.filter((item) => item.layer === filterLayer);
    }
    if (q) {
      const tokens = q.split(/\s+/).filter(Boolean);
      list = list.filter((item) => {
        const hay = `${item.name} ${item.raw} ${item.sys} ${item.sub} ${item.reg}`.toLowerCase();
        return tokens.every((t) => hay.includes(t));
      });
    }
    return sortEntries(list, sortMode).slice(0, 120);
  }, [catalog, searchQuery, filterLayer, sortMode]);

  const organPresetsForSex = useMemo(() => getOrganPresetsForSex(sex), [sex]);

  const organParts = useMemo(() => {
    if (organFocus === 'none') return [];
    const list = catalog.filter((c) => {
      if (c.focus === organFocus) return true;
      if (organFocus === 'urinary' && c.sys === 'urinary') return true;
      if (organFocus === 'lymphatic' && c.sys === 'lymphatic') return true;
      if (organFocus === 'endocrine' && c.sys === 'endocrine') return true;
      if (organFocus === 'female-pelvis' && c.sys === 'reproductive' && c.sub !== 'Mammary Glands & Breast') {
        return true;
      }
      return false;
    });
    return sortEntries(list, sortMode).slice(0, 150);
  }, [catalog, organFocus, sortMode]);

  if (activeDrawer === 'none') return null;

  const isSelectedHidden = selectedEntry ? hiddenIds.has(selectedEntry.id) : false;
  const isSelectedIsolated = selectedEntry ? isolatedStructureId === selectedEntry.id : false;

  const currentOrganPreset = organPresetsForSex.find((p) => p.id === organFocus);

  return (
    <aside className="absolute inset-x-3 bottom-3 max-h-[62vh] sm:inset-x-auto sm:top-3 sm:right-3 sm:bottom-36 sm:max-h-none z-30 w-auto sm:w-[min(410px,calc(100vw-24px))] bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 flex flex-col overflow-hidden shadow-2xl">
      {/* Header + 5-Tab Bar */}
      <div className="px-3.5 pt-2.5 pb-2 border-b border-zinc-800 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-white truncate">
            {activeDrawer === 'inspector' && (richInfo?.name ?? selectedEntry?.name ?? 'Structure Inspector')}
            {activeDrawer === 'systems' &&
              `12 Systems · ${sex === 'female' ? 'Female' : 'Male'} (${catalog.length.toLocaleString()})`}
            {activeDrawer === 'layers' && 'Dissection Stack & Directory'}
            {activeDrawer === 'organs' && 'Organ Sub-Structure Explorer'}
            {activeDrawer === 'radiology' && 'Cross-Section & Radiology Sync'}
            {activeDrawer === 'save' && 'Save Custom 3D View'}
          </h3>
          <button
            onClick={onClose}
            className="p-1 text-zinc-400 hover:text-white rounded-md"
            aria-label="Close drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-5 gap-1 bg-zinc-900 p-0.5 rounded-lg text-[11px]">
          {(
            [
              { id: 'inspector', label: 'Info' },
              { id: 'systems', label: 'Systems' },
              { id: 'layers', label: 'Layers' },
              { id: 'organs', label: 'Organs' },
              { id: 'radiology', label: 'Slices' },
            ] as { id: AtlasDrawerTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => onChangeDrawer(tab.id)}
              className={`py-1 rounded-md font-medium transition-colors ${
                activeDrawer === tab.id
                  ? 'bg-sky-500 text-zinc-950 font-semibold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {/* INSPECTOR TAB */}
        {activeDrawer === 'inspector' && (
          <>
            {selectedEntry && richInfo ? (
              <div className="space-y-3.5">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-mono text-sky-400 truncate">
                      {aiEnrichedInfo?.latinName || richInfo.latinName} · {richInfo.region}
                    </p>
                    {(() => {
                      const badgeMap: Record<
                        MBBSInspectorCategory,
                        { label: string; cls: string }
                      > = {
                        muscle: {
                          label: 'Muscle',
                          cls: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
                        },
                        nerve: {
                          label: 'Nerve',
                          cls: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
                        },
                        vessel: {
                          label: 'Blood Vessel',
                          cls: 'bg-red-500/15 text-red-300 border-red-500/40',
                        },
                        organ: {
                          label: 'Organ',
                          cls: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
                        },
                        lymphatic: {
                          label: 'Lymphatic',
                          cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
                        },
                        bone: {
                          label: 'Bone & Joint',
                          cls: 'bg-stone-500/15 text-stone-200 border-stone-500/40',
                        },
                        skin: {
                          label: 'Surface',
                          cls: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
                        },
                      };
                      const b = badgeMap[richInfo.mbbsCategory || 'organ'];
                      return (
                        <span
                          className={`px-2 py-0.5 rounded border text-[10px] font-mono uppercase tracking-wider shrink-0 ${b.cls}`}
                        >
                          {b.label}
                        </span>
                      );
                    })()}
                  </div>
                  <h4 className="text-sm font-bold text-white">{richInfo.name}</h4>
                  <p className="text-[11px] font-mono text-zinc-400">
                    {richInfo.subGroup} · {richInfo.sizeMm.toFixed(1)} mm
                  </p>
                </div>

                {/* Per-Structure Controls Grid */}
                <div className="p-2.5 bg-zinc-900 border border-zinc-800 rounded-lg space-y-2.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => onToggleIsolate(selectedEntry.id)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 border ${
                        isSelectedIsolated
                          ? 'bg-sky-500 text-zinc-950 border-sky-400 font-semibold'
                          : 'bg-zinc-950 text-zinc-200 border-zinc-700 hover:border-zinc-500'
                      }`}
                    >
                      <Focus className="w-3.5 h-3.5" />
                      {isSelectedIsolated ? 'Show All' : 'Isolate'}
                    </button>
                    <button
                      onClick={() => onFocusStructure(selectedEntry)}
                      className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-zinc-950 hover:border-zinc-500 text-zinc-200 border border-zinc-700 flex items-center justify-center gap-1.5"
                    >
                      <Crosshair className="w-3.5 h-3.5 text-sky-400" />
                      Focus
                    </button>
                    <button
                      onClick={() => onToggleHideStructure(selectedEntry.id)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 border ${
                        isSelectedHidden
                          ? 'bg-amber-500 text-zinc-950 border-amber-400 font-semibold'
                          : 'bg-zinc-950 text-zinc-200 border-zinc-700 hover:border-zinc-500'
                      }`}
                    >
                      {isSelectedHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      {isSelectedHidden ? 'Show' : 'Hide'}
                    </button>
                    <button
                      onClick={onToggleLabels}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 border ${
                        showLabels
                          ? 'bg-sky-500/15 text-sky-300 border-sky-500/40'
                          : 'bg-zinc-950 text-zinc-300 border-zinc-700'
                      }`}
                    >
                      <Tag className="w-3.5 h-3.5" />
                      {showLabels ? 'Hide Label' : 'Show Label'}
                    </button>
                  </div>
                </div>

                {aiEnriching && (
                  <div className="p-2.5 bg-zinc-900/90 border border-teal-800/40 rounded-lg space-y-2 animate-pulse">
                    <p className="text-[11px] font-mono text-teal-400">
                      Fetching detailed Indian MBBS notes...
                    </p>
                    <div className="h-2.5 w-2/3 bg-zinc-800 rounded" />
                    <div className="h-2.5 w-full bg-zinc-800 rounded" />
                    <div className="h-2.5 w-5/6 bg-zinc-800 rounded" />
                  </div>
                )}

                {/* Tailored High-Yield MBBS Fields */}
                <dl className="space-y-3 text-xs">
                  {(aiEnrichedInfo?.fields ?? richInfo.mbbsFields ?? []).map((field, idx) => {
                    const toneColor =
                      field.tone === 'rose'
                        ? 'text-rose-400'
                        : field.tone === 'sky'
                          ? 'text-sky-400'
                          : field.tone === 'amber'
                            ? 'text-amber-400'
                            : field.tone === 'emerald'
                              ? 'text-emerald-400'
                              : field.tone === 'teal'
                                ? 'text-teal-400'
                                : 'text-zinc-400';
                    const isClinical = /clinical|lesion|applied/i.test(field.label);
                    return (
                      <div
                        key={idx}
                        className={
                          isClinical
                            ? 'p-2.5 bg-zinc-900 border border-amber-800/40 rounded-lg'
                            : 'pt-2 border-t border-zinc-800/70 first:pt-0 first:border-t-0'
                        }
                      >
                        <dt className={`font-mono text-[10px] uppercase tracking-wider ${toneColor}`}>
                          {field.label}
                        </dt>
                        <dd className="text-zinc-200 mt-0.5 leading-relaxed">{field.value}</dd>
                      </div>
                    );
                  })}

                  {richInfo.radiologyCorrelation && (
                    <div className="pt-2 border-t border-zinc-800/70">
                      <dt className="font-mono text-[10px] uppercase tracking-wider text-cyan-400">
                        Radiology Correlation
                      </dt>
                      <dd className="text-zinc-200 mt-0.5 leading-relaxed">
                        {richInfo.radiologyCorrelation}
                      </dd>
                    </div>
                  )}
                </dl>

                {aiEnrichedInfo && (
                  <p className="text-[10px] font-mono text-zinc-500">
                    Enriched with {aiEnrichedInfo.modelUsed} · Cached offline
                  </p>
                )}

                {(richInfo.linkedTopicId || richInfo.linkedImageId) && (
                  <div className="pt-2 border-t border-zinc-800 flex gap-2">
                    {richInfo.linkedTopicId && (
                      <button
                        onClick={() => onOpenTopic(richInfo.linkedTopicId!)}
                        className="flex-1 px-3 py-2 bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold rounded-lg"
                      >
                        MBBS Topic
                      </button>
                    )}
                    {richInfo.linkedImageId && (
                      <button
                        onClick={() => onOpenImage(richInfo.linkedImageId!)}
                        className="flex-1 px-3 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-100 border border-zinc-700 text-xs font-medium rounded-lg"
                      >
                        HD Atlas Plate
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="py-10 text-center space-y-2 text-xs text-zinc-400">
                <p className="text-zinc-200 font-medium">
                  Tap any 3D bone, muscle, vessel, nerve, or organ
                </p>
                <p>
                  Or open the <strong className="text-sky-400">Systems</strong> tab to browse all 12
                  anatomical systems with sorting by size (mm), region, and sub-group.
                </p>
              </div>
            )}
          </>
        )}

        {/* 12 SYSTEMS HIERARCHICAL INVENTORY TAB */}
        {activeDrawer === 'systems' && (
          <div className="space-y-3">
            {/* Search & Sort Toolbar */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search ${catalog.length.toLocaleString()} structures (e.g. kidney, uterus, femur)...`}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <ArrowUpDown className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2" />
                  <select
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as InventorySortMode)}
                    className="w-full pl-8 pr-2 py-1.5 text-[11px] bg-zinc-900 border border-zinc-700 rounded-lg text-zinc-200 focus:outline-none"
                    aria-label="Sort structures"
                  >
                    <option value="region">Sort: Anatomical Region</option>
                    <option value="size-asc">Sort: Smallest → Largest (mm)</option>
                    <option value="size-desc">Sort: Largest → Smallest (mm)</option>
                    <option value="alpha">Sort: Alphabetical (A–Z)</option>
                  </select>
                </div>
                {activeSystem !== 'all' && (
                  <button
                    onClick={() => onSelectSystemIsolation(null)}
                    className="px-2.5 py-1.5 text-[11px] font-semibold bg-sky-500 text-zinc-950 hover:bg-sky-400 rounded-lg whitespace-nowrap"
                  >
                    Show All
                  </button>
                )}
              </div>
            </div>

            {/* Hierarchical System -> Sub-Group -> Structures Tree */}
            <div className="space-y-2">
              {systemTree
                .filter(({ def, count }) => (activeSystem === 'all' ? count > 0 || !searchQuery : def.id === activeSystem))
                .map(({ def, count, subGroups }) => {
                  const isSysIsolated = isolatedSystemId === def.id;
                  const isSysOpen = isSysIsolated || Boolean(searchQuery.trim() && count > 0);
                  return (
                    <div
                      key={def.id}
                      className={`rounded-lg border overflow-hidden ${
                        isSysIsolated
                          ? 'border-sky-500/70 bg-zinc-900/90'
                          : 'border-zinc-800 bg-zinc-900/60'
                      }`}
                    >
                      <button
                        onClick={() => onSelectSystemIsolation(isSysIsolated ? null : def.id)}
                        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-zinc-900"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: def.color }}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">{def.label}</p>
                            <p className="text-[10px] text-zinc-400 truncate">{def.description}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {isSysIsolated && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-[9px] font-mono text-sky-300 uppercase">
                              Isolated
                            </span>
                          )}
                          <span className="text-[10px] font-mono text-sky-400 tabular-nums">
                            {count}
                          </span>
                          {isSysOpen ? (
                            <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
                          )}
                        </div>
                      </button>

                      {isSysOpen && (
                        <div className="border-t border-zinc-800 bg-zinc-950/70 p-2 space-y-1.5">
                          {isSysIsolated && isolatedSubCategory !== null && (
                            <button
                              onClick={() => onSelectSubCategoryIsolation(def.id, null)}
                              className="w-full px-2.5 py-1.5 rounded border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-[11px] font-medium text-sky-300 flex items-center justify-between"
                            >
                              <span>Show All {def.shortLabel} Sub-Categories</span>
                              <span className="font-mono text-[10px]">{count}</span>
                            </button>
                          )}
                          {subGroups.length === 0 ? (
                            <p className="text-[11px] text-zinc-500 px-2 py-1">
                              No structures match "{searchQuery}" in {def.shortLabel}.
                            </p>
                          ) : (
                            subGroups.map(({ subName, items }) => {
                              const subKey = `${def.id}::${subName}`;
                              const isSubIsolated = isSysIsolated && isolatedSubCategory === subName;
                              const subOpen =
                                isSubIsolated ||
                                Boolean(searchQuery.trim()) ||
                                (subGroups.length === 1 && isSysIsolated);
                              return (
                                <div
                                  key={subKey}
                                  className={`rounded border ${
                                    isSubIsolated
                                      ? 'border-sky-500/70 bg-sky-950/30'
                                      : 'border-zinc-800/80 bg-zinc-900/40'
                                  }`}
                                >
                                  <button
                                    onClick={() =>
                                      onSelectSubCategoryIsolation(
                                        def.id,
                                        isSubIsolated ? null : subName
                                      )
                                    }
                                    className="w-full px-2.5 py-1.5 flex items-center justify-between text-left hover:bg-zinc-900 text-[11px]"
                                  >
                                    <span className="flex items-center gap-1.5 font-medium text-zinc-200 truncate">
                                      <FolderTree
                                        className={`w-3 h-3 shrink-0 ${
                                          isSubIsolated ? 'text-sky-400' : 'text-teal-400'
                                        }`}
                                      />
                                      <span className="truncate">{subName}</span>
                                    </span>
                                    <span className="text-[10px] font-mono text-zinc-400 tabular-nums shrink-0">
                                      {items.length}
                                    </span>
                                  </button>

                                  {subOpen && (
                                    <div className="border-t border-zinc-800/70 p-1.5 space-y-1 max-h-60 overflow-y-auto">
                                      {items.slice(0, 120).map((entry) => {
                                        const isHidden = hiddenIds.has(entry.id);
                                        const isSel = selectedEntry?.id === entry.id;
                                        const isPackLoaded = loadedFiles.has(entry.file);
                                        return (
                                          <div
                                            key={entry.id}
                                            className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded text-[11px] border ${
                                              isSel
                                                ? 'bg-sky-950/80 border-sky-500 text-sky-200'
                                                : 'bg-zinc-950 border-zinc-800/80 text-zinc-300'
                                            }`}
                                          >
                                            <button
                                              onClick={() => onSelectEntry(entry, true)}
                                              className="flex-1 text-left min-w-0 hover:text-white"
                                              title={`${entry.name} (${entry.reg})`}
                                            >
                                              <span className="block truncate">{entry.name}</span>
                                              <span className="block text-[9px] font-mono text-zinc-500">
                                                {entry.mm.toFixed(1)} mm · {entry.reg}
                                                {!isPackLoaded ? ' · tap to load' : ''}
                                              </span>
                                            </button>
                                            <button
                                              onClick={() => onToggleHideStructure(entry.id)}
                                              className="p-1 text-zinc-400 hover:text-white shrink-0"
                                              title={isHidden ? 'Show' : 'Hide'}
                                            >
                                              {isHidden ? (
                                                <EyeOff className="w-3 h-3 text-amber-400" />
                                              ) : (
                                                <Eye className="w-3 h-3" />
                                              )}
                                            </button>
                                            <button
                                              onClick={() => onToggleIsolate(entry.id)}
                                              className="text-[10px] font-mono text-sky-400 hover:underline shrink-0"
                                            >
                                              {isolatedStructureId === entry.id ? 'Uniso' : 'Iso'}
                                            </button>
                                          </div>
                                        );
                                      })}
                                      {items.length > 120 && (
                                        <p className="text-[10px] text-zinc-500 text-center py-1">
                                          Showing top 120 of {items.length} — refine search above.
                                        </p>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {/* LAYERS & DIRECTORY TAB */}
        {activeDrawer === 'layers' && (
          <div className="space-y-4">
            {hiddenIds.size > 0 && (
              <div className="flex items-center justify-between p-2.5 bg-amber-950/40 border border-amber-700/50 rounded-lg text-xs">
                <span className="text-amber-200">{hiddenIds.size} hidden structure(s)</span>
                <button
                  onClick={onRestoreAllHidden}
                  className="font-mono text-amber-400 hover:underline flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  Restore All
                </button>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-[11px] font-mono text-zinc-400 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-sky-400" />
                Layer-by-Layer Dissection Stack ({sex === 'female' ? 'Adult Female' : 'Adult Male'})
              </p>
              {DISSECTION_LAYERS.map((layer) => {
                const isOn = layerVisibility[layer.id];
                return (
                  <div
                    key={layer.id}
                    className={`p-2.5 rounded-lg border ${
                      isOn ? 'bg-zinc-900 border-zinc-700' : 'bg-zinc-950 border-zinc-800/80 opacity-75'
                    }`}
                  >
                    <button
                      onClick={() => onToggleLayer(layer.id)}
                      className="w-full flex items-center justify-between gap-2 text-xs font-medium text-zinc-100 text-left"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {isOn ? (
                          <Eye className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                        )}
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: layer.color }}
                        />
                        <span className="truncate">{layer.label}</span>
                      </span>
                      <span
                        className={`text-[10px] font-mono shrink-0 ${
                          isOn ? 'text-sky-400' : 'text-zinc-500'
                        }`}
                      >
                        {isOn ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>

            {layerVisibility.viscera && (
              <div className="p-2.5 bg-zinc-900 border border-zinc-800 rounded-lg space-y-2">
                <p className="text-[11px] font-mono text-zinc-400">Internal Organs Sub-Systems</p>
                <div className="space-y-1">
                  {VISCERAL_SUBSYSTEMS.map((sub) => (
                    <button
                      key={sub.id}
                      onClick={() => onToggleVisceralFilter(sub.id)}
                      className="w-full flex items-center justify-between px-2 py-1 rounded hover:bg-zinc-800 text-xs"
                    >
                      <span className="flex items-center gap-2 text-zinc-200">
                        {visceralFilters[sub.id] ? (
                          <Eye className="w-3 h-3 text-teal-400" />
                        ) : (
                          <EyeOff className="w-3 h-3 text-zinc-600" />
                        )}
                        {sub.label}
                      </span>
                      <span className="text-[10px] font-mono text-zinc-500">{sub.countLabel}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2 pt-2 border-t border-zinc-800">
              <p className="text-[11px] font-mono text-zinc-400">
                Structure Directory ({catalog.length.toLocaleString()} structures)
              </p>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search bone, muscle, kidney, uterus, nerve..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={filterLayer}
                  onChange={(e) => setFilterLayer(e.target.value as DissectionLayerId | 'all')}
                  className="px-2 py-1.5 text-[11px] bg-zinc-900 border border-zinc-700 rounded-lg text-zinc-200 focus:outline-none"
                >
                  <option value="all">All Layers ({catalog.length})</option>
                  {DISSECTION_LAYERS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.shortLabel}
                    </option>
                  ))}
                </select>
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as InventorySortMode)}
                  className="px-2 py-1.5 text-[11px] bg-zinc-900 border border-zinc-700 rounded-lg text-zinc-200 focus:outline-none"
                >
                  <option value="region">Region</option>
                  <option value="size-asc">Size ↑ (mm)</option>
                  <option value="size-desc">Size ↓ (mm)</option>
                  <option value="alpha">Name (A–Z)</option>
                </select>
              </div>

              <div className="space-y-1 max-h-72 overflow-y-auto pr-0.5">
                {searchResults.map((entry) => {
                  const isHidden = hiddenIds.has(entry.id);
                  const isSel = selectedEntry?.id === entry.id;
                  return (
                    <div
                      key={entry.id}
                      className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-md text-xs border ${
                        isSel
                          ? 'bg-sky-950/70 border-sky-600 text-sky-200'
                          : 'bg-zinc-900/70 border-zinc-800 text-zinc-300'
                      }`}
                    >
                      <button
                        onClick={() => onSelectEntry(entry, true)}
                        className="flex-1 text-left min-w-0 hover:text-white"
                        title={entry.name}
                      >
                        <span className="block truncate">{entry.name}</span>
                        <span className="block text-[9px] font-mono text-zinc-500">
                          {entry.mm.toFixed(1)} mm · {entry.sub}
                        </span>
                      </button>
                      <button
                        onClick={() => onToggleHideStructure(entry.id)}
                        className="p-1 text-zinc-400 hover:text-white shrink-0"
                        title={isHidden ? 'Show structure' : 'Hide structure'}
                      >
                        {isHidden ? <EyeOff className="w-3 h-3 text-amber-400" /> : <Eye className="w-3 h-3" />}
                      </button>
                      <button
                        onClick={() => onToggleIsolate(entry.id)}
                        className="text-[10px] font-mono text-sky-400 hover:underline shrink-0"
                      >
                        {isolatedStructureId === entry.id ? 'Uniso' : 'Iso'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* DEEP ORGAN EXPLORATION TAB */}
        {activeDrawer === 'organs' && (
          <div className="space-y-3.5">
            <p className="text-[11px] font-mono text-zinc-400">
              Focused Organ &amp; Region Dissection ({sex === 'female' ? 'Adult Female' : 'Adult Male'})
            </p>
            <div className="grid grid-cols-1 gap-1.5">
              {organPresetsForSex.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => onSelectOrganFocus(preset.id)}
                  className={`p-2.5 rounded-lg border text-left transition-colors ${
                    organFocus === preset.id
                      ? 'bg-sky-500/15 border-sky-500 text-white'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                  }`}
                >
                  <div className="text-xs font-semibold">{preset.label}</div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">{preset.subtitle}</div>
                </button>
              ))}
            </div>

            {organFocus === 'heart' && sex === 'male' && (
              <div className="p-3 bg-zinc-900 border border-rose-800/40 rounded-lg space-y-2">
                <p className="text-xs font-semibold text-rose-300 flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5" />
                  Heart Sub-Structure Dissection
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => onApplyHeartSubPreset('full')}
                    className="px-2.5 py-1 text-[11px] bg-zinc-950 border border-zinc-700 hover:border-sky-400 rounded-md"
                  >
                    External Chambers &amp; Vessels
                  </button>
                  <button
                    onClick={() => onApplyHeartSubPreset('valves-chambers')}
                    className="px-2.5 py-1 text-[11px] bg-zinc-950 border border-zinc-700 hover:border-sky-400 rounded-md"
                  >
                    Open Valves &amp; Papillary Muscles
                  </button>
                  <button
                    onClick={() => onApplyHeartSubPreset('coronaries')}
                    className="px-2.5 py-1 text-[11px] bg-zinc-950 border border-zinc-700 hover:border-sky-400 rounded-md"
                  >
                    Isolate Coronary Tree
                  </button>
                </div>
              </div>
            )}

            {currentOrganPreset && organFocus !== 'none' && (
              <div className="p-2.5 bg-zinc-900 border border-zinc-800 rounded-lg text-[11px] text-zinc-300 leading-relaxed">
                {currentOrganPreset.notes}
              </div>
            )}

            {organParts.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-mono text-zinc-400">
                  Sub-Structures in Focus ({organParts.length})
                </p>
                <div className="space-y-1 max-h-56 overflow-y-auto">
                  {organParts.map((part) => {
                    const isHidden = hiddenIds.has(part.id);
                    return (
                      <div
                        key={part.id}
                        className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded text-xs border ${
                          selectedEntry?.id === part.id
                            ? 'bg-sky-950/70 border-sky-500 text-sky-200'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                        }`}
                      >
                        <button
                          onClick={() => onSelectEntry(part, true)}
                          className="flex-1 text-left min-w-0 hover:text-white"
                        >
                          <span className="block truncate">{part.name}</span>
                          <span className="block text-[9px] font-mono text-zinc-500">
                            {part.mm.toFixed(1)} mm · {part.sub}
                          </span>
                        </button>
                        <button
                          onClick={() => onToggleHideStructure(part.id)}
                          className="p-1 text-zinc-400 hover:text-white shrink-0"
                          title={isHidden ? 'Show' : 'Hide to look inside'}
                        >
                          {isHidden ? <EyeOff className="w-3 h-3 text-amber-400" /> : <Scissors className="w-3 h-3" />}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* RADIOLOGY SYNC TAB */}
        {activeDrawer === 'radiology' && (
          <div className="space-y-3">
            <p className="text-xs text-zinc-300">
              Synchronized cross-sectional imaging aligned with your active 3D slicing plane. Select
              Axial, Sagittal, or Coronal in the bottom dock.
            </p>
            <RadiologySliceSync
              plane={clipPlane}
              sliceNormalized={clipOffset}
              selectedStructureName={selectedEntry?.name}
            />
            {richInfo?.linkedImageId && (
              <button
                onClick={() => onOpenImage(richInfo.linkedImageId!)}
                className="w-full px-3 py-2 bg-sky-500 hover:bg-sky-400 text-zinc-950 text-xs font-semibold rounded-lg"
              >
                Open Linked Diagnostic Plate
              </button>
            )}
          </div>
        )}

        {/* SAVE VIEW TAB */}
        {activeDrawer === 'save' && (
          <form onSubmit={onSubmitSaveView} className="space-y-3">
            <p className="text-xs text-zinc-300">
              Saves active sex ({sex}), camera position, dissection layers, hidden structures,
              explosion amount, and slice plane.
            </p>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">View Title</label>
              <input
                type="text"
                value={viewName}
                onChange={(e) => onChangeViewName(e.target.value)}
                placeholder="e.g., Female Pelvis & Uterine Vessels"
                className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Study Notes</label>
              <textarea
                rows={3}
                value={viewNotes}
                onChange={(e) => onChangeViewNotes(e.target.value)}
                placeholder="High-yield anatomical landmarks or viva notes..."
                className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:outline-none focus:border-sky-500"
              />
            </div>
            <button
              type="submit"
              className="w-full px-4 py-2 bg-sky-500 hover:bg-sky-400 text-zinc-950 text-xs font-semibold rounded-lg"
            >
              Save Model View
            </button>
          </form>
        )}
      </div>
    </aside>
  );
};
