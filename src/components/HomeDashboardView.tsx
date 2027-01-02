import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Box,
  Check,
  ChevronDown,
  FileQuestion,
  HeartPulse,
  MessageSquare,
  Microscope,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import anatomyShowcaseImg from '../assets/images/home_anatomy_showcase_1798894437959.jpg';
import { ANATOMICAL_STRUCTURES } from '../data/anatomy3dData';
import { ALL_19_SUBJECTS, ALL_STARTER_PYQS, SUBJECT_BY_ID } from '../data/pyqCatalog';
import {
  DeveloperChatMessage,
  subscribeStudentDeveloperChat,
} from '../services/developerChatService';
import {
  formatTotalHours,
  MBBS_YEARS,
  MbbsYear,
  UserProfile,
} from '../services/studyFirebaseService';
import { AnatomicalLayerId, Topic3DTarget } from '../types/medical';
import { extractStudentFirstName } from '../utils/userNameParser';
import { DeveloperChatModal } from './DeveloperChatModal';
import { UniversityPdfPortalsGrid } from './UniversityPdfPortalsGrid';
import { UpiSupportCard } from './UpiSupportCard';

type HomeNavDestination =
  | 'atlas3d'
  | 'subjects19'
  | 'competitivePyqs'
  | 'slides'
  | 'gptAstra'
  | 'codeBlue'
  | 'bioFlow'
  | 'embryology4d'
  | 'study';

interface HomeDashboardViewProps {
  userProfile: UserProfile;
  onUpdateMbbsYear: (year: MbbsYear) => Promise<void>;
  onNavigate: (view: HomeNavDestination) => void;
  onLaunch3DTarget: (target: Topic3DTarget) => void;
  onOpenPersonalAi: (initialPrompt?: string) => void;
}

interface LayerOption {
  id: 'surface' | 'muscular' | 'skeletal-vascular' | 'all';
  label: string;
  layers: AnatomicalLayerId[];
  caption: string;
}

const LAYER_OPTIONS: LayerOption[] = [
  {
    id: 'surface',
    label: 'Surface / Skin',
    layers: ['surface'],
    caption: 'Surface Envelope & External Landmarks',
  },
  {
    id: 'muscular',
    label: 'Muscular',
    layers: ['skeletal', 'surface'],
    caption: 'Musculoskeletal & Regional Attachments',
  },
  {
    id: 'skeletal-vascular',
    label: 'Skeletal & Vascular',
    layers: ['skeletal', 'cardiovascular'],
    caption: 'Skeletal Framework & Major Vessels',
  },
  {
    id: 'all',
    label: 'All Layers',
    layers: ['skeletal', 'cardiovascular', 'respiratory', 'nervous', 'digestive', 'urogenital'],
    caption: 'Full Multi-Layer Interactive Anatomy',
  },
];

function formatYearSubtitle(year: MbbsYear): string {
  if (year === '1st Year') return 'Year 1';
  if (year === '2nd Year') return 'Year 2';
  if (year === '3rd Year') return 'Year 3';
  if (year === 'Final Year') return 'Final Year';
  return 'Intern';
}

function getInitials(name?: string, email?: string): string {
  const source = (name || email || 'D').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

interface SearchHit {
  id: string;
  title: string;
  meta: string;
  kind: '3D Structure' | 'Subject' | 'PYQ' | 'Module';
  action: () => void;
}

export function HomeDashboardView({
  userProfile,
  onUpdateMbbsYear,
  onNavigate,
  onLaunch3DTarget,
  onOpenPersonalAi,
}: HomeDashboardViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedLayerId, setSelectedLayerId] = useState<LayerOption['id']>('all');
  const [yearMenuOpen, setYearMenuOpen] = useState(false);
  const [savingYear, setSavingYear] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [devChatOpen, setDevChatOpen] = useState(false);
  const [devChatMessages, setDevChatMessages] = useState<DeveloperChatMessage[]>([]);
  const [devChatLoading, setDevChatLoading] = useState(true);
  const [devChatError, setDevChatError] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDevChatLoading(true);
    setDevChatError(null);
    const unsub = subscribeStudentDeveloperChat(
      userProfile.email,
      (msgs) => {
        setDevChatMessages(msgs);
        setDevChatLoading(false);
      },
      (err) => {
        setDevChatError(err.message);
        setDevChatLoading(false);
      }
    );
    return () => unsub();
  }, [userProfile.email]);

  const unreadDeveloperReplies = useMemo(
    () =>
      devChatMessages.filter(
        (m) => m.senderRole === 'admin' && !m.seenByStudent
      ).length,
    [devChatMessages]
  );

  const firstName = extractStudentFirstName(userProfile.name, userProfile.email);
  const greetingText =
    firstName && firstName.toLowerCase() !== 'doctor'
      ? `Hello, Dr. ${firstName}`
      : 'Hello, Doctor';

  const activeLayerOption =
    LAYER_OPTIONS.find((opt) => opt.id === selectedLayerId) ?? LAYER_OPTIONS[3];

  const handleSelectYear = async (year: MbbsYear) => {
    setSavingYear(true);
    try {
      await onUpdateMbbsYear(year);
    } finally {
      setSavingYear(false);
      setYearMenuOpen(false);
    }
  };

  const handleStart3D = (layerOpt: LayerOption = activeLayerOption) => {
    onLaunch3DTarget({
      structureId: '',
      layerFocus: layerOpt.layers,
      caption: layerOpt.caption,
    });
  };

  const searchHits = useMemo<SearchHit[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: SearchHit[] = [];

    const moduleDefs: Array<{ title: string; keywords: string; meta: string; action: () => void }> = [
      { title: 'Human 3D Anatomy Atlas', keywords: '3d atlas anatomy organ layers skin muscle bone', meta: 'Interactive 3D', action: () => handleStart3D(LAYER_OPTIONS[3]) },
      { title: 'NMC Question Answer & University PDFs', keywords: 'nmc pyq question bank tnmgrmu pdf passmbbs mednotes', meta: '19 Subjects · PDFs', action: () => onNavigate('subjects19') },
      { title: 'NEET PG • INI-CET • USMLE PYQs', keywords: 'neet pg inicet usmle next competitive mcq pyq', meta: 'Exam Bank', action: () => onNavigate('competitivePyqs') },
      { title: 'Slide Identification', keywords: 'histology slide microscopy spotter pathology', meta: 'Learning Module', action: () => onNavigate('slides') },
      { title: 'GPT Astra', keywords: 'gpt astra vision bone scan video torn paper', meta: 'AI Vision', action: () => onNavigate('gptAstra') },
      { title: 'Code Blue ICU', keywords: 'icu code blue emergency simulator cardiac arrest', meta: 'Clinical Sim', action: () => onNavigate('codeBlue') },
      { title: 'Bio-Flow & Physiology', keywords: 'bioflow physiology 3d blood flow cardiac hemodynamics', meta: '3D Physiology', action: () => onNavigate('bioFlow') },
      { title: 'Embryology 4D', keywords: 'embryology development 4d fetus stage', meta: '4D Atlas', action: () => onNavigate('embryology4d') },
      { title: 'Personal AI Assistant', keywords: 'jarvis personal ai voice study assistant', meta: 'Voice & Study', action: () => onOpenPersonalAi() },
    ];

    for (const mod of moduleDefs) {
      if (mod.title.toLowerCase().includes(q) || mod.keywords.includes(q)) {
        results.push({
          id: `mod-${mod.title}`,
          title: mod.title,
          meta: mod.meta,
          kind: 'Module',
          action: mod.action,
        });
      }
    }

    for (const structure of ANATOMICAL_STRUCTURES) {
      if (
        structure.name.toLowerCase().includes(q) ||
        structure.latinName.toLowerCase().includes(q) ||
        structure.region.toLowerCase().includes(q)
      ) {
        results.push({
          id: `anat-${structure.id}`,
          title: structure.name,
          meta: `${structure.region} · ${structure.layer}`,
          kind: '3D Structure',
          action: () =>
            onLaunch3DTarget({
              structureId: structure.id,
              layerFocus: [structure.layer, 'skeletal'],
              caption: structure.name,
            }),
        });
      }
      if (results.length >= 8) break;
    }

    for (const subject of ALL_19_SUBJECTS) {
      if (subject.name.toLowerCase().includes(q)) {
        results.push({
          id: `subj-${subject.id}`,
          title: subject.name,
          meta: `${subject.yearGroup} · NMC PYQs`,
          kind: 'Subject',
          action: () => onNavigate('subjects19'),
        });
      }
      if (results.length >= 10) break;
    }

    for (const item of ALL_STARTER_PYQS) {
      if (item.question.toLowerCase().includes(q)) {
        results.push({
          id: `pyq-${item.id}`,
          title: item.question.slice(0, 88) + (item.question.length > 88 ? '…' : ''),
          meta: `${item.examCategory} · ${SUBJECT_BY_ID[item.subjectId]?.name ?? item.sourceBadge}`,
          kind: 'PYQ',
          action: () =>
            onNavigate(
              item.examCategory === 'NEET PG' ||
                item.examCategory === 'INI-CET' ||
                item.examCategory === 'USMLE'
                ? 'competitivePyqs'
                : 'subjects19'
            ),
        });
      }
      if (results.length >= 12) break;
    }

    return results.slice(0, 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchHits.length > 0) {
      searchHits[0].action();
      setSearchQuery('');
      setSearchFocused(false);
      return;
    }
    const clean = searchQuery.trim();
    if (clean) {
      onOpenPersonalAi(clean);
      setSearchQuery('');
      setSearchFocused(false);
    }
  };

  const showAvatar = Boolean(userProfile.photoURL) && !avatarFailed;

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-slate-50 text-slate-900 pb-24 md:pb-12">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 space-y-6">
        {/* 1. Personalized Student Profile Header + Global Search */}
        <section aria-label="Student Dashboard Header" className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              {showAvatar ? (
                <img
                  src={userProfile.photoURL}
                  alt={greetingText}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-12 h-12 sm:w-14 sm:h-14 rounded-full object-cover border border-slate-200 bg-white shrink-0"
                />
              ) : (
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-teal-700 text-white text-base sm:text-lg font-bold flex items-center justify-center shrink-0">
                  {getInitials(userProfile.name, userProfile.email)}
                </div>
              )}

              <div className="min-w-0 relative">
                <h1 className="text-xl sm:text-2xl md:text-[28px] font-bold tracking-tight text-slate-900 font-display truncate">
                  {greetingText}
                </h1>
                <button
                  type="button"
                  onClick={() => setYearMenuOpen((prev) => !prev)}
                  aria-expanded={yearMenuOpen}
                  aria-label="Edit MBBS year"
                  className="mt-0.5 inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-teal-800 hover:text-teal-900 transition-colors cursor-pointer"
                >
                  <span>MBBS • {formatYearSubtitle(userProfile.mbbsYear)}</span>
                  <span className="text-slate-400 text-[11px]">·</span>
                  <span className="text-slate-500 text-xs">
                    {savingYear ? 'Saving...' : 'Change'}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                </button>

                {yearMenuOpen && (
                  <div
                    role="menu"
                    className="absolute left-0 top-full mt-2 z-30 w-48 bg-white border border-slate-200 rounded-xl shadow-lg p-1.5 space-y-0.5"
                  >
                    {MBBS_YEARS.map((yr) => {
                      const active = yr === userProfile.mbbsYear;
                      return (
                        <button
                          key={yr}
                          type="button"
                          role="menuitem"
                          disabled={savingYear}
                          onClick={() => void handleSelectYear(yr)}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-teal-50 text-teal-900 font-semibold'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span>MBBS • {formatYearSubtitle(yr)}</span>
                          {active && <Check className="w-3.5 h-3.5 text-teal-700" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setDevChatOpen(true)}
                className="relative inline-flex items-center gap-1.5 min-h-[40px] px-3 sm:px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-teal-300 text-xs font-semibold text-slate-800 hover:text-teal-900 transition-colors cursor-pointer whitespace-nowrap"
              >
                <MessageSquare className="w-4 h-4 text-teal-700 shrink-0" />
                <span className="hidden sm:inline">Chat with Developer</span>
                <span className="sm:hidden">Dev Chat</span>
                {unreadDeveloperReplies > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold animate-pulse whitespace-nowrap">
                    <span>
                      {unreadDeveloperReplies}{' '}
                      {unreadDeveloperReplies === 1 ? 'New Reply' : 'New Replies'}
                    </span>
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => onNavigate('study')}
                className="hidden md:inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-teal-300 text-xs font-semibold text-slate-700 hover:text-slate-900 transition-colors shrink-0 tabular-nums cursor-pointer"
              >
                <span>{formatTotalHours(userProfile.totalStudySeconds)} hrs logged</span>
                <span className="text-slate-300">·</span>
                <span className="text-teal-700">Study Timer →</span>
              </button>
            </div>
          </div>

          {/* Global Rounded Search Bar */}
          <div className="relative">
            <form onSubmit={handleSearchSubmit} className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-slate-400" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search anatomy, PYQs, clinical topics..."
                aria-label="Search anatomy, PYQs, clinical topics"
                className="w-full h-12 pl-11 pr-10 rounded-full bg-white border border-slate-200 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-all shadow-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </form>

            {searchFocused && searchQuery.trim() && (
              <div className="absolute left-0 right-0 top-full mt-2 z-30 bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden">
                {searchHits.length > 0 ? (
                  <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                    {searchHits.map((hit) => (
                      <button
                        key={hit.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          hit.action();
                          setSearchQuery('');
                          setSearchFocused(false);
                        }}
                        className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 truncate">
                            {hit.title}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5 truncate">
                            {hit.kind} · {hit.meta}
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                ) : null}
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    const q = searchQuery.trim();
                    onOpenPersonalAi(q);
                    setSearchQuery('');
                    setSearchFocused(false);
                  }}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left bg-teal-50/70 hover:bg-teal-50 border-t border-slate-100 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-teal-900 truncate">
                    <Sparkles className="w-4 h-4 text-teal-700 shrink-0" />
                    <span className="truncate">
                      Ask Personal AI about “{searchQuery.trim()}”
                    </span>
                  </span>
                  <ArrowRight className="w-4 h-4 text-teal-700 shrink-0" />
                </button>
              </div>
            )}
          </div>
        </section>

        {/* 2. Human 3D Anatomy Showcase Card */}
        <section
          aria-label="Human 3D Anatomy Showcase"
          className="relative overflow-hidden rounded-3xl bg-slate-950 text-white border border-slate-800"
        >
          {!heroImgFailed ? (
            <img
              src={anatomyShowcaseImg}
              alt="Human 3D anatomy showing muscular, skeletal, and vascular layers"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover object-right opacity-85"
            />
          ) : (
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-br from-slate-950 via-teal-950 to-slate-900"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/78 to-slate-950/35 sm:bg-gradient-to-r sm:from-slate-950 sm:via-slate-950/82 sm:to-slate-950/20"
          />

          <div className="relative z-10 p-5 sm:p-7 md:p-8 flex flex-col justify-between min-h-[250px] sm:min-h-[270px] max-w-2xl space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-medium text-teal-300 tracking-wide">
                Interactive 3D Atlas · Explore Multiple Layers
              </p>
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight font-display text-white">
                HUMAN 3D ANATOMY
              </h2>
              <p className="text-sm text-slate-300 max-w-lg leading-relaxed">
                Dissect skin, musculature, skeleton, neurovascular pathways, and viscera with instant clinical &amp; radiology correlation.
              </p>
            </div>

            <div className="space-y-3.5">
              {/* Interactive Layer Selector Pills */}
              <div
                role="tablist"
                aria-label="Choose 3D Anatomy starting layer"
                className="flex flex-wrap gap-2"
              >
                {LAYER_OPTIONS.map((layer) => {
                  const isActive = selectedLayerId === layer.id;
                  return (
                    <button
                      key={layer.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setSelectedLayerId(layer.id)}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-teal-600 text-white border-teal-400'
                          : 'bg-slate-900/75 text-slate-200 border-white/20 hover:bg-slate-800/90 hover:text-white'
                      }`}
                    >
                      {layer.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => handleStart3D(activeLayerOption)}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-white hover:bg-teal-50 text-slate-950 text-xs sm:text-sm font-bold tracking-wide flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
              >
                <span>START INTERACTIVE 3D EXPLORATION →</span>
              </button>
            </div>
          </div>
        </section>

        {/* 3. High-Visibility Official University Question Papers (PDFs) 2x2 Grid */}
        <UniversityPdfPortalsGrid />

        {/* 4. Previous Year Questions (PYQs) 2-Column Section */}
        <section aria-label="Previous Year Questions" className="space-y-3">
          <div className="flex items-baseline justify-between gap-2 px-0.5">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 font-display tracking-tight">
              Previous Year Questions (PYQs)
            </h2>
            <span className="text-xs text-slate-500">University &amp; Competitive</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={() => onNavigate('competitivePyqs')}
              className="group text-left bg-white border border-slate-200 hover:border-teal-300 rounded-2xl p-5 flex items-start justify-between gap-4 transition-colors cursor-pointer min-h-[112px]"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center mb-2">
                  <FileQuestion className="w-5 h-5" />
                </div>
                <h3 className="text-[15px] font-bold text-slate-900 group-hover:text-teal-900">
                  NEET PG / NEXT PYQs
                </h3>
                <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                  NEET PG · INI-CET · USMLE clinical vignettes &amp; high-yield explanations
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-teal-700 shrink-0 mt-1 transition-transform group-hover:translate-x-0.5" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('subjects19')}
              className="group text-left bg-white border border-slate-200 hover:border-teal-300 rounded-2xl p-5 flex items-start justify-between gap-4 transition-colors cursor-pointer min-h-[112px]"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center mb-2">
                  <BookOpen className="w-5 h-5" />
                </div>
                <h3 className="text-[15px] font-bold text-slate-900 group-hover:text-teal-900">
                  Subject-Wise PYQs
                </h3>
                <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                  All 19 NMC subjects with structured notes, model keys &amp; AI answers
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-teal-700 shrink-0 mt-1 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        </section>

        {/* 5. Learning Modules Grid */}
        <section aria-label="Learning Modules" className="space-y-3">
          <div className="flex items-baseline justify-between gap-2 px-0.5">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 font-display tracking-tight">
              Learning Modules
            </h2>
            <span className="text-xs text-slate-500">Visual &amp; Simulation Labs</span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <button
              type="button"
              onClick={() => onNavigate('slides')}
              className="group text-left bg-white border border-slate-200 hover:border-teal-300 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3 transition-colors cursor-pointer min-h-[132px]"
            >
              <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center">
                <Microscope className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 group-hover:text-teal-900 leading-snug">
                  Slide Identification
                </h3>
                <p className="text-xs text-slate-600 leading-snug">
                  Histology atlases &amp; spotter drills
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('gptAstra')}
              className="group text-left bg-white border border-slate-200 hover:border-teal-300 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3 transition-colors cursor-pointer min-h-[132px]"
            >
              <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 group-hover:text-teal-900 leading-snug">
                  GPT Astra
                </h3>
                <p className="text-xs text-slate-600 leading-snug">
                  Vision scan &amp; clinical reasoning
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('codeBlue')}
              className="group text-left bg-white border border-slate-200 hover:border-teal-300 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3 transition-colors cursor-pointer min-h-[132px]"
            >
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center">
                <HeartPulse className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 group-hover:text-teal-900 leading-snug">
                  Code Blue ICU
                </h3>
                <p className="text-xs text-slate-600 leading-snug">
                  Live emergency ward simulator
                </p>
              </div>
            </button>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3 min-h-[132px]">
              <button
                type="button"
                onClick={() => onNavigate('bioFlow')}
                className="group text-left flex flex-col gap-3 cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                  <Activity className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-slate-900 group-hover:text-teal-900 leading-snug">
                    Bio-Flow &amp; Embryology
                  </h3>
                  <p className="text-xs text-slate-600 leading-snug">
                    3D physiology &amp; 4D development
                  </p>
                </div>
              </button>
              <div className="flex items-center gap-2 pt-1 border-t border-slate-100 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => onNavigate('bioFlow')}
                  className="text-teal-700 hover:text-teal-900 cursor-pointer"
                >
                  Bio-Flow
                </button>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('embryology4d')}
                  className="inline-flex items-center gap-1 text-teal-700 hover:text-teal-900 cursor-pointer"
                >
                  <Box className="w-3 h-3" />
                  <span>Embryology</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 6. Direct UPI Support / MedPlus Pro Payment Card */}
        <UpiSupportCard
          userId={userProfile.uid}
          studentName={userProfile.name}
          studentEmail={userProfile.email}
        />
      </div>

      {devChatOpen && (
        <DeveloperChatModal
          studentName={userProfile.name}
          studentEmail={userProfile.email}
          messages={devChatMessages}
          loading={devChatLoading}
          error={devChatError}
          onClose={() => setDevChatOpen(false)}
        />
      )}
    </div>
  );
}
