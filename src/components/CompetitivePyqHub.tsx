import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  Filter,
  GraduationCap,
  Loader2,
  PlusCircle,
  RotateCcw,
  Search,
  Stethoscope,
  XCircle,
} from 'lucide-react';
import {
  getStarterCompetitivePyqs,
  getSubjectsForYear,
  MBBS_YEAR_GROUPS,
  SUBJECT_BY_ID,
  TOPIC_BY_ID,
} from '../data/pyqCatalog';
import {
  CompetitiveBatchExamScope,
  fetchAllCompetitiveYearPyqs,
  generateCompetitivePyqBatch,
  getInstantCompetitiveYearCachedExtras,
  mergePyqLists,
} from '../services/pyqBankService';
import {
  EXAM_YEAR_BOUNDS,
  PyqExamCategory,
  UnifiedPyqItem,
} from '../types/pyqBank';

type CompetitiveExamFilter = CompetitiveBatchExamScope;

const PAGE_SIZE = 20;

const SOURCE_BADGE_STYLES: Record<PyqExamCategory, string> = {
  University: 'bg-amber-50 text-amber-900 border-amber-200',
  'NEET PG': 'bg-teal-50 text-teal-900 border-teal-200',
  'INI-CET': 'bg-indigo-50 text-indigo-900 border-indigo-200',
  USMLE: 'bg-sky-50 text-sky-900 border-sky-200',
};

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

function getDisplayBadge(item: UnifiedPyqItem): string {
  if (!item.year) return item.sourceBadge;
  if (item.sourceBadge.includes(String(item.year))) {
    return item.sourceBadge;
  }
  return `${item.sourceBadge} · ${item.year}`;
}

function getValidYearBounds(exam: CompetitiveExamFilter): { min: number; max: number } {
  if (exam === 'NEET PG') return EXAM_YEAR_BOUNDS['NEET PG'];
  if (exam === 'INI-CET') return EXAM_YEAR_BOUNDS['INI-CET'];
  if (exam === 'USMLE') return EXAM_YEAR_BOUNDS.USMLE;
  return { min: 1992, max: 2025 };
}

function isItemWithinExamBounds(item: UnifiedPyqItem): boolean {
  if (item.examCategory === 'University') return false;
  if (typeof item.year !== 'number') return true;
  const bounds = EXAM_YEAR_BOUNDS[item.examCategory];
  return item.year >= bounds.min && item.year <= bounds.max;
}

export function CompetitivePyqHub() {
  const [hubExamFilter, setHubExamFilter] = useState<CompetitiveExamFilter>('All');
  const [hubSubjectFilter, setHubSubjectFilter] = useState<string>('ALL');
  const [hubTopicFilter, setHubTopicFilter] = useState<string>('ALL');
  const [hubYearFilter, setHubYearFilter] = useState<string>('ALL');
  const [hubSearch, setHubSearch] = useState('');

  const [mcqAnswers, setMcqAnswers] = useState<Record<string, number>>({});
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [showAllAnswers, setShowAllAnswers] = useState(false);

  const [hubExtras, setHubExtras] = useState<UnifiedPyqItem[]>(() =>
    getInstantCompetitiveYearCachedExtras()
  );
  const [firestoreHydrated, setFirestoreHydrated] = useState(false);
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  const [isGeneratingBatch, setIsGeneratingBatch] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const autoToppedScopesRef = useRef<Set<string>>(new Set());
  const lastAutoGenTimestampRef = useRef<number>(0);

  // Hydrate full Firestore question bank (competitive_year_pyqs + topic_pyqs) on mount
  useEffect(() => {
    let active = true;
    void fetchAllCompetitiveYearPyqs()
      .then((extras) => {
        if (!active) return;
        if (extras.length > 0) {
          setHubExtras((prev) => mergePyqLists(prev, extras));
        }
      })
      .finally(() => {
        if (active) setFirestoreHydrated(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Available topics for selected subject
  const availableTopics = useMemo(() => {
    if (hubSubjectFilter === 'ALL') return [];
    return SUBJECT_BY_ID[hubSubjectFilter]?.topics ?? [];
  }, [hubSubjectFilter]);

  // Keep year filter strictly valid when switching exams
  const validYearBounds = useMemo(
    () => getValidYearBounds(hubExamFilter),
    [hubExamFilter]
  );

  useEffect(() => {
    if (hubYearFilter === 'ALL') return;
    const yr = Number(hubYearFilter);
    if (!Number.isFinite(yr) || yr < validYearBounds.min || yr > validYearBounds.max) {
      setHubYearFilter('ALL');
    }
  }, [hubYearFilter, validYearBounds]);

  // Reset visible pagination window and clear error on filter changes
  const activeScopeKey = `${hubExamFilter}|${hubSubjectFilter}|${hubTopicFilter}|${hubYearFilter}`;
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
    setBatchError(null);
  }, [activeScopeKey, hubSearch]);

  // Unified Competitive Bank (NEET PG 2013-2025 + INI-CET 2020-2025 + USMLE 1992-2025)
  const allCompetitivePyqs = useMemo(() => {
    const starter = getStarterCompetitivePyqs();
    const competitiveExtras = hubExtras.filter(
      (q) =>
        q.examCategory === 'NEET PG' ||
        q.examCategory === 'INI-CET' ||
        q.examCategory === 'USMLE'
    );
    return mergePyqLists(starter, competitiveExtras).filter(isItemWithinExamBounds);
  }, [hubExtras]);

  const hubExamCounts = useMemo(() => {
    const scoped = allCompetitivePyqs.filter((q) => {
      if (hubSubjectFilter !== 'ALL' && q.subjectId !== hubSubjectFilter) return false;
      if (hubTopicFilter !== 'ALL' && q.topicId !== hubTopicFilter) return false;
      return true;
    });

    const counts: Record<CompetitiveExamFilter, number> = {
      All: scoped.length,
      'NEET PG': 0,
      'INI-CET': 0,
      USMLE: 0,
    };
    for (const q of scoped) {
      if (
        q.examCategory === 'NEET PG' ||
        q.examCategory === 'INI-CET' ||
        q.examCategory === 'USMLE'
      ) {
        counts[q.examCategory] += 1;
      }
    }
    return counts;
  }, [allCompetitivePyqs, hubSubjectFilter, hubTopicFilter]);

  // Count questions per year for the active exam + subject + topic scope
  const yearOptionStats = useMemo(() => {
    const countsByYear: Record<number, number> = {};
    for (const q of allCompetitivePyqs) {
      if (hubExamFilter !== 'All' && q.examCategory !== hubExamFilter) continue;
      if (hubSubjectFilter !== 'ALL' && q.subjectId !== hubSubjectFilter) continue;
      if (hubTopicFilter !== 'ALL' && q.topicId !== hubTopicFilter) continue;
      if (typeof q.year === 'number') {
        countsByYear[q.year] = (countsByYear[q.year] || 0) + 1;
      }
    }
    const years: { year: number; count: number }[] = [];
    for (let y = validYearBounds.max; y >= validYearBounds.min; y -= 1) {
      years.push({ year: y, count: countsByYear[y] ?? 0 });
    }
    return years;
  }, [
    allCompetitivePyqs,
    hubExamFilter,
    hubSubjectFilter,
    hubTopicFilter,
    validYearBounds,
  ]);

  const filteredCompetitivePyqs = useMemo(() => {
    const kw = hubSearch.trim().toLowerCase();
    const targetYear = hubYearFilter === 'ALL' ? null : Number(hubYearFilter);

    return allCompetitivePyqs.filter((q) => {
      if (hubSubjectFilter !== 'ALL' && q.subjectId !== hubSubjectFilter) {
        return false;
      }
      if (hubTopicFilter !== 'ALL' && q.topicId !== hubTopicFilter) {
        return false;
      }
      if (hubExamFilter !== 'All' && q.examCategory !== hubExamFilter) {
        return false;
      }
      if (targetYear !== null && q.year !== targetYear) {
        return false;
      }
      if (kw) {
        const subjName = SUBJECT_BY_ID[q.subjectId]?.name.toLowerCase() ?? '';
        const topName = TOPIC_BY_ID[q.topicId]?.title.toLowerCase() ?? '';
        return (
          q.question.toLowerCase().includes(kw) ||
          q.explanation.toLowerCase().includes(kw) ||
          q.sourceBadge.toLowerCase().includes(kw) ||
          subjName.includes(kw) ||
          topName.includes(kw)
        );
      }
      return true;
    });
  }, [
    allCompetitivePyqs,
    hubSubjectFilter,
    hubTopicFilter,
    hubExamFilter,
    hubYearFilter,
    hubSearch,
  ]);

  const visiblePyqs = useMemo(
    () => filteredCompetitivePyqs.slice(0, visibleCount),
    [filteredCompetitivePyqs, visibleCount]
  );

  // Ref holding latest values for stable IntersectionObserver callback
  const latestStateRef = useRef({
    filteredLength: 0,
    visibleCount: PAGE_SIZE,
    allQuestions: allCompetitivePyqs,
    hubExamFilter,
    hubSubjectFilter,
    hubTopicFilter,
    hubYearFilter,
    hubSearch,
    isGeneratingBatch: false,
    batchError: null as string | null,
  });

  latestStateRef.current = {
    filteredLength: filteredCompetitivePyqs.length,
    visibleCount,
    allQuestions: allCompetitivePyqs,
    hubExamFilter,
    hubSubjectFilter,
    hubTopicFilter,
    hubYearFilter,
    hubSearch,
    isGeneratingBatch,
    batchError,
  };

  const generateNextBatch = useCallback(async (isManualRetry = false) => {
    const snap = latestStateRef.current;
    if (snap.isGeneratingBatch) return;
    if (!isManualRetry && snap.batchError) return;

    const now = Date.now();
    if (!isManualRetry && now - lastAutoGenTimestampRef.current < 1200) {
      return;
    }
    lastAutoGenTimestampRef.current = now;

    setIsGeneratingBatch(true);
    setBatchError(null);

    try {
      const targetYear =
        snap.hubYearFilter === 'ALL' ? null : Number(snap.hubYearFilter);
      const result = await generateCompetitivePyqBatch({
        examFilter: snap.hubExamFilter,
        subjectId: snap.hubSubjectFilter,
        topicId: snap.hubTopicFilter,
        yearFilter: targetYear,
        existingQuestions: snap.allQuestions,
        batchSize: PAGE_SIZE,
      });

      if (result.allCachedExtras.length > 0) {
        setHubExtras((prev) => mergePyqLists(prev, result.allCachedExtras));
      }

      if (result.added.length > 0) {
        setVisibleCount((prev) => prev + Math.max(PAGE_SIZE, result.added.length));
      } else if (result.error) {
        setBatchError(result.error);
      }
    } catch (err) {
      setBatchError(
        err instanceof Error ? err.message : 'Could not load additional PYQs right now.'
      );
    } finally {
      setIsGeneratingBatch(false);
    }
  }, []);

  // Automatically top up when a selected filter scope has fewer than 20 questions
  useEffect(() => {
    if (!firestoreHydrated) return;
    if (hubSearch.trim()) return;
    if (isGeneratingBatch || batchError) return;

    const isFiltered =
      hubExamFilter !== 'All' ||
      hubSubjectFilter !== 'ALL' ||
      hubTopicFilter !== 'ALL' ||
      hubYearFilter !== 'ALL';

    if (
      (isFiltered || filteredCompetitivePyqs.length < PAGE_SIZE) &&
      filteredCompetitivePyqs.length < PAGE_SIZE &&
      !autoToppedScopesRef.current.has(activeScopeKey)
    ) {
      autoToppedScopesRef.current.add(activeScopeKey);
      void generateNextBatch(false);
    }
  }, [
    firestoreHydrated,
    activeScopeKey,
    hubExamFilter,
    hubSubjectFilter,
    hubTopicFilter,
    hubYearFilter,
    hubSearch,
    filteredCompetitivePyqs.length,
    isGeneratingBatch,
    batchError,
    generateNextBatch,
  ]);

  // Endless Scroll Observer: append next 20 saved Qs, or auto-generate 20 fresh Qs at the bottom
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry?.isIntersecting) return;

        const snap = latestStateRef.current;
        if (snap.visibleCount < snap.filteredLength) {
          setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, snap.filteredLength));
          return;
        }

        if (!snap.hubSearch.trim() && !snap.isGeneratingBatch && !snap.batchError) {
          void generateNextBatch(false);
        }
      },
      { rootMargin: '420px 0px', threshold: 0.01 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [generateNextBatch, filteredCompetitivePyqs.length, visibleCount]);

  const handleSelectOption = (questionId: string, optionIndex: number) => {
    setMcqAnswers((prev) => ({ ...prev, [questionId]: optionIndex }));
  };

  const handleToggleReveal = (questionId: string) => {
    setRevealedIds((prev) => ({
      ...prev,
      [questionId]: !(prev[questionId] || showAllAnswers),
    }));
  };

  const handleResetProgress = () => {
    setMcqAnswers({});
    setRevealedIds({});
    setShowAllAnswers(false);
  };

  const solvedCount = Object.keys(mcqAnswers).length;
  const correctCount = useMemo(() => {
    const lookup = new Map<string, UnifiedPyqItem>();
    for (const q of allCompetitivePyqs) lookup.set(q.id, q);
    let score = 0;
    for (const [qId, picked] of Object.entries(mcqAnswers)) {
      const item = lookup.get(qId);
      if (item && item.correctIndex === picked) {
        score += 1;
      }
    }
    return score;
  }, [mcqAnswers, allCompetitivePyqs]);

  return (
    <section
      aria-label="NEET PG • INI-CET • USMLE Endless PYQ Bank"
      className="min-h-[calc(100vh-4rem)] bg-slate-50 text-slate-900"
    >
      {/* Top Header */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800">
              <GraduationCap className="w-4 h-4" />
              <span>Endless Competitive Entrance &amp; Licensing Vignette Bank</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 font-display tracking-tight">
              NEET PG · INI-CET · USMLE
            </h1>
            <p className="text-xs sm:text-sm text-slate-600">
              Scroll seamlessly through clinical vignette PYQs across all 19 MBBS subjects — USMLE (1992–2025) · NEET PG (2013–2025) · INI-CET (2020–2025).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Live Bank Total Counter Badge */}
            <div
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-50 border border-teal-200 text-xs font-semibold text-teal-900 font-mono tabular-nums whitespace-nowrap shrink-0"
              aria-live="polite"
            >
              <Database className="w-3.5 h-3.5 text-teal-700 shrink-0" />
              <span>{allCompetitivePyqs.length.toLocaleString()}+ PYQs Available</span>
            </div>

            {solvedCount > 0 && (
              <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold text-slate-700 tabular-nums bg-slate-100 border border-slate-200 px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0">
                <span>
                  Score: {correctCount}/{solvedCount}
                </span>
                <button
                  type="button"
                  onClick={handleResetProgress}
                  title="Reset solved answers"
                  className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-white transition-colors"
                  aria-label="Reset solved answers"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowAllAnswers((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                showAllAnswers
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {showAllAnswers ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Hide All Answers</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Reveal All Answers</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Top Filter Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          {/* Exam Filter Buttons with Exact Year Ranges */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'All', label: 'All Exams', span: '1992–2025' },
                  { id: 'NEET PG', label: 'NEET PG', span: '2013–2025' },
                  { id: 'INI-CET', label: 'INI-CET', span: '2020–2025' },
                  { id: 'USMLE', label: 'USMLE', span: '1992–2025' },
                ] as const
              ).map((tab) => {
                const active = hubExamFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setHubExamFilter(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`text-[11px] font-normal ${
                        active ? 'text-teal-100' : 'text-slate-500'
                      }`}
                    >
                      ({tab.span})
                    </span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        active ? 'text-white' : 'text-slate-600'
                      }`}
                    >
                      {hubExamCounts[tab.id].toLocaleString()}
                    </span>
                  </button>
                );
              })}
            </div>

            <span className="text-xs font-mono text-slate-500 tabular-nums">
              Showing {visiblePyqs.length.toLocaleString()} of{' '}
              {filteredCompetitivePyqs.length.toLocaleString()} matching
            </span>
          </div>

          {/* Search, Subject, Topic, and Dynamic Year Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
            {/* Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={hubSearch}
                onChange={(e) => setHubSearch(e.target.value)}
                placeholder="Search clinical vignettes..."
                aria-label="Search NEET PG, INI-CET, and USMLE questions"
                className="w-full pl-8 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700 focus:bg-white"
              />
            </div>

            {/* Subject Filter across all 19 subjects */}
            <div className="flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <select
                value={hubSubjectFilter}
                onChange={(e) => {
                  setHubSubjectFilter(e.target.value);
                  setHubTopicFilter('ALL');
                }}
                aria-label="Filter by subject across all 19 subjects"
                className="w-full px-3 py-2 text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              >
                <option value="ALL">All 19 Subjects</option>
                {MBBS_YEAR_GROUPS.map((yr) => (
                  <optgroup key={yr} label={yr}>
                    {getSubjectsForYear(yr).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            {/* Topic Filter */}
            <select
              value={hubTopicFilter}
              onChange={(e) => setHubTopicFilter(e.target.value)}
              disabled={hubSubjectFilter === 'ALL'}
              aria-label="Filter by topic"
              className="w-full px-3 py-2 text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700 disabled:opacity-60"
            >
              <option value="ALL">
                {hubSubjectFilter === 'ALL'
                  ? 'Select Subject for Topics'
                  : 'All Subject Topics'}
              </option>
              {availableTopics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>

            {/* Year Filter strictly bounded to active exam */}
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <select
                value={hubYearFilter}
                onChange={(e) => setHubYearFilter(e.target.value)}
                aria-label="Filter by exam year"
                className="w-full px-3 py-2 text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              >
                <option value="ALL">
                  All Years ({validYearBounds.min}–{validYearBounds.max})
                </option>
                {yearOptionStats.map(({ year, count }) => (
                  <option key={year} value={String(year)}>
                    {year}
                    {count > 0 ? ` (${count} Qs)` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Questions Feed */}
        {visiblePyqs.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
            {isGeneratingBatch ? (
              <>
                <Loader2 className="w-6 h-6 text-teal-700 mx-auto animate-spin" />
                <p className="text-sm font-medium text-slate-800">
                  Generating 20 fresh clinical vignette PYQs for this filter...
                </p>
              </>
            ) : (
              <>
                <Stethoscope className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-sm font-medium text-slate-700">
                  {batchError ||
                    'No saved vignettes match this exact filter yet.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {!hubSearch.trim() && (
                    <button
                      type="button"
                      onClick={() => void generateNextBatch(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white transition-colors whitespace-nowrap shrink-0"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>Generate 20 PYQs Now</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setHubExamFilter('All');
                      setHubSubjectFilter('ALL');
                      setHubTopicFilter('ALL');
                      setHubYearFilter('ALL');
                      setHubSearch('');
                    }}
                    className="px-3 py-2 text-xs font-semibold text-slate-700 hover:text-slate-900 underline whitespace-nowrap shrink-0"
                  >
                    Reset Filters
                  </button>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {visiblePyqs.map((item, idx) => {
              const subject = SUBJECT_BY_ID[item.subjectId];
              const topic = TOPIC_BY_ID[item.topicId];
              const selectedOption = mcqAnswers[item.id];
              const isRevealed = Boolean(revealedIds[item.id] || showAllAnswers);
              const hasAnsweredMcq = typeof selectedOption === 'number';
              const showSolution = isRevealed || hasAnsweredMcq;
              const badgeClass =
                SOURCE_BADGE_STYLES[item.examCategory] ??
                'bg-slate-100 text-slate-800 border-slate-200';

              return (
                <article
                  key={item.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
                >
                  {/* Meta Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-600 tabular-nums">
                        Q{String(idx + 1).padStart(2, '0')}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border whitespace-nowrap ${badgeClass}`}
                      >
                        {getDisplayBadge(item)}
                      </span>
                      {item.highYieldTag && (
                        <>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="font-medium text-slate-600">
                            {item.highYieldTag}
                          </span>
                        </>
                      )}
                    </div>

                    {subject && topic && (
                      <div className="text-xs text-slate-500">
                        <span className="font-semibold text-slate-700">{subject.name}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{topic.title}</span>
                      </div>
                    )}
                  </div>

                  {/* Question Stem */}
                  <p className="text-[15px] leading-relaxed font-medium text-slate-900">
                    {item.question}
                  </p>

                  {/* 4 Options */}
                  {item.options && item.options.length === 4 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {item.options.map((opt, optIdx) => {
                        const isPicked = selectedOption === optIdx;
                        const isCorrect = item.correctIndex === optIdx;

                        let optionClasses =
                          'border-slate-200 bg-slate-50/70 hover:bg-slate-100/80 hover:border-slate-300 text-slate-800';
                        if (showSolution) {
                          if (isCorrect) {
                            optionClasses =
                              'border-emerald-400 bg-emerald-50/90 text-emerald-950 font-medium';
                          } else if (isPicked) {
                            optionClasses = 'border-rose-300 bg-rose-50 text-rose-950';
                          } else {
                            optionClasses =
                              'border-slate-200 bg-white text-slate-500 opacity-80';
                          }
                        }

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            onClick={() => handleSelectOption(item.id, optIdx)}
                            className={`w-full min-h-[44px] text-left px-3.5 py-2.5 rounded-lg border text-xs sm:text-[13px] transition-colors flex items-start justify-between gap-2.5 focus-visible:outline-2 focus-visible:outline-teal-700 ${optionClasses}`}
                          >
                            <span className="flex items-start gap-2.5 min-w-0">
                              <span className="font-mono font-bold text-slate-500 shrink-0 mt-0.5">
                                {OPTION_LETTERS[optIdx]}.
                              </span>
                              <span className="leading-snug">{opt}</span>
                            </span>
                            {showSolution && isCorrect && (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            )}
                            {showSolution && isPicked && !isCorrect && (
                              <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Reveal & Status */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleToggleReveal(item.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
                    >
                      {showSolution ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Hide Explanation</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>Show Answer &amp; Pearl</span>
                        </>
                      )}
                    </button>

                    {hasAnsweredMcq && typeof item.correctIndex === 'number' && (
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold ${
                          selectedOption === item.correctIndex
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {selectedOption === item.correctIndex ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Correct Answer</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3.5 h-3.5" />
                            <span>
                              Correct Option: {OPTION_LETTERS[item.correctIndex]}
                            </span>
                          </>
                        )}
                      </span>
                    )}
                  </div>

                  {/* Explanation */}
                  {showSolution && item.explanation && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1 text-xs sm:text-[13px] leading-relaxed">
                      <div className="font-semibold text-teal-900">
                        High-Yield Explanation
                      </div>
                      <p className="text-slate-700">{item.explanation}</p>
                    </div>
                  )}
                </article>
              );
            })}

            {/* Endless Scroll Sentinel & Bottom Loader */}
            <div
              ref={sentinelRef}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row items-center justify-between gap-3"
            >
              {isGeneratingBatch ? (
                <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium text-teal-800">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>
                    Generating 20 fresh clinical vignette PYQs and saving to bank...
                  </span>
                </div>
              ) : batchError ? (
                <div className="text-xs sm:text-sm text-rose-700 font-medium">
                  {batchError}
                </div>
              ) : visibleCount < filteredCompetitivePyqs.length ? (
                <div className="text-xs sm:text-sm text-slate-600 font-mono tabular-nums">
                  Scroll down to load next 20 saved PYQs (
                  {(filteredCompetitivePyqs.length - visibleCount).toLocaleString()} more
                  ready)
                </div>
              ) : (
                <div className="text-xs sm:text-sm text-slate-600">
                  {hubSearch.trim()
                    ? 'Clear search to continue generating endless PYQs.'
                    : 'Scroll down or tap to append 20 fresh PYQs to the endless bank.'}
                </div>
              )}

              {!hubSearch.trim() && (
                <button
                  type="button"
                  disabled={isGeneratingBatch}
                  onClick={() => {
                    if (visibleCount < filteredCompetitivePyqs.length) {
                      setVisibleCount((prev) =>
                        Math.min(prev + PAGE_SIZE, filteredCompetitivePyqs.length)
                      );
                    } else {
                      void generateNextBatch(true);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {isGeneratingBatch ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Loading 20...</span>
                    </>
                  ) : visibleCount < filteredCompetitivePyqs.length ? (
                    <>
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>Show Next 20 PYQs</span>
                    </>
                  ) : (
                    <>
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>Load 20 More PYQs</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
