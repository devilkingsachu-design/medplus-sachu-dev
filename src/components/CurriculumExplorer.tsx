import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Box,
  CheckCircle2,
  ChevronRight,
  Circle,
  ClipboardList,
  Image as ImageIcon,
  MessageSquare,
  RotateCw,
  Search,
  Stethoscope,
} from 'lucide-react';
import { MBBS_CURRICULUM } from '../data/curriculumData';
import { MEDICAL_IMAGE_ASSETS } from '../data/imageLibraryData';
import {
  CurriculumChapter,
  CurriculumSubject,
  CurriculumSystem,
  CurriculumTopic,
  MBBSYearPhase,
  Topic3DTarget,
  TopicProgressRecord,
} from '../types/medical';
import { recordQuizResult } from '../utils/mobileCache';

interface CurriculumExplorerProps {
  selectedTopicId?: string | null;
  progressMap: Record<string, TopicProgressRecord>;
  onUpdateProgress: (topicId: string, patch: Partial<TopicProgressRecord>) => void;
  onLaunch3DTarget: (target: Topic3DTarget) => void;
  onOpenImage: (imageId: string) => void;
}

type LearningTab =
  | 'concepts'
  | 'visuals'
  | 'model3d'
  | 'clinical'
  | 'pyqs'
  | 'mcqs'
  | 'viva'
  | 'revision';

export const CurriculumExplorer: React.FC<CurriculumExplorerProps> = ({
  selectedTopicId,
  progressMap,
  onUpdateProgress,
  onLaunch3DTarget,
  onOpenImage,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [phaseId, setPhaseId] = useState<string>(MBBS_CURRICULUM[0].id);
  const [subjectId, setSubjectId] = useState<string>(MBBS_CURRICULUM[0].subjects[0].id);
  const [systemId, setSystemId] = useState<string>(MBBS_CURRICULUM[0].subjects[0].systems[0].id);
  const [chapterId, setChapterId] = useState<string>(MBBS_CURRICULUM[0].subjects[0].systems[0].chapters[0].id);
  const [topicId, setTopicId] = useState<string>(
    selectedTopicId || MBBS_CURRICULUM[0].subjects[0].systems[0].chapters[0].topics[0].id
  );
  const [activeTab, setActiveTab] = useState<LearningTab>('concepts');

  // Interactive MCQ & Viva reveal states per topic
  const [mcqAnswers, setMcqAnswers] = useState<Record<string, number>>({});
  const [revealedViva, setRevealedViva] = useState<Record<string, boolean>>({});
  const [revealedPyq, setRevealedPyq] = useState<Record<string, boolean>>({});

  // Sync hierarchy when navigated via external topicId
  React.useEffect(() => {
    if (!selectedTopicId) return;
    for (const ph of MBBS_CURRICULUM) {
      for (const su of ph.subjects) {
        for (const sy of su.systems) {
          for (const ch of sy.chapters) {
            const tp = ch.topics.find((t) => t.id === selectedTopicId);
            if (tp) {
              setPhaseId(ph.id);
              setSubjectId(su.id);
              setSystemId(sy.id);
              setChapterId(ch.id);
              setTopicId(tp.id);
              setActiveTab('concepts');
              return;
            }
          }
        }
      }
    }
  }, [selectedTopicId]);

  const currentPhase: MBBSYearPhase =
    MBBS_CURRICULUM.find((p) => p.id === phaseId) ?? MBBS_CURRICULUM[0];
  const currentSubject: CurriculumSubject =
    currentPhase.subjects.find((s) => s.id === subjectId) ?? currentPhase.subjects[0];
  const currentSystem: CurriculumSystem =
    currentSubject.systems.find((s) => s.id === systemId) ?? currentSubject.systems[0];
  const currentChapter: CurriculumChapter =
    currentSystem.chapters.find((c) => c.id === chapterId) ?? currentSystem.chapters[0];
  const currentTopic: CurriculumTopic =
    currentChapter.topics.find((t) => t.id === topicId) ?? currentChapter.topics[0];

  // Global Curriculum Search across all Phases, Subjects, Topics, and NMC Competency Codes
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: {
      phase: MBBSYearPhase;
      subject: CurriculumSubject;
      system: CurriculumSystem;
      chapter: CurriculumChapter;
      topic: CurriculumTopic;
    }[] = [];

    for (const ph of MBBS_CURRICULUM) {
      for (const su of ph.subjects) {
        for (const sy of su.systems) {
          for (const ch of sy.chapters) {
            for (const tp of ch.topics) {
              const hit =
                tp.title.toLowerCase().includes(q) ||
                su.title.toLowerCase().includes(q) ||
                sy.title.toLowerCase().includes(q) ||
                ch.title.toLowerCase().includes(q) ||
                tp.learningObjectives.some(
                  (lo) => lo.code.toLowerCase().includes(q) || lo.text.toLowerCase().includes(q)
                );
              if (hit) {
                results.push({ phase: ph, subject: su, system: sy, chapter: ch, topic: tp });
              }
            }
          }
        }
      }
    }
    return results;
  }, [searchQuery]);

  const selectPhase = (ph: MBBSYearPhase) => {
    const su = ph.subjects[0];
    const sy = su.systems[0];
    const ch = sy.chapters[0];
    const tp = ch.topics[0];
    setPhaseId(ph.id);
    setSubjectId(su.id);
    setSystemId(sy.id);
    setChapterId(ch.id);
    setTopicId(tp.id);
    setActiveTab('concepts');
  };

  const selectSubject = (su: CurriculumSubject) => {
    const sy = su.systems[0];
    const ch = sy.chapters[0];
    const tp = ch.topics[0];
    setSubjectId(su.id);
    setSystemId(sy.id);
    setChapterId(ch.id);
    setTopicId(tp.id);
    setActiveTab('concepts');
  };

  const selectSystem = (sy: CurriculumSystem) => {
    const ch = sy.chapters[0];
    const tp = ch.topics[0];
    setSystemId(sy.id);
    setChapterId(ch.id);
    setTopicId(tp.id);
    setActiveTab('concepts');
  };

  const linkedImages = useMemo(
    () => MEDICAL_IMAGE_ASSETS.filter((img) => currentTopic.linkedImageIds.includes(img.id)),
    [currentTopic]
  );

  const topicProgress = progressMap[currentTopic.id];

  const totalTopicsCount = useMemo(() => {
    let count = 0;
    MBBS_CURRICULUM.forEach((p) =>
      p.subjects.forEach((s) => s.systems.forEach((sy) => sy.chapters.forEach((c) => (count += c.topics.length))))
    );
    return count;
  }, []);

  const revisedCount = useMemo(
    () => Object.values(progressMap).filter((r) => Boolean(r?.revised)).length,
    [progressMap]
  );

  const learningFlowTabs: { id: LearningTab; label: string; icon: React.ReactNode }[] = [
    { id: 'concepts', label: '01. Textbook Concepts', icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: 'visuals', label: `02. HD Visuals (${linkedImages.length})`, icon: <ImageIcon className="w-3.5 h-3.5" /> },
    { id: 'model3d', label: '03. 3D Anatomy', icon: <Box className="w-3.5 h-3.5" /> },
    { id: 'clinical', label: '04. Clinical Correlations', icon: <Stethoscope className="w-3.5 h-3.5" /> },
    { id: 'pyqs', label: `05. PYQs (${currentTopic.pyqs.length})`, icon: <ClipboardList className="w-3.5 h-3.5" /> },
    { id: 'mcqs', label: `06. Practice MCQs (${currentTopic.mcqs.length})`, icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
    { id: 'viva', label: `07. Viva (${currentTopic.vivaQuestions.length})`, icon: <MessageSquare className="w-3.5 h-3.5" /> },
    { id: 'revision', label: '08. Revision', icon: <RotateCw className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header & Global Curriculum Search */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <p className="text-xs font-mono text-teal-700">
            NMC CBME Aligned · {revisedCount} / {totalTopicsCount} Core Topics Revised
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Full MBBS Curriculum & Integrated Visual Learning
          </h1>
          <p className="text-sm text-slate-600 max-w-3xl">
            Navigate Year → Subject → System → Chapter → Topic → Learning Objectives across Preclinical, Paraclinical, Clinical, and Internship rotations.
          </p>
        </div>

        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search competency (AN22.2), subject, or topic..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
          />
        </div>
      </div>

      {/* Global Search Results Drawer */}
      {searchQuery.trim() && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-mono text-slate-500">
              {searchResults.length} curriculum matches for "{searchQuery}"
            </p>
            <button
              onClick={() => setSearchQuery('')}
              className="text-xs text-teal-700 font-medium hover:underline"
            >
              Clear search
            </button>
          </div>
          {searchResults.length === 0 ? (
            <p className="text-sm text-slate-500 py-2">No matching competencies or topics found.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {searchResults.map(({ phase, subject, system, chapter, topic }) => (
                <button
                  key={topic.id}
                  onClick={() => {
                    setPhaseId(phase.id);
                    setSubjectId(subject.id);
                    setSystemId(system.id);
                    setChapterId(chapter.id);
                    setTopicId(topic.id);
                    setSearchQuery('');
                    setActiveTab('concepts');
                  }}
                  className="text-left p-3 rounded-lg border border-slate-200 hover:border-teal-600 bg-slate-50 hover:bg-white transition-colors"
                >
                  <p className="text-[11px] font-mono text-teal-700">
                    {phase.shortLabel} · {subject.title}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">{topic.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    {system.title} / {chapter.title}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Level 1: Year / MBBS Phase Selector */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {MBBS_CURRICULUM.map((ph) => {
          const active = ph.id === currentPhase.id;
          return (
            <button
              key={ph.id}
              onClick={() => selectPhase(ph)}
              className={`text-left p-3.5 rounded-xl border transition-colors ${
                active
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-900 border-slate-200 hover:border-slate-300'
              }`}
            >
              <p className={`text-[11px] font-mono ${active ? 'text-sky-300' : 'text-teal-700'}`}>
                {ph.stageType}
              </p>
              <p className="text-sm font-semibold mt-0.5">{ph.yearLabel}</p>
              <p className={`text-xs mt-1 ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                {ph.subjects.map((s) => s.nmcCode).join(' · ')}
              </p>
            </button>
          );
        })}
      </div>

      {/* Hierarchy Navigation Column + Integrated Visual Learning Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Hierarchy Navigator: Subject -> System -> Chapter -> Topic */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-5">
          {/* Subject */}
          <div className="space-y-2">
            <p className="text-xs font-mono text-slate-500">Subject ({currentPhase.shortLabel})</p>
            <div className="flex flex-wrap gap-1.5">
              {currentPhase.subjects.map((su) => (
                <button
                  key={su.id}
                  onClick={() => selectSubject(su)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    su.id === currentSubject.id
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {su.title} ({su.nmcCode})
                </button>
              ))}
            </div>
          </div>

          {/* System */}
          <div className="space-y-2 border-t border-slate-100 pt-4">
            <p className="text-xs font-mono text-slate-500">Organ System / Domain</p>
            <div className="space-y-1">
              {currentSubject.systems.map((sy) => (
                <button
                  key={sy.id}
                  onClick={() => selectSystem(sy)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium flex items-center justify-between ${
                    sy.id === currentSystem.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{sy.title}</span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              ))}
            </div>
          </div>

          {/* Chapter & Topic Tree */}
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <p className="text-xs font-mono text-slate-500">Chapters & Topics</p>
            {currentSystem.chapters.map((ch) => (
              <div key={ch.id} className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-800 px-1">{ch.title}</p>
                <div className="space-y-1">
                  {ch.topics.map((tp) => {
                    const isSelected = tp.id === currentTopic.id;
                    const isDone = progressMap[tp.id]?.revised;
                    return (
                      <button
                        key={tp.id}
                        onClick={() => {
                          setChapterId(ch.id);
                          setTopicId(tp.id);
                          setActiveTab('concepts');
                        }}
                        className={`w-full text-left px-3 py-2.5 rounded-lg border text-xs flex items-start gap-2.5 transition-colors ${
                          isSelected
                            ? 'bg-teal-50 border-teal-600 text-teal-950 font-semibold'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        {isDone ? (
                          <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="leading-snug">{tp.title}</p>
                          <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                            {tp.learningObjectives.map((lo) => lo.code).join(', ')} · {tp.estimatedMinutes} min
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Right Integrated Visual Learning Workspace */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Breadcrumb & Topic Header */}
          <div className="p-5 sm:p-6 border-b border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                <span>{currentPhase.shortLabel}</span>
                <span aria-hidden="true">/</span>
                <span>{currentSubject.title}</span>
                <span aria-hidden="true">/</span>
                <span>{currentSystem.title}</span>
                <span aria-hidden="true">/</span>
                <span className="text-slate-800 font-medium">{currentChapter.title}</span>
              </div>

              <button
                onClick={() =>
                  onUpdateProgress(currentTopic.id, { revised: !topicProgress?.revised })
                }
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${
                  topicProgress?.revised
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {topicProgress?.revised ? 'Revised' : 'Mark as Revised'}
              </button>
            </div>

            <div className="flex flex-wrap items-start justify-between gap-4">
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                {currentTopic.title}
              </h2>
              <button
                onClick={() => onLaunch3DTarget(currentTopic.atlasTarget)}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Box className="w-3.5 h-3.5 text-sky-400" />
                Launch Interactive 3D Model
              </button>
            </div>

            {/* Learning Objectives (NMC Competency Mapping) */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2">
              <p className="text-xs font-mono text-slate-500">NMC Competency Learning Objectives</p>
              <ul className="space-y-1.5">
                {currentTopic.learningObjectives.map((lo) => (
                  <li key={lo.code} className="text-xs text-slate-700 flex items-start gap-2.5">
                    <span className="font-mono font-semibold text-teal-800 whitespace-nowrap">
                      {lo.code}
                    </span>
                    <span className="flex-1">{lo.text}</span>
                    <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap">
                      {lo.domain} {lo.core ? '· Core' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* 8-Stage Integrated Learning Pipeline Tabs */}
          <div className="px-4 sm:px-6 pt-3 border-b border-slate-200 flex items-center gap-1 overflow-x-auto bg-slate-50/70">
            {learningFlowTabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-2.5 text-xs font-medium flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'border-teal-700 text-teal-800 bg-white rounded-t-lg font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {/* Tab Content Body */}
          <div className="p-5 sm:p-6 space-y-6">
            {activeTab === 'concepts' && (
              <div className="space-y-6">
                {currentTopic.concepts.map((c, idx) => (
                  <div key={idx} className="space-y-3">
                    <h3 className="text-base font-bold text-slate-900">{c.heading}</h3>
                    <p className="text-sm text-slate-700 leading-relaxed">{c.summary}</p>
                    <ul className="space-y-1.5 pl-1">
                      {c.keyPoints.map((kp, kIdx) => (
                        <li key={kIdx} className="text-sm text-slate-700 flex items-start gap-2.5">
                          <span className="font-mono text-xs text-teal-700 mt-0.5">
                            {String(kIdx + 1).padStart(2, '0')}.
                          </span>
                          <span>{kp}</span>
                        </li>
                      ))}
                    </ul>
                    {c.highYieldTable && (
                      <div className="overflow-x-auto border border-slate-200 rounded-lg mt-3">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                            <tr>
                              {c.highYieldTable.headers.map((h) => (
                                <th key={h} className="px-3.5 py-2.5">
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {c.highYieldTable.rows.map((row, rIdx) => (
                              <tr key={rIdx} className="text-slate-700">
                                {row.map((cell, cIdx) => (
                                  <td key={cIdx} className="px-3.5 py-2.5">
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'visuals' && (
              <div className="space-y-4">
                <p className="text-sm text-slate-600">
                  Linked high-resolution anatomical, radiological, histological, and diagnostic plates for this topic. Click any plate to open full zoom, pins, and side-by-side comparison.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {linkedImages.map((img) => (
                    <div
                      key={img.id}
                      className="border border-slate-200 rounded-xl overflow-hidden bg-white flex flex-col"
                    >
                      <div className="aspect-[4/3] bg-slate-950 flex items-center justify-center overflow-hidden">
                        {img.renderType === 'photo' && img.imageSrc ? (
                          <img
                            src={img.imageSrc}
                            alt={img.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="p-4 text-center space-y-1">
                            <p className="text-xs font-mono text-sky-400">{img.modality}</p>
                            <p className="text-sm font-semibold text-white">{img.title}</p>
                          </div>
                        )}
                      </div>
                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div>
                          <p className="text-[11px] font-mono text-teal-700">
                            {img.category} · {img.license}
                          </p>
                          <h4 className="text-sm font-bold text-slate-900 mt-0.5">{img.title}</h4>
                          <p className="text-xs text-slate-600 mt-1 line-clamp-2">{img.description}</p>
                        </div>
                        <button
                          onClick={() => onOpenImage(img.id)}
                          className="w-full px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg"
                        >
                          Open Interactive Plate & Annotations
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'model3d' && (
              <div className="bg-slate-950 text-slate-100 rounded-xl p-6 space-y-4">
                <div className="space-y-1">
                  <p className="text-xs font-mono text-sky-400">
                    Direct 3D Atlas Integration · Target Structure: {currentTopic.atlasTarget.structureId}
                  </p>
                  <h3 className="text-lg font-bold text-white">Interactive 3D Dissection & Cross-Section</h3>
                  <p className="text-sm text-slate-300">{currentTopic.atlasTarget.caption}</p>
                </div>
                <div className="flex flex-wrap gap-3 text-xs text-slate-300">
                  <span>Focused Layers: {currentTopic.atlasTarget.layerFocus.join(', ')}</span>
                  {currentTopic.atlasTarget.recommendedPlane && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Recommended Slice: {currentTopic.atlasTarget.recommendedPlane}</span>
                    </>
                  )}
                </div>
                <button
                  onClick={() => onLaunch3DTarget(currentTopic.atlasTarget)}
                  className="px-5 py-2.5 bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-semibold rounded-lg inline-flex items-center gap-2"
                >
                  <Box className="w-4 h-4" />
                  Open in 3D Medical Atlas
                </button>
              </div>
            )}

            {activeTab === 'clinical' && (
              <div className="space-y-4">
                {currentTopic.clinicalCorrelations.map((cc, idx) => (
                  <div key={idx} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                    <h4 className="text-base font-bold text-slate-900">{cc.title}</h4>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                      <div className="bg-white p-3 rounded-lg border border-slate-200">
                        <p className="font-mono text-slate-500 mb-1">Bedside Presentation</p>
                        <p className="text-slate-800 leading-relaxed">{cc.presentation}</p>
                      </div>
                      <div className="bg-white p-3 rounded-lg border border-slate-200">
                        <p className="font-mono text-slate-500 mb-1">Pathophysiological Basis</p>
                        <p className="text-slate-800 leading-relaxed">{cc.anatomicalOrPhysiologicalBasis}</p>
                      </div>
                      <div className="bg-white p-3 rounded-lg border border-slate-200">
                        <p className="font-mono text-teal-700 mb-1">Clinical Action</p>
                        <p className="text-slate-800 leading-relaxed">{cc.managementFocus}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'pyqs' && (
              <div className="space-y-3">
                {currentTopic.pyqs.map((pyq) => {
                  const open = revealedPyq[pyq.id];
                  return (
                    <div key={pyq.id} className="p-4 border border-slate-200 rounded-xl space-y-2.5">
                      <p className="text-xs font-mono text-teal-700">{pyq.exam}</p>
                      <p className="text-sm font-semibold text-slate-900">{pyq.question}</p>
                      {open ? (
                        <div className="p-3 bg-teal-50 border border-teal-200 rounded-lg text-xs space-y-1">
                          <p className="font-semibold text-teal-950">Answer: {pyq.answer}</p>
                          <p className="text-teal-900">{pyq.highYieldNote}</p>
                        </div>
                      ) : (
                        <button
                          onClick={() => setRevealedPyq((p) => ({ ...p, [pyq.id]: true }))}
                          className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
                        >
                          Reveal Answer & Key Note
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {activeTab === 'mcqs' && (
              <div className="space-y-4">
                {currentTopic.mcqs.map((mcq, mIdx) => {
                  const picked = mcqAnswers[mcq.id];
                  return (
                    <div key={mcq.id} className="p-4 border border-slate-200 rounded-xl space-y-3">
                      <div className="flex items-center justify-between text-xs text-slate-500 font-mono">
                        <span>Question {mIdx + 1}</span>
                        <span>Level: {mcq.difficulty}</span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 leading-relaxed">{mcq.stem}</p>
                      <div className="space-y-2">
                        {mcq.options.map((opt, oIdx) => {
                          const isChosen = picked === oIdx;
                          const isCorrect = oIdx === mcq.correctIndex;
                          let cls = 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50';
                          if (picked !== undefined) {
                            if (isCorrect) cls = 'bg-emerald-50 border-emerald-500 text-emerald-950 font-medium';
                            else if (isChosen) cls = 'bg-rose-50 border-rose-500 text-rose-950';
                          }
                          return (
                            <button
                              key={oIdx}
                              disabled={picked !== undefined}
                              onClick={() => {
                                setMcqAnswers((prev) => ({ ...prev, [mcq.id]: oIdx }));
                                recordQuizResult(oIdx === mcq.correctIndex);
                              }}
                              className={`w-full text-left px-3.5 py-2.5 text-xs rounded-lg border transition-colors ${cls}`}
                            >
                              <span className="font-mono mr-2">{String.fromCharCode(65 + oIdx)}.</span>
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {picked !== undefined && (
                        <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3">
                          <strong>Explanation:</strong> {mcq.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {activeTab === 'viva' && (
              <div className="space-y-3">
                {currentTopic.vivaQuestions.map((v, vIdx) => {
                  const key = `${currentTopic.id}-v-${vIdx}`;
                  const isOpen = revealedViva[key];
                  return (
                    <div key={key} className="p-4 border border-slate-200 rounded-xl space-y-2.5">
                      <p className="text-xs font-mono text-slate-500">Practical / Table Viva Prompt {vIdx + 1}</p>
                      <p className="text-sm font-semibold text-slate-900">{v.question}</p>
                      {isOpen ? (
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1.5">
                          <p className="text-slate-900">
                            <strong>Expected Answer:</strong> {v.expectedAnswer}
                          </p>
                          <p className="text-teal-800">
                            <strong>Examiner Tip:</strong> {v.examinerTip}
                          </p>
                        </div>
                      ) : (
                        <button
                          onClick={() => setRevealedViva((p) => ({ ...p, [key]: true }))}
                          className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
                        >
                          Show Viva Answer
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {activeTab === 'revision' && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <p className="text-xs font-mono text-teal-700">Rapid-Recall Revision Pearls</p>
                  <ul className="space-y-2">
                    {currentTopic.revisionPearls.map((pearl, i) => (
                      <li key={i} className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800">
                        {pearl}
                      </li>
                    ))}
                  </ul>
                </div>

                {currentTopic.mnemonic && (
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-950">
                    <p className="text-xs font-mono text-amber-800 mb-1">High-Yield Mnemonic</p>
                    <p className="font-medium">{currentTopic.mnemonic}</p>
                  </div>
                )}

                <div className="border-t border-slate-200 pt-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-slate-700">Self-Assessment Confidence</p>
                    <div className="flex items-center gap-1.5">
                      {([1, 2, 3] as const).map((lvl) => (
                        <button
                          key={lvl}
                          onClick={() =>
                            onUpdateProgress(currentTopic.id, { confidence: lvl, revised: true })
                          }
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                            topicProgress?.confidence === lvl
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          {lvl === 1 ? 'Needs Review' : lvl === 2 ? 'Moderate' : 'Exam Ready'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
