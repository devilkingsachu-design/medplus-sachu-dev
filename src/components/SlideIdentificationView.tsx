import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  HelpCircle,
  Loader2,
  Maximize2,
  Microscope,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  HISTOLOGY_MODULES,
  HistologyModule,
  HistologyModuleId,
  HistologySlideCard,
} from '../data/histologySlidesData';
import {
  formatGeminiClientError,
  GeminiSchemaType,
  generateGeminiJson,
} from '../utils/geminiClient';

interface VivaQuestionItem {
  question: string;
  answer: string;
  examinerTrap: string;
  difficulty: string;
}

interface HistologyVivaAiResponse {
  examImportance: string;
  summary: string;
  vivaQuestions: VivaQuestionItem[];
  highYieldPearls: string[];
}

type PillVariant = 'purple' | 'red' | 'green' | 'amber';

const PILL_CLASSES: Record<PillVariant, string> = {
  purple:
    'inline-flex items-center px-2 py-0.5 mx-0.5 rounded-full text-xs font-semibold border bg-purple-500/20 text-purple-200 border-purple-400/40 shadow-[0_0_10px_rgba(168,85,247,0.25)] align-baseline',
  red: 'inline-flex items-center px-2 py-0.5 mx-0.5 rounded-full text-xs font-semibold border bg-rose-500/20 text-rose-200 border-rose-400/40 shadow-[0_0_10px_rgba(244,63,94,0.25)] align-baseline',
  green:
    'inline-flex items-center px-2 py-0.5 mx-0.5 rounded-full text-xs font-semibold border bg-emerald-500/20 text-emerald-200 border-emerald-400/40 shadow-[0_0_10px_rgba(16,185,129,0.25)] align-baseline',
  amber:
    'inline-flex items-center px-2 py-0.5 mx-0.5 rounded-full text-xs font-semibold border bg-amber-500/20 text-amber-200 border-amber-400/40 shadow-[0_0_10px_rgba(245,158,11,0.25)] align-baseline',
};

function normalizePillVariant(raw: string): PillVariant {
  const lower = raw.toLowerCase();
  if (lower === 'red' || lower === 'rose' || lower === 'crimson') return 'red';
  if (lower === 'green' || lower === 'emerald') return 'green';
  if (lower === 'amber' || lower === 'gold' || lower === 'yellow') return 'amber';
  return 'purple';
}

function renderBold(segment: string, keyPrefix: string): React.ReactNode {
  const parts = segment.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={`${keyPrefix}-t-${idx}`}>{part}</React.Fragment>;
  });
}

function renderGlowingRichText(text: string): React.ReactNode {
  if (!text) return null;
  const pillRegex = /\[pill:([a-z]+):([^\]]+)\]/gi;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pillRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(
        <React.Fragment key={`seg-${idx++}`}>
          {renderBold(text.slice(lastIndex, match.index), `seg-${idx}`)}
        </React.Fragment>
      );
    }
    const variant = normalizePillVariant(match[1]);
    const label = match[2].trim();
    if (label) {
      nodes.push(
        <span key={`pill-${idx++}`} className={PILL_CLASSES[variant]}>
          {label}
        </span>
      );
    }
    lastIndex = pillRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(
      <React.Fragment key={`seg-${idx++}`}>
        {renderBold(text.slice(lastIndex), `seg-${idx}`)}
      </React.Fragment>
    );
  }

  return nodes.length > 0 ? nodes : text;
}

const OSCE_DURATION_SECONDS = 120;

function formatTimer(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function SlideIdentificationView() {
  const [activeModuleId, setActiveModuleId] = useState<HistologyModuleId>('epithelium');
  const [pdfPage, setPdfPage] = useState<number>(1);
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [fullscreenOpen, setFullscreenOpen] = useState<boolean>(false);

  // Spotter Exam Mode state
  const [spotterMode, setSpotterMode] = useState<boolean>(false);
  const [revealedSlideIds, setRevealedSlideIds] = useState<Record<string, boolean>>({});
  const [selectedSlideId, setSelectedSlideId] = useState<string | null>(null);

  // 2-minute OSCE Spotting Countdown Timer
  const [secondsLeft, setSecondsLeft] = useState<number>(OSCE_DURATION_SECONDS);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);

  // AI Viva Helper state
  const [vivaLoading, setVivaLoading] = useState<boolean>(false);
  const [vivaError, setVivaError] = useState<string | null>(null);
  const [vivaByModule, setVivaByModule] = useState<Record<string, HistologyVivaAiResponse>>({});
  const [revealedVivaIdx, setRevealedVivaIdx] = useState<Record<string, boolean>>({});
  const vivaSectionRef = useRef<HTMLDivElement | null>(null);

  const activeModule: HistologyModule = useMemo(
    () => HISTOLOGY_MODULES.find((m) => m.id === activeModuleId) ?? HISTOLOGY_MODULES[0],
    [activeModuleId]
  );

  const selectedSlide: HistologySlideCard | null = useMemo(
    () => activeModule.slides.find((s) => s.id === selectedSlideId) ?? null,
    [activeModule, selectedSlideId]
  );

  const activeViva = vivaByModule[activeModule.id] ?? null;

  const embeddedPdfUrl = `${activeModule.pdfUrl}#page=${pdfPage}&zoom=${zoomPercent}`;

  useEffect(() => {
    if (!timerRunning) return;
    if (secondsLeft <= 0) {
      setTimerRunning(false);
      return;
    }
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, secondsLeft]);

  useEffect(() => {
    if (!fullscreenOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreenOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreenOpen]);

  const handleSelectModule = (moduleId: HistologyModuleId) => {
    setActiveModuleId(moduleId);
    setPdfPage(1);
    setZoomPercent(100);
    setSelectedSlideId(null);
    setVivaError(null);
  };

  const handleJumpToSlide = (slide: HistologySlideCard) => {
    setSelectedSlideId(slide.id);
    setPdfPage(slide.pageNumber);
  };

  const toggleRevealSlide = (slideId: string) => {
    setRevealedSlideIds((prev) => ({
      ...prev,
      [slideId]: !prev[slideId],
    }));
  };

  const handleRevealAll = () => {
    const next: Record<string, boolean> = {};
    for (const s of activeModule.slides) {
      next[s.id] = true;
    }
    setRevealedSlideIds((prev) => ({ ...prev, ...next }));
  };

  const handleHideAll = () => {
    setRevealedSlideIds((prev) => {
      const next = { ...prev };
      for (const s of activeModule.slides) {
        delete next[s.id];
      }
      return next;
    });
  };

  const handleResetTimer = () => {
    setTimerRunning(false);
    setSecondsLeft(OSCE_DURATION_SECONDS);
  };

  const handleAskAiViva = async (focusSlide?: HistologySlideCard) => {
    setVivaLoading(true);
    setVivaError(null);
    try {
      const slideContext = focusSlide
        ? `Focus specifically on Slide ${focusSlide.slideNumber}: ${focusSlide.title} (${focusSlide.example}). Key microscopy features: ${focusSlide.features.join(' ')}`
        : activeModule.slides
            .map(
              (s) =>
                `Slide ${s.slideNumber} - ${s.title} (${s.example}, ${s.tissueType}): ${s.howToSpotIt}`
            )
            .join('\n');

      const systemInstruction = `You are a senior Indian MBBS Anatomy & Histology examiner preparing a student for a 40x H&E practical spotting & viva voce exam.
Wrap key histology terms, stains, structures, cells, and clinical pearls using exact glowing pill syntax:
- [pill:purple:Term] for general structures/cells/layers (e.g., [pill:purple:Isogenous groups], [pill:purple:Haversian canal])
- [pill:red:Term] for examiner traps, negative findings, absences, or pathology (e.g., [pill:red:No perichondrium], [pill:red:Absent goblet cells])
- [pill:green:Term] for positive confirming cues, stains, or functions (e.g., [pill:green:Orcein stain], [pill:green:H&E])
- [pill:amber:Term] for classic examples & high-yield exam buzzwords (e.g., [pill:amber:Hassall's corpuscle], [pill:amber:Umbrella cells])
Keep every answer crisp, practical, and directly useful for Indian MBBS 1st year Histology viva.`;

      const prompt = `Generate 4 high-yield Histology practical viva questions & answers for the "${activeModule.title}" module (${activeModule.stainSummary}).
Reference slide notes:
${slideContext}

Include:
1) examImportance (e.g., "★★★ High-Yield Practical Viva / Spotter")
2) summary (2-sentence viva strategy for identifying this module under 40x using [pill:...] tags)
3) vivaQuestions (4 items: question, answer with [pill:...] tags, examinerTrap with [pill:...] tags, difficulty)
4) highYieldPearls (3 crisp rapid-fire pearls with [pill:...] tags)`;

      const result = await generateGeminiJson<HistologyVivaAiResponse>({
        contents: prompt,
        systemInstruction,
        models: ['gemini-3.5-flash-lite', 'gemini-3.8-flash'],
        maxOutputTokens: 1600,
        temperature: 0.55,
        timeoutMs: 25000,
        responseSchema: {
          type: GeminiSchemaType.OBJECT,
          properties: {
            examImportance: { type: GeminiSchemaType.STRING },
            summary: { type: GeminiSchemaType.STRING },
            vivaQuestions: {
              type: GeminiSchemaType.ARRAY,
              items: {
                type: GeminiSchemaType.OBJECT,
                properties: {
                  question: { type: GeminiSchemaType.STRING },
                  answer: { type: GeminiSchemaType.STRING },
                  examinerTrap: { type: GeminiSchemaType.STRING },
                  difficulty: { type: GeminiSchemaType.STRING },
                },
              },
            },
            highYieldPearls: {
              type: GeminiSchemaType.ARRAY,
              items: { type: GeminiSchemaType.STRING },
            },
          },
        },
      });

      const payload = result.data;
      const normalized: HistologyVivaAiResponse = {
        examImportance: payload.examImportance || '★★★ High-Yield Practical Viva',
        summary: payload.summary || `Key viva recognition guide for ${activeModule.title}.`,
        vivaQuestions: Array.isArray(payload.vivaQuestions)
          ? payload.vivaQuestions.filter((q) => q && q.question && q.answer)
          : [],
        highYieldPearls: Array.isArray(payload.highYieldPearls)
          ? payload.highYieldPearls.filter(Boolean)
          : [],
      };

      setVivaByModule((prev) => ({ ...prev, [activeModule.id]: normalized }));
      setRevealedVivaIdx({});
      setTimeout(() => {
        vivaSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    } catch (err) {
      setVivaError(formatGeminiClientError(err));
    } finally {
      setVivaLoading(false);
    }
  };

  const timerUrgent = secondsLeft > 0 && secondsLeft <= 30;
  const timerDone = secondsLeft === 0;

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-slate-50 text-slate-900">
      {/* Header Banner */}
      <section className="bg-gradient-to-r from-[#121629] via-[#1b193a] to-[#2e1446] text-white border-b border-purple-500/25 px-4 sm:px-6 py-5">
        <div className="max-w-7xl mx-auto space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-purple-500/20 border border-purple-400/45 shadow-[0_0_20px_rgba(168,85,247,0.3)] flex items-center justify-center shrink-0">
                <Microscope className="w-6 h-6 text-purple-200" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight font-display">
                    Slide Identification
                  </h1>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border border-purple-400/40 bg-purple-500/20 text-purple-200">
                    5 Histology Atlases • H&amp;E &amp; Ground Bone
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-indigo-100/80 mt-0.5">
                  Embedded atlas PDFs with 40x identification points, Spotter Exam Mode, 2-minute OSCE timer &amp; AI Viva Helper.
                </p>
              </div>
            </div>

            {/* 2-Minute OSCE Spotting Countdown Timer */}
            <div
              className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl border transition-colors ${
                timerDone
                  ? 'bg-rose-950/60 border-rose-400/70 text-rose-100 shadow-[0_0_16px_rgba(244,63,94,0.35)]'
                  : timerUrgent
                    ? 'bg-amber-950/50 border-amber-400/70 text-amber-100'
                    : 'bg-[#121629]/90 border-indigo-400/35 text-white'
              }`}
            >
              <Timer className="w-4 h-4 shrink-0 text-purple-300" />
              <div className="leading-none">
                <div className="text-[10px] uppercase tracking-wider text-indigo-200/80 font-semibold">
                  OSCE Spotter
                </div>
                <div className="font-mono text-lg font-bold tabular-nums">
                  {formatTimer(secondsLeft)}
                </div>
              </div>
              <div className="flex items-center gap-1 ml-1">
                <button
                  type="button"
                  onClick={() => {
                    if (secondsLeft === 0) {
                      setSecondsLeft(OSCE_DURATION_SECONDS);
                      setTimerRunning(true);
                    } else {
                      setTimerRunning((r) => !r);
                    }
                  }}
                  aria-label={timerRunning ? 'Pause OSCE timer' : 'Start OSCE timer'}
                  className="p-1.5 rounded-lg bg-purple-500/25 hover:bg-purple-500/40 border border-purple-400/40 text-purple-100 transition-colors"
                >
                  {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleResetTimer}
                  aria-label="Reset OSCE timer"
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-indigo-100 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {timerDone && (
            <div className="rounded-xl border border-rose-400/50 bg-rose-950/60 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-rose-100">
              <span className="font-semibold">
                Time&apos;s up (02:00)! Write your slide diagnosis &amp; two identification points, then move to the next station.
              </span>
              <button
                type="button"
                onClick={handleResetTimer}
                className="px-2.5 py-1 rounded-lg bg-rose-500/30 hover:bg-rose-500/45 border border-rose-400/50 text-xs font-semibold"
              >
                Reset 02:00
              </button>
            </div>
          )}

          {/* 5 Histology Module Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {HISTOLOGY_MODULES.map((mod) => {
              const isActive = mod.id === activeModule.id;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => handleSelectModule(mod.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border whitespace-nowrap shrink-0 transition-all ${
                    isActive
                      ? 'bg-purple-500/30 text-white border-purple-300 shadow-[0_0_16px_rgba(168,85,247,0.4)]'
                      : 'bg-[#181d36]/80 text-indigo-200 border-indigo-400/25 hover:bg-[#1f2546] hover:text-white'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{mod.tabLabel}</span>
                  <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-black/25 text-purple-200">
                    {mod.pageCount}p
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Action Controls Strip */}
      <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSpotterMode((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-all ${
                spotterMode
                  ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-sm'
                  : 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
              }`}
            >
              {spotterMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{spotterMode ? 'Spotter Exam Mode: ON' : 'Spotter Exam Mode'}</span>
            </button>

            {spotterMode && (
              <>
                <button
                  type="button"
                  onClick={handleRevealAll}
                  className="px-3 py-2 rounded-lg text-xs font-semibold border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                >
                  Reveal All
                </button>
                <button
                  type="button"
                  onClick={handleHideAll}
                  className="px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                >
                  Hide All
                </button>
              </>
            )}

            <button
              type="button"
              disabled={vivaLoading}
              onClick={() => void handleAskAiViva(selectedSlide ?? undefined)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-[#121629] to-indigo-950 text-purple-100 border border-purple-400/60 shadow-[0_0_12px_rgba(168,85,247,0.28)] hover:border-purple-300 disabled:opacity-60 transition-all"
            >
              {vivaLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-300" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-purple-300" />
              )}
              <span>
                {vivaLoading
                  ? 'Generating Viva Questions...'
                  : selectedSlide
                    ? `Ask AI Viva: Slide ${selectedSlide.slideNumber}`
                    : 'Ask AI Viva Questions'}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFullscreenOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-purple-700 hover:bg-purple-800 text-white shadow-sm transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Open Fullscreen PDF</span>
            </button>

            <a
              href={activeModule.pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Open PDF Tab</span>
            </a>

            <a
              href={activeModule.pdfUrl}
              download={activeModule.downloadFilename}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </a>
          </div>
        </div>
      </div>

      {/* Main Split Content: PDF Viewer + Spotting Cards */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Embedded Zoomable PDF Atlas Viewer */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
            <div className="px-4 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-bold truncate">{activeModule.title}</h2>
                <p className="text-[11px] text-slate-300 truncate">
                  {activeModule.subtitle} • Page {pdfPage} of {activeModule.pageCount}
                </p>
              </div>

              {/* Page & Zoom Controls */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPdfPage((p) => Math.max(1, p - 1))}
                  disabled={pdfPage <= 1}
                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-[11px] font-semibold"
                >
                  Prev
                </button>
                <span className="font-mono text-xs px-1.5 tabular-nums text-purple-200">
                  {pdfPage}/{activeModule.pageCount}
                </span>
                <button
                  type="button"
                  onClick={() => setPdfPage((p) => Math.min(activeModule.pageCount, p + 1))}
                  disabled={pdfPage >= activeModule.pageCount}
                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-[11px] font-semibold"
                >
                  Next
                </button>
                <div className="h-4 w-px bg-slate-700 mx-0.5" />
                <button
                  type="button"
                  onClick={() => setZoomPercent((z) => Math.max(75, z - 25))}
                  aria-label="Zoom out PDF"
                  className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono text-[11px] tabular-nums w-10 text-center text-slate-200">
                  {zoomPercent}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoomPercent((z) => Math.min(200, z + 25))}
                  aria-label="Zoom in PDF"
                  className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* PDF Object / Iframe Container */}
            <div className="relative bg-slate-200/70 overflow-auto h-[520px] sm:h-[640px]">
              <object
                key={`${activeModule.id}-${pdfPage}-${zoomPercent}`}
                data={embeddedPdfUrl}
                type="application/pdf"
                className="w-full h-full min-h-[520px] block"
                style={{ minWidth: zoomPercent > 100 ? `${zoomPercent}%` : '100%' }}
              >
                <iframe
                  title={activeModule.title}
                  src={embeddedPdfUrl}
                  className="w-full h-full min-h-[520px] border-0"
                />
                <div className="p-6 text-center space-y-3 bg-white h-full flex flex-col items-center justify-center">
                  <FileText className="w-10 h-10 text-purple-600" />
                  <p className="text-sm font-semibold text-slate-800">
                    Inline PDF preview isn&apos;t supported by this browser.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <a
                      href={activeModule.pdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-purple-700 text-white text-xs font-semibold"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open Fullscreen PDF
                    </a>
                    <a
                      href={activeModule.pdfUrl}
                      download={activeModule.downloadFilename}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download PDF
                    </a>
                  </div>
                </div>
              </object>
            </div>

            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
              <span>
                File: <code className="font-mono text-slate-800">{activeModule.downloadFilename}</code>
              </span>
              <span>
                On Android Chrome? Tap <strong>Open PDF Tab</strong> or <strong>Download PDF</strong> for native pinch-zoom.
              </span>
            </div>
          </div>

          {/* Right: 40x H&E Identification Points & Spotter Cards */}
          <div className="lg:col-span-5 space-y-3 max-h-[720px] lg:overflow-y-auto pr-0.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  40x H&amp;E Spotting Cards ({activeModule.slides.length})
                </h2>
                <p className="text-xs text-slate-500">
                  {spotterMode
                    ? 'Names hidden — tap Reveal Answer to check your spotter guess.'
                    : 'Tap any card to jump directly to its PDF page.'}
                </p>
              </div>
              {selectedSlide && (
                <button
                  type="button"
                  onClick={() => setSelectedSlideId(null)}
                  className="text-[11px] font-medium text-purple-700 hover:underline"
                >
                  Clear focus
                </button>
              )}
            </div>

            {activeModule.slides.map((slide) => {
              const isSelected = selectedSlideId === slide.id;
              const isHidden = spotterMode && !revealedSlideIds[slide.id];
              return (
                <article
                  key={slide.id}
                  onClick={() => handleJumpToSlide(slide)}
                  className={`rounded-2xl border bg-white p-4 space-y-3 cursor-pointer transition-all ${
                    isSelected
                      ? 'border-purple-500 ring-2 ring-purple-200 shadow-md'
                      : 'border-slate-200 hover:border-purple-300 shadow-sm'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="w-7 h-7 rounded-full bg-purple-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {slide.slideNumber}
                      </span>
                      <div className="min-w-0">
                        {isHidden ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full border border-amber-300">
                              <HelpCircle className="w-3 h-3" />
                              Unknown Slide — Identify First
                            </span>
                            <p className="text-[11px] text-slate-500">
                              {slide.stainAndMag} • PDF p.{slide.pageNumber}
                            </p>
                          </div>
                        ) : (
                          <>
                            <h3 className="text-sm font-bold text-slate-900 leading-snug">
                              {slide.title}
                            </h3>
                            <p className="text-xs text-purple-800 font-medium">
                              {slide.tissueType} • {slide.example}
                            </p>
                          </>
                        )}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
                      p.{slide.pageNumber}
                    </span>
                  </div>

                  {!isHidden && (
                    <p className="text-xs text-slate-600 leading-relaxed">{slide.brief}</p>
                  )}

                  {/* Microscopy Features */}
                  <ul className="space-y-1.5 text-xs text-slate-700">
                    {slide.features.map((feat, idx) => {
                      let displayFeat = feat;
                      if (isHidden) {
                        const rawTitle = slide.title.split('—')[0].trim();
                        if (rawTitle.length > 2) {
                          const escaped = rawTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                          displayFeat = feat.replace(new RegExp(escaped, 'gi'), '[HIDDEN]');
                        }
                      }
                      return (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="text-purple-600 font-bold mt-0.5">•</span>
                          <span>{displayFeat}</span>
                        </li>
                      );
                    })}
                  </ul>

                  {/* How to Spot It */}
                  <div className="rounded-xl bg-purple-50 border border-purple-200 px-3 py-2 text-xs text-purple-950">
                    <span className="font-bold text-purple-800 uppercase tracking-wide text-[10px] block mb-0.5">
                      How to Spot It ({slide.stainAndMag})
                    </span>
                    {isHidden ? (
                      <span className="italic text-purple-800/80">
                        Hidden in Spotter Exam Mode — reveal answer after making your diagnosis.
                      </span>
                    ) : (
                      <span>{slide.howToSpotIt}</span>
                    )}
                  </div>

                  {!isHidden && slide.examTip && (
                    <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-1.5 text-[11px] text-amber-900">
                      <strong className="font-semibold">Exam Tip:</strong> {slide.examTip}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                    <div className="flex flex-wrap gap-1">
                      {!isHidden &&
                        slide.keyClues.slice(0, 3).map((clue) => (
                          <span
                            key={clue}
                            className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200"
                          >
                            {clue}
                          </span>
                        ))}
                    </div>

                    {spotterMode && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleRevealSlide(slide.id);
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                          isHidden
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                        }`}
                      >
                        {isHidden ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Reveal Answer</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3 h-3" />
                            <span>Hide Answer</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* AI Viva Helper Glowing Dark-Navy Study Card */}
        {(vivaLoading || vivaError || activeViva) && (
          <div ref={vivaSectionRef} className="space-y-3">
            {vivaLoading && (
              <div className="rounded-2xl border border-purple-400/40 bg-[#121629] p-6 text-purple-100 flex items-center gap-3 shadow-[0_12px_36px_rgba(6,8,22,0.5)]">
                <Loader2 className="w-5 h-5 animate-spin text-purple-300 shrink-0" />
                <div>
                  <div className="text-sm font-semibold">Generating AI Histology Viva Questions...</div>
                  <div className="text-xs text-indigo-200/80">
                    Preparing examiner-level 40x spotting traps &amp; pearls for {activeModule.title}.
                  </div>
                </div>
              </div>
            )}

            {vivaError && !vivaLoading && (
              <div className="rounded-2xl border border-rose-400/40 bg-rose-950/85 p-4 text-sm text-rose-100">
                {vivaError}
              </div>
            )}

            {activeViva && !vivaLoading && (
              <article className="rounded-2xl border border-indigo-400/30 bg-[#121629] p-5 sm:p-6 space-y-5 text-white shadow-[0_14px_40px_rgba(6,8,22,0.6)]">
                <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-indigo-400/20">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border border-amber-400/40 bg-amber-500/15 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.22)]">
                      {activeViva.examImportance}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border border-purple-400/40 bg-purple-500/20 text-purple-200">
                      <Sparkles className="w-3 h-3" />
                      <span>AI Viva Helper • {activeModule.tabLabel}</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleAskAiViva(selectedSlide ?? undefined)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold bg-[#181d36] hover:bg-indigo-900/70 border border-indigo-400/30 text-indigo-100"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>New Viva Set</span>
                  </button>
                </div>

                {/* Highlighted Summary Callout */}
                <section className="rounded-xl border border-purple-500/50 bg-purple-950/40 p-4 shadow-[0_0_24px_rgba(168,85,247,0.14)]">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-purple-300 mb-1">
                    40x Practical Spotting Strategy
                  </div>
                  <p className="text-sm text-white leading-relaxed">
                    {renderGlowingRichText(activeViva.summary)}
                  </p>
                </section>

                <div className="border-l-2 border-purple-400 shadow-[-2px_0_12px_rgba(192,132,252,0.28)] pl-4 sm:pl-5 space-y-3.5">
                  {activeViva.vivaQuestions.map((vq, idx) => {
                    const key = `${activeModule.id}-${idx}`;
                    const showAns = Boolean(revealedVivaIdx[key]);
                    return (
                      <div
                        key={key}
                        className="rounded-xl bg-[#181d36] border border-indigo-400/20 p-4 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-white flex items-start gap-2">
                            <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-purple-500/25 border border-purple-400/40 text-purple-200 font-mono text-[11px] shrink-0">
                              Q{idx + 1}
                            </span>
                            <span>{vq.question}</span>
                          </h3>
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedVivaIdx((prev) => ({ ...prev, [key]: !prev[key] }))
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 shrink-0"
                          >
                            {showAns ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                            <span>{showAns ? 'Hide Answer' : 'Reveal Answer'}</span>
                          </button>
                        </div>

                        {showAns && (
                          <div className="space-y-2 pt-2 border-t border-indigo-400/15 text-sm text-indigo-50 leading-relaxed">
                            <p>{renderGlowingRichText(vq.answer)}</p>
                            {vq.examinerTrap && (
                              <div className="rounded-lg bg-rose-950/45 border border-rose-400/35 px-3 py-2 text-xs text-rose-100">
                                <span className="font-semibold text-rose-300 uppercase tracking-wide text-[10px] mr-1.5">
                                  Examiner Trap:
                                </span>
                                {renderGlowingRichText(vq.examinerTrap)}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {activeViva.highYieldPearls.length > 0 && (
                    <section className="rounded-xl bg-[#181d36] border border-indigo-400/20 p-4 space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                        High-Yield Viva Pearls
                      </h3>
                      <ul className="space-y-1.5 text-sm text-white leading-relaxed">
                        {activeViva.highYieldPearls.map((pearl, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="text-emerald-300 mt-0.5 shrink-0">•</span>
                            <span>{renderGlowingRichText(pearl)}</span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </div>
              </article>
            )}
          </div>
        )}

        {/* Quick Comparison Summary Table */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-gradient-to-r from-[#2e1446] to-[#4a1869] text-white flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-bold">{activeModule.comparison.title}</h2>
              <p className="text-xs text-purple-200">{activeModule.comparison.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setPdfPage(activeModule.pageCount)}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 transition-colors"
            >
              Jump to Summary Page ({activeModule.pageCount})
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="bg-purple-50 text-purple-950 border-b border-purple-200">
                  {activeModule.comparison.headers.map((header) => (
                    <th key={header} className="px-4 py-2.5 font-bold whitespace-nowrap">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {activeModule.comparison.rows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className={rIdx % 2 === 0 ? 'bg-white border-b border-slate-100' : 'bg-slate-50/70 border-b border-slate-100'}
                  >
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className={`px-4 py-2.5 align-top ${
                          cIdx === 0 ? 'font-semibold text-slate-900' : 'text-slate-700'
                        }`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {activeModule.comparison.summaryTip && (
            <div className="px-5 py-3 bg-purple-50/70 border-t border-purple-100 text-xs sm:text-sm text-purple-950 font-medium">
              <strong className="text-purple-800">Rapid Spotting Rule:</strong>{' '}
              {activeModule.comparison.summaryTip}
            </div>
          )}
        </section>
      </div>

      {/* Fullscreen PDF Modal */}
      {fullscreenOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/95 flex flex-col"
          role="dialog"
          aria-modal="true"
          aria-label={`${activeModule.title} fullscreen PDF viewer`}
        >
          <div className="h-14 px-4 sm:px-6 bg-[#121629] border-b border-purple-500/30 flex items-center justify-between gap-3 text-white shrink-0">
            <div className="min-w-0">
              <h2 className="text-sm font-bold truncate">{activeModule.title}</h2>
              <p className="text-[11px] text-purple-200 truncate">{activeModule.downloadFilename}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={activeModule.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 border border-white/20"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">New Tab</span>
              </a>
              <a
                href={activeModule.pdfUrl}
                download={activeModule.downloadFilename}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-500 text-white"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Download</span>
              </a>
              <button
                type="button"
                onClick={() => setFullscreenOpen(false)}
                aria-label="Close fullscreen PDF"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white"
              >
                <X className="w-4 h-4" />
                <span>Close</span>
              </button>
            </div>
          </div>
          <div className="flex-1 bg-slate-900">
            <object
              data={`${activeModule.pdfUrl}#page=${pdfPage}`}
              type="application/pdf"
              className="w-full h-full block"
            >
              <iframe
                title={`${activeModule.title} Fullscreen`}
                src={`${activeModule.pdfUrl}#page=${pdfPage}`}
                className="w-full h-full border-0"
              />
            </object>
          </div>
        </div>
      )}
    </div>
  );
}
