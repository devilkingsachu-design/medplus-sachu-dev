import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  Filter,
  GraduationCap,
  Layers,
  RotateCcw,
  Search,
  Stethoscope,
  XCircle,
} from 'lucide-react';
import {
  ALL_19_SUBJECTS,
  getStarterCompetitivePyqs,
  getSubjectsForYear,
  MBBS_YEAR_GROUPS,
  SUBJECT_BY_ID,
  TOPIC_BY_ID,
} from '../data/pyqCatalog';
import {
  fetchAllFirestoreCachedExtras,
  getInstantLocalCachedExtras,
  getInstantTopicPyqs,
  mergePyqLists,
  silentlyEnsureTopicPyqs,
} from '../services/pyqBankService';
import { MbbsYearGroup, PyqExamCategory, UnifiedPyqItem } from '../types/pyqBank';

type BankMode = 'by_topic' | 'competitive_hub';
type TopicSourceFilter = 'All' | PyqExamCategory;
type CompetitiveExamFilter = 'All' | 'NEET PG' | 'INI-CET' | 'USMLE';

const SOURCE_BADGE_STYLES: Record<PyqExamCategory, string> = {
  University: 'bg-amber-50 text-amber-900 border-amber-200',
  'NEET PG': 'bg-teal-50 text-teal-900 border-teal-200',
  'INI-CET': 'bg-indigo-50 text-indigo-900 border-indigo-200',
  USMLE: 'bg-sky-50 text-sky-900 border-sky-200',
};

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

interface PyqCardProps {
  item: UnifiedPyqItem;
  index: number;
  selectedOption: number | undefined;
  isRevealed: boolean;
  showContextBreadcrumbs?: boolean;
  onSelectOption: (questionId: string, optionIndex: number) => void;
  onToggleReveal: (questionId: string) => void;
}

function PyqQuestionCard({
  item,
  index,
  selectedOption,
  isRevealed,
  showContextBreadcrumbs = false,
  onSelectOption,
  onToggleReveal,
}: PyqCardProps) {
  const subject = SUBJECT_BY_ID[item.subjectId];
  const topic = TOPIC_BY_ID[item.topicId];
  const badgeClass =
    SOURCE_BADGE_STYLES[item.examCategory] ?? 'bg-slate-100 text-slate-800 border-slate-200';
  const hasAnsweredMcq = item.format === 'mcq' && typeof selectedOption === 'number';
  const showSolution = isRevealed || hasAnsweredMcq;

  return (
    <article className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
      {/* Top Meta Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-mono font-semibold text-slate-500 tabular-nums">
            Q{String(index + 1).padStart(2, '0')}
          </span>
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${badgeClass}`}
          >
            {item.sourceBadge}
          </span>
          <span className="text-xs text-slate-500">
            {item.format === 'theory' ? 'University Theory PYQ' : 'Clinical Vignette MCQ'}
          </span>
          {item.highYieldTag && (
            <>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="text-xs font-medium text-slate-600">{item.highYieldTag}</span>
            </>
          )}
        </div>

        {showContextBreadcrumbs && subject && topic && (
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

      {/* MCQ Options */}
      {item.format === 'mcq' && item.options && item.options.length === 4 && (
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
                optionClasses = 'border-slate-200 bg-white text-slate-500 opacity-80';
              }
            }

            return (
              <button
                key={optIdx}
                type="button"
                onClick={() => onSelectOption(item.id, optIdx)}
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

      {/* Action Row for Reveal / Status */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={() => onToggleReveal(item.id)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
        >
          {showSolution ? (
            <>
              <EyeOff className="w-3.5 h-3.5" />
              <span>
                {item.format === 'theory' ? 'Hide Model Answer' : 'Hide Explanation'}
              </span>
            </>
          ) : (
            <>
              <Eye className="w-3.5 h-3.5" />
              <span>
                {item.format === 'theory' ? 'Show Model Answer' : 'Show Answer & Pearl'}
              </span>
            </>
          )}
        </button>

        {hasAnsweredMcq && typeof item.correctIndex === 'number' && (
          <span
            className={`inline-flex items-center gap-1 text-xs font-semibold ${
              selectedOption === item.correctIndex ? 'text-emerald-700' : 'text-rose-700'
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
                <span>Correct Option: {OPTION_LETTERS[item.correctIndex]}</span>
              </>
            )}
          </span>
        )}
      </div>

      {/* Revealed Answer & High-Yield Explanation */}
      {showSolution && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-xs sm:text-[13px] leading-relaxed">
          {item.format === 'theory' && item.modelAnswer && (
            <div className="space-y-1">
              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                <span>Structured University Key Points</span>
              </div>
              <div className="text-slate-800 whitespace-pre-line">{item.modelAnswer}</div>
            </div>
          )}

          {item.explanation && (
            <div className="space-y-1">
              <div className="font-semibold text-teal-900">
                {item.format === 'theory' ? 'Examiner Pearl' : 'High-Yield Explanation'}
              </div>
              <p className="text-slate-700">{item.explanation}</p>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

export function Subjects19PyqBank() {
  const [mode, setMode] = useState<BankMode>('by_topic');

  // Mode 1: By Topic (Year -> Subject -> Topic)
  const [selectedYear, setSelectedYear] = useState<MbbsYearGroup>('1st Year');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    ALL_19_SUBJECTS[0].id
  );
  const [selectedTopicId, setSelectedTopicId] = useState<string>(
    ALL_19_SUBJECTS[0].topics[0].id
  );
  const [topicFilter, setTopicFilter] = useState<TopicSourceFilter>('All');
  const [topicSearch, setTopicSearch] = useState('');

  // Mode 2: Competitive Hub (NEET PG • INI-CET • USMLE)
  const [hubExamFilter, setHubExamFilter] = useState<CompetitiveExamFilter>('All');
  const [hubSubjectFilter, setHubSubjectFilter] = useState<string>('ALL');
  const [hubSearch, setHubSearch] = useState('');

  // Interactive practice state
  const [mcqAnswers, setMcqAnswers] = useState<Record<string, number>>({});
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [showAllAnswers, setShowAllAnswers] = useState(false);

  // Instant topic PYQs + silent Firestore/Gemini expansion state
  const [topicPyqs, setTopicPyqs] = useState<UnifiedPyqItem[]>(() =>
    getInstantTopicPyqs(ALL_19_SUBJECTS[0].topics[0].id)
  );
  const [hubExtras, setHubExtras] = useState<UnifiedPyqItem[]>(() =>
    getInstantLocalCachedExtras()
  );

  // Sync instant topic PYQs immediately on topic change, then silently check Firestore/Gemini
  useEffect(() => {
    let active = true;
    const instant = getInstantTopicPyqs(selectedTopicId);
    setTopicPyqs(instant);
    setTopicFilter('All');

    void silentlyEnsureTopicPyqs(selectedTopicId).then((updated) => {
      if (!active) return;
      if (updated.length > instant.length) {
        setTopicPyqs(updated);
        setHubExtras(getInstantLocalCachedExtras());
      }
    });

    return () => {
      active = false;
    };
  }, [selectedTopicId]);

  // Hydrate Mode 2 with any Firestore cached questions across topics silently
  useEffect(() => {
    let active = true;
    void fetchAllFirestoreCachedExtras().then((extras) => {
      if (active && extras.length > 0) {
        setHubExtras(extras);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const yearSubjects = useMemo(
    () => getSubjectsForYear(selectedYear),
    [selectedYear]
  );

  const currentSubject = useMemo(
    () =>
      yearSubjects.find((s) => s.id === selectedSubjectId) ??
      yearSubjects[0] ??
      ALL_19_SUBJECTS[0],
    [yearSubjects, selectedSubjectId]
  );

  const currentTopic = useMemo(
    () =>
      currentSubject.topics.find((t) => t.id === selectedTopicId) ??
      currentSubject.topics[0],
    [currentSubject, selectedTopicId]
  );

  // Quick topic search across all 19 subjects (when user types in sidebar search)
  const globalTopicSearchHits = useMemo(() => {
    const q = topicSearch.trim().toLowerCase();
    if (!q) return [];
    const hits: {
      yearGroup: MbbsYearGroup;
      subjectId: string;
      subjectName: string;
      topicId: string;
      topicTitle: string;
    }[] = [];
    for (const subj of ALL_19_SUBJECTS) {
      for (const top of subj.topics) {
        if (
          top.title.toLowerCase().includes(q) ||
          subj.name.toLowerCase().includes(q) ||
          top.highYieldSummary.toLowerCase().includes(q)
        ) {
          hits.push({
            yearGroup: subj.yearGroup,
            subjectId: subj.id,
            subjectName: subj.name,
            topicId: top.id,
            topicTitle: top.title,
          });
        }
      }
    }
    return hits;
  }, [topicSearch]);

  const handleSelectYear = (year: MbbsYearGroup) => {
    setSelectedYear(year);
    const subjs = getSubjectsForYear(year);
    const firstSubj = subjs[0];
    if (firstSubj) {
      setSelectedSubjectId(firstSubj.id);
      if (firstSubj.topics[0]) {
        setSelectedTopicId(firstSubj.topics[0].id);
      }
    }
  };

  const handleSelectSubject = (subjectId: string) => {
    const subj = SUBJECT_BY_ID[subjectId];
    if (!subj) return;
    setSelectedYear(subj.yearGroup);
    setSelectedSubjectId(subj.id);
    if (subj.topics[0]) {
      setSelectedTopicId(subj.topics[0].id);
    }
  };

  const handleSelectTopicFromSearch = (hit: {
    yearGroup: MbbsYearGroup;
    subjectId: string;
    topicId: string;
  }) => {
    setSelectedYear(hit.yearGroup);
    setSelectedSubjectId(hit.subjectId);
    setSelectedTopicId(hit.topicId);
    setTopicSearch('');
  };

  // Counts per source badge for Mode 1 quick filter pills
  const topicFilterCounts = useMemo(() => {
    const counts: Record<TopicSourceFilter, number> = {
      All: topicPyqs.length,
      University: 0,
      'NEET PG': 0,
      'INI-CET': 0,
      USMLE: 0,
    };
    for (const q of topicPyqs) {
      counts[q.examCategory] = (counts[q.examCategory] || 0) + 1;
    }
    return counts;
  }, [topicPyqs]);

  const filteredTopicPyqs = useMemo(() => {
    if (topicFilter === 'All') return topicPyqs;
    return topicPyqs.filter((q) => q.examCategory === topicFilter);
  }, [topicPyqs, topicFilter]);

  // Mode 2 Unified Competitive Bank (NEET PG + INI-CET + USMLE)
  const allCompetitivePyqs = useMemo(() => {
    const starter = getStarterCompetitivePyqs();
    const competitiveExtras = hubExtras.filter(
      (q) =>
        q.examCategory === 'NEET PG' ||
        q.examCategory === 'INI-CET' ||
        q.examCategory === 'USMLE'
    );
    return mergePyqLists(starter, competitiveExtras);
  }, [hubExtras]);

  const hubExamCounts = useMemo(() => {
    const subjectScoped =
      hubSubjectFilter === 'ALL'
        ? allCompetitivePyqs
        : allCompetitivePyqs.filter((q) => q.subjectId === hubSubjectFilter);

    const counts: Record<CompetitiveExamFilter, number> = {
      All: subjectScoped.length,
      'NEET PG': 0,
      'INI-CET': 0,
      USMLE: 0,
    };
    for (const q of subjectScoped) {
      if (q.examCategory === 'NEET PG' || q.examCategory === 'INI-CET' || q.examCategory === 'USMLE') {
        counts[q.examCategory] += 1;
      }
    }
    return counts;
  }, [allCompetitivePyqs, hubSubjectFilter]);

  const filteredCompetitivePyqs = useMemo(() => {
    const kw = hubSearch.trim().toLowerCase();
    return allCompetitivePyqs.filter((q) => {
      if (hubSubjectFilter !== 'ALL' && q.subjectId !== hubSubjectFilter) {
        return false;
      }
      if (hubExamFilter !== 'All' && q.examCategory !== hubExamFilter) {
        return false;
      }
      if (kw) {
        const subjName = SUBJECT_BY_ID[q.subjectId]?.name.toLowerCase() ?? '';
        const topName = TOPIC_BY_ID[q.topicId]?.title.toLowerCase() ?? '';
        return (
          q.question.toLowerCase().includes(kw) ||
          q.explanation.toLowerCase().includes(kw) ||
          subjName.includes(kw) ||
          topName.includes(kw)
        );
      }
      return true;
    });
  }, [allCompetitivePyqs, hubSubjectFilter, hubExamFilter, hubSearch]);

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
    for (const q of topicPyqs) lookup.set(q.id, q);
    for (const q of allCompetitivePyqs) lookup.set(q.id, q);
    let score = 0;
    for (const [qId, picked] of Object.entries(mcqAnswers)) {
      const item = lookup.get(qId);
      if (item && item.correctIndex === picked) {
        score += 1;
      }
    }
    return score;
  }, [mcqAnswers, topicPyqs, allCompetitivePyqs]);

  return (
    <section
      aria-label="19 MBBS Subjects & PYQ Bank"
      className="min-h-[calc(100vh-4rem)] bg-slate-50 text-slate-900"
    >
      {/* Workspace Top Bar */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 font-display tracking-tight">
              19 MBBS Subjects &amp; Unified PYQ Bank
            </h1>
            <p className="text-xs sm:text-sm text-slate-600">
              University Theory PYQs (2008–2025) unified with NEET PG, INI-CET, and USMLE clinical vignettes across all 4 MBBS years.
            </p>
          </div>

          {/* Two Clean Top Modes + Solved Tally */}
          <div className="flex flex-wrap items-center gap-3">
            {solvedCount > 0 && (
              <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold text-slate-700 tabular-nums">
                <span>
                  Score: {correctCount}/{solvedCount}
                </span>
                <button
                  type="button"
                  onClick={handleResetProgress}
                  title="Reset solved answers"
                  className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                  aria-label="Reset solved answers"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div
              role="tablist"
              aria-label="PYQ Bank Mode"
              className="inline-flex items-center p-1 bg-slate-100 border border-slate-200 rounded-xl gap-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'by_topic'}
                onClick={() => setMode('by_topic')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'by_topic'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>By Topic (All Unified)</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={mode === 'competitive_hub'}
                onClick={() => setMode('competitive_hub')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'competitive_hub'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                <Stethoscope className="w-3.5 h-3.5 shrink-0" />
                <span>NEET PG · INI-CET · USMLE</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ================= MODE 1: BY TOPIC (ALL UNIFIED) ================= */}
      {mode === 'by_topic' && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
          {/* MBBS Year & Subject Selector Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
            {/* Row 1: 4 MBBS Years */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {MBBS_YEAR_GROUPS.map((yr) => {
                  const active = selectedYear === yr;
                  const count = getSubjectsForYear(yr).length;
                  return (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => handleSelectYear(yr)}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {yr} ({count})
                    </button>
                  );
                })}
              </div>

              <div className="text-xs text-slate-500 font-medium">
                19 Subjects · Immediate Unified Feed
              </div>
            </div>

            {/* Row 2: Subjects in Selected Year */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
              {yearSubjects.map((subj) => {
                const active = currentSubject.id === subj.id;
                return (
                  <button
                    key={subj.id}
                    type="button"
                    onClick={() => handleSelectSubject(subj.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {subj.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Two-Zone Study Workspace: Left Topic Navigator + Right Scrollable Unified PYQ Feed */}
          <div className="flex flex-col lg:flex-row items-start gap-6">
            {/* Left Sidebar: Topics + Global Topic Search */}
            <aside className="w-full lg:w-80 shrink-0 space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={topicSearch}
                    onChange={(e) => setTopicSearch(e.target.value)}
                    placeholder="Jump to any topic across 19 subjects..."
                    aria-label="Search topics across all 19 subjects"
                    className="w-full pl-8 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700 focus:bg-white"
                  />
                </div>

                {topicSearch.trim() ? (
                  <div className="space-y-1.5 max-h-80 overflow-y-auto">
                    <div className="text-[11px] font-semibold text-slate-500 px-1">
                      Matching Topics ({globalTopicSearchHits.length})
                    </div>
                    {globalTopicSearchHits.length === 0 ? (
                      <p className="text-xs text-slate-500 px-1 py-3">
                        No matching topics found.
                      </p>
                    ) : (
                      globalTopicSearchHits.map((hit) => (
                        <button
                          key={hit.topicId}
                          type="button"
                          onClick={() => handleSelectTopicFromSearch(hit)}
                          className="w-full text-left px-3 py-2 rounded-lg text-xs hover:bg-slate-100 transition-colors space-y-0.5"
                        >
                          <div className="font-semibold text-slate-900">
                            {hit.topicTitle}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {hit.yearGroup} · {hit.subjectName}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between px-1 pb-1">
                      <span className="text-xs font-bold text-slate-900 font-display">
                        {currentSubject.name} Topics
                      </span>
                      <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                        {currentSubject.topics.length} topics
                      </span>
                    </div>

                    {currentSubject.topics.map((topic) => {
                      const isActive = currentTopic.id === topic.id;
                      const count = isActive
                        ? topicPyqs.length
                        : getInstantTopicPyqs(topic.id).length;
                      return (
                        <button
                          key={topic.id}
                          type="button"
                          onClick={() => setSelectedTopicId(topic.id)}
                          className={`w-full text-left p-3 rounded-lg border transition-colors space-y-1 ${
                            isActive
                              ? 'bg-teal-50/70 border-teal-300 text-slate-900'
                              : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-semibold leading-snug">
                              {topic.title}
                            </span>
                            <span className="text-[11px] font-mono font-semibold text-teal-800 tabular-nums shrink-0">
                              {count} Qs
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                            {topic.highYieldSummary}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </aside>

            {/* Right Main Feed: Unified Topic PYQs */}
            <div className="flex-1 min-w-0 space-y-4 w-full">
              {/* Topic Header + Quick Filter Pills */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span>{currentSubject.yearGroup}</span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      <span className="font-medium text-slate-700">
                        {currentSubject.name}
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      <span className="font-semibold text-teal-800">
                        {currentTopic.title}
                      </span>
                    </div>
                    <h2 className="text-lg sm:text-xl font-bold text-slate-900 font-display">
                      {currentTopic.title}
                    </h2>
                    <p className="text-xs text-slate-600">{currentTopic.highYieldSummary}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAllAnswers((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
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

                {/* Quick Filter Pills: All | University | NEET PG | INI-CET | USMLE */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  {(['All', 'University', 'NEET PG', 'INI-CET', 'USMLE'] as const).map(
                    (cat) => {
                      const active = topicFilter === cat;
                      const count = topicFilterCounts[cat] ?? 0;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setTopicFilter(cat)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <span>{cat}</span>
                          <span
                            className={`font-mono text-[11px] tabular-nums ${
                              active ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              {/* Scrollable Question Feed */}
              {filteredTopicPyqs.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
                  <BookOpen className="w-6 h-6 text-slate-400 mx-auto" />
                  <p className="text-sm font-medium text-slate-700">
                    No {topicFilter} questions in this filter yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTopicFilter('All')}
                    className="text-xs font-semibold text-teal-700 hover:underline"
                  >
                    Show All Sources ({topicPyqs.length})
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredTopicPyqs.map((item, idx) => (
                    <PyqQuestionCard
                      key={item.id}
                      item={item}
                      index={idx}
                      selectedOption={mcqAnswers[item.id]}
                      isRevealed={Boolean(revealedIds[item.id] || showAllAnswers)}
                      onSelectOption={handleSelectOption}
                      onToggleReveal={handleToggleReveal}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= MODE 2: NEET PG • INI-CET • USMLE TOGETHER ================= */}
      {mode === 'competitive_hub' && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
          {/* Hub Filter Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800">
                  <GraduationCap className="w-4 h-4" />
                  <span>Unified Postgraduate &amp; Licensing Vignette Bank</span>
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 font-display">
                  NEET PG · INI-CET · USMLE Clinical PYQs
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {/* Search */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={hubSearch}
                    onChange={(e) => setHubSearch(e.target.value)}
                    placeholder="Search clinical vignettes..."
                    aria-label="Search NEET PG, INI-CET, and USMLE questions"
                    className="pl-8 pr-3 py-2 w-56 sm:w-64 text-xs text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700 focus:bg-white"
                  />
                </div>

                {/* Subject Filter across all 19 subjects */}
                <div className="flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <select
                    value={hubSubjectFilter}
                    onChange={(e) => setHubSubjectFilter(e.target.value)}
                    aria-label="Filter by subject across all 19 subjects"
                    className="px-3 py-2 text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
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

                <button
                  type="button"
                  onClick={() => setShowAllAnswers((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    showAllAnswers
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {showAllAnswers ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Hide Answers</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>Reveal Answers</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Filter Tabs: All 3 Exams | NEET PG | INI-CET | USMLE */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'All', label: 'All 3 Exams' },
                    { id: 'NEET PG', label: 'NEET PG' },
                    { id: 'INI-CET', label: 'INI-CET' },
                    { id: 'USMLE', label: 'USMLE' },
                  ] as const
                ).map((tab) => {
                  const active = hubExamFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setHubExamFilter(tab.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          active ? 'text-teal-100' : 'text-slate-500'
                        }`}
                      >
                        {hubExamCounts[tab.id]}
                      </span>
                    </button>
                  );
                })}
              </div>

              <span className="text-xs font-mono text-slate-500 tabular-nums">
                Showing {filteredCompetitivePyqs.length} vignettes
              </span>
            </div>
          </div>

          {/* Hub Scrollable Feed */}
          {filteredCompetitivePyqs.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
              <Stethoscope className="w-6 h-6 text-slate-400 mx-auto" />
              <p className="text-sm font-medium text-slate-700">
                No vignettes match the current exam and subject filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setHubExamFilter('All');
                  setHubSubjectFilter('ALL');
                  setHubSearch('');
                }}
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredCompetitivePyqs.map((item, idx) => (
                <PyqQuestionCard
                  key={item.id}
                  item={item}
                  index={idx}
                  selectedOption={mcqAnswers[item.id]}
                  isRevealed={Boolean(revealedIds[item.id] || showAllAnswers)}
                  showContextBreadcrumbs
                  onSelectOption={handleSelectOption}
                  onToggleReveal={handleToggleReveal}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
