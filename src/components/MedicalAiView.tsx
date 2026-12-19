import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Loader2,
  Mic,
  MicOff,
  Send,
  Settings,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  adaptTanglishForTamilSpeech,
  buildAiChallengeComeback,
  buildMedicalRefusal,
  buildMedicalSystemInstruction,
  buildMedicalWelcome,
  fetchWikimediaMedicalImages,
  formatMedicalAiUserError,
  isAiChallengePrompt,
  MedicalAiModelMode,
  MedicalChatMessage,
  queryMedicalAiDirect,
  speakMedicalText,
  stopMedicalSpeech,
} from '../utils/medicalAiHelpers';
import { extractStudentFirstName } from '../utils/userNameParser';
import { useVoiceInput } from '../utils/useVoiceInput';
import {
  HudCornerBrackets,
  HudTelemetryPill,
  JarvisCoreOrb,
  JarvisCoreState,
} from './JarvisCoreOrb';
import { JarvisHologram3D } from './JarvisHologram3D';
import { MedicalReferenceCard } from './MedicalReferenceCard';

interface MedicalAiViewProps {
  onClose: () => void;
  studentName?: string;
  studentEmail?: string;
}

const STARTER_TOPICS = [
  'Circle of Willis & Berry Aneurysm',
  "Brachial Plexus & Erb's Palsy",
  'Cardiac Cycle & Wiggers Diagram',
  'Nephron Countercurrent Mechanism',
];

type PillVariant = 'purple' | 'red' | 'green' | 'amber';

const PILL_CLASS_MAP: Record<PillVariant, string> = {
  purple:
    'inline-flex items-center px-2 py-0.5 mx-0.5 rounded-full text-xs font-semibold border bg-purple-500/20 text-purple-200 border-purple-400/40 shadow-[0_0_10px_rgba(168,85,247,0.25)] align-baseline',
  red: 'inline-flex items-center px-2 py-0.5 mx-0.5 rounded-full text-xs font-semibold border bg-rose-500/20 text-rose-200 border-rose-400/40 shadow-[0_0_10px_rgba(244,63,94,0.25)] align-baseline',
  green:
    'inline-flex items-center px-2 py-0.5 mx-0.5 rounded-full text-xs font-semibold border bg-emerald-500/20 text-emerald-200 border-emerald-400/40 shadow-[0_0_10px_rgba(16,185,129,0.25)] align-baseline',
  amber:
    'inline-flex items-center px-2 py-0.5 mx-0.5 rounded-full text-xs font-semibold border bg-amber-500/20 text-amber-200 border-amber-400/40 shadow-[0_0_10px_rgba(245,158,11,0.25)] align-baseline',
};

function normalizePillColor(raw: string): PillVariant {
  const lower = raw.toLowerCase();
  if (lower === 'red' || lower === 'crimson' || lower === 'rose') return 'red';
  if (lower === 'green' || lower === 'emerald') return 'green';
  if (lower === 'amber' || lower === 'gold' || lower === 'yellow') return 'amber';
  return 'purple';
}

function renderBoldSegments(segment: string, keyPrefix: string): React.ReactNode {
  const boldParts = segment.split(/(\*\*[^*]+\*\*)/g);
  return boldParts.map((part, idx) => {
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

function renderRichMedicalText(text: string): React.ReactNode {
  if (!text) return null;
  const pillRegex = /\[pill:([a-z]+):([^\]]+)\]/gi;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIdx = 0;

  while ((match = pillRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const plainChunk = text.slice(lastIndex, match.index);
      nodes.push(
        <React.Fragment key={`seg-${tokenIdx++}`}>
          {renderBoldSegments(plainChunk, `seg-${tokenIdx}`)}
        </React.Fragment>
      );
    }

    const variant = normalizePillColor(match[1]);
    const label = match[2].trim();
    if (label) {
      nodes.push(
        <span key={`pill-${tokenIdx++}`} className={PILL_CLASS_MAP[variant]}>
          {label}
        </span>
      );
    }
    lastIndex = pillRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    const trailing = text.slice(lastIndex);
    nodes.push(
      <React.Fragment key={`seg-${tokenIdx++}`}>
        {renderBoldSegments(trailing, `seg-${tokenIdx}`)}
      </React.Fragment>
    );
  }

  return nodes.length > 0 ? nodes : text;
}

export function MedicalAiView({ onClose, studentName, studentEmail }: MedicalAiViewProps) {
  const studentFirstName = extractStudentFirstName(
    studentName ?? auth.currentUser?.displayName ?? undefined,
    studentEmail ?? auth.currentUser?.email ?? undefined
  );
  const [welcomeText] = useState<string>(() => buildMedicalWelcome(studentFirstName));
  const [messages, setMessages] = useState<MedicalChatMessage[]>(() => [
    {
      id: 'welcome-msg',
      role: 'assistant',
      text: welcomeText,
      spokenText: welcomeText,
      isWelcome: true,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [modelMode, setModelMode] = useState<MedicalAiModelMode>('fast');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  const voiceInput = useVoiceInput((transcript) => setInput(transcript));

  const hasUserMessages = messages.some((m) => m.role === 'user');
  const jarvisState: JarvisCoreState = loading
    ? 'thinking'
    : voiceInput.isListening
      ? 'listening'
      : speakingMessageId !== null
        ? 'speaking'
        : 'idle';

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const mountedRef = useRef(true);
  const activeAbortRef = useRef<AbortController | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const triggerSpeech = useCallback(
    (messageId: string, textToSpeak: string, isRoast = false) => {
      if (mutedRef.current) return;
      speakMedicalText(textToSpeak, {
        muted: mutedRef.current,
        isRoast,
        onStart: () => setSpeakingMessageId(messageId),
        onEnd: () =>
          setSpeakingMessageId((curr) => (curr === messageId ? null : curr)),
      });
    },
    []
  );

  // Automatically speak the welcome message on open and stop speech / pending requests on unmount
  useEffect(() => {
    mountedRef.current = true;
    triggerSpeech('welcome-msg', welcomeText);
    return () => {
      mountedRef.current = false;
      activeAbortRef.current?.abort();
      activeAbortRef.current = null;
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      stopMedicalSpeech();
    };
  }, [triggerSpeech, welcomeText]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const handleBackToApp = () => {
    if (isClosing) return;
    voiceInput.stopListening();
    stopMedicalSpeech();
    setSpeakingMessageId(null);
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 190);
  };

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      if (next) {
        stopMedicalSpeech();
        setSpeakingMessageId(null);
      }
      return next;
    });
  };

  const handleBubbleSpeechToggle = (msg: MedicalChatMessage) => {
    if (speakingMessageId === msg.id) {
      stopMedicalSpeech();
      setSpeakingMessageId(null);
      return;
    }
    const text = msg.spokenText || msg.text;
    if (!text) return;
    speakMedicalText(text, {
      muted: false,
      isRoast: Boolean(msg.isRoast || msg.isRefusal),
      onStart: () => setSpeakingMessageId(msg.id),
      onEnd: () =>
        setSpeakingMessageId((curr) => (curr === msg.id ? null : curr)),
    });
  };

  const submitQuery = async (rawPrompt: string) => {
    const trimmed = rawPrompt.trim();
    if (!trimmed || loading) return;

    stopMedicalSpeech();
    setSpeakingMessageId(null);
    setSettingsOpen(false);
    setInput('');

    const userMsg: MedicalChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const historyPayload = messages
      .filter((m) => !m.isWelcome && !m.isError)
      .slice(-6)
      .map((m) => ({
        role: m.role,
        text:
          m.role === 'assistant'
            ? m.spokenText || m.sections?.definition || m.text
            : m.text,
      }));

    setMessages((prev) => [...prev, userMsg]);

    if (isAiChallengePrompt(trimmed)) {
      const comebackText = buildAiChallengeComeback(studentFirstName);
      const spokenRoast = adaptTanglishForTamilSpeech(comebackText);
      const instantRefusalMsg: MedicalChatMessage = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        text: comebackText,
        spokenText: spokenRoast,
        isRefusal: true,
        isRoast: true,
        modelUsed: 'instant-local',
        fallbackUsed: false,
      };
      setMessages((prev) => [...prev, instantRefusalMsg]);
      triggerSpeech(instantRefusalMsg.id, spokenRoast, true);
      return;
    }

    setLoading(true);

    const controller = new AbortController();
    activeAbortRef.current = controller;
    let didTimeout = false;
    const timeoutId = window.setTimeout(() => {
      didTimeout = true;
      controller.abort();
    }, 20000);

    try {
      const data = await queryMedicalAiDirect({
        message: trimmed,
        modelMode,
        history: historyPayload,
        username: studentFirstName,
        systemInstruction: buildMedicalSystemInstruction(studentFirstName),
        signal: controller.signal,
      });

      if (!mountedRef.current) return;

      if (!data.isMedical) {
        const refusalText = data.refusalMessage || buildMedicalRefusal(studentFirstName, trimmed);
        const spokenRoast = data.spokenText || refusalText;
        const refusalMsg: MedicalChatMessage = {
          id: `ai-${Date.now()}`,
          role: 'assistant',
          text: refusalText,
          spokenText: spokenRoast,
          isRefusal: true,
          isRoast: data.isRoast ?? true,
          modelUsed: data.modelUsed,
          fallbackUsed: Boolean(data.fallbackUsed),
        };
        setMessages((prev) => [...prev, refusalMsg]);
        triggerSpeech(refusalMsg.id, spokenRoast, true);
        return;
      }

      const answerId = `ai-${Date.now()}`;
      const answerMsg: MedicalChatMessage = {
        id: answerId,
        role: 'assistant',
        text: trimmed,
        modelUsed: data.modelUsed,
        fallbackUsed: Boolean(data.fallbackUsed),
        imageSearchQuery: data.imageSearchQuery,
        referenceImages: data.referenceImages,
        sections: data.sections,
        spokenText: data.spokenText,
        svgDiagram: data.svgDiagram,
      };

      // Render Gemini's text explanation immediately and load Wikimedia reference image in background
      setMessages((prev) => [...prev, answerMsg]);
      if (data.spokenText) {
        triggerSpeech(answerId, data.spokenText);
      }

      if (data.imageSearchQuery) {
        void fetchWikimediaMedicalImages(data.imageSearchQuery, trimmed)
          .then((imgs) => {
            if (!mountedRef.current || imgs.length === 0) return;
            setMessages((prev) =>
              prev.map((m) => (m.id === answerId ? { ...m, referenceImages: imgs } : m))
            );
          })
          .catch(() => {
            // Keep local SVG schematic smoothly without blocking or surfacing image fetch errors
          });
      }
    } catch (err) {
      if (!mountedRef.current) return;
      const errText = didTimeout
        ? 'MedPlus AI request timed out after 20 seconds. Please check your connection and try again.'
        : formatMedicalAiUserError(err);
      const errMsg: MedicalChatMessage = {
        id: `err-${Date.now()}`,
        role: 'assistant',
        text: errText,
        isError: true,
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      window.clearTimeout(timeoutId);
      if (activeAbortRef.current === controller) {
        activeAbortRef.current = null;
      }
      setLoading(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitQuery(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitQuery(input);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-[9998] bg-[#040816] text-slate-100 flex flex-col ${
        isClosing ? 'jarvis-panel-exit' : 'jarvis-panel-enter'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Medical AI Assistant"
    >
      <HudCornerBrackets tone={jarvisState === 'thinking' ? 'amber' : 'cyan'} className="z-20" />

      {/* Top Holographic Jarvis HUD Header */}
      <header className="relative h-16 px-4 sm:px-6 border-b border-cyan-500/25 bg-gradient-to-r from-[#060d22] via-[#0b1330] to-[#110e2d] flex items-center justify-between gap-3 shrink-0 shadow-[0_6px_28px_rgba(0,240,255,0.08)]">
        <button
          type="button"
          onClick={handleBackToApp}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-slate-200 hover:text-white hover:bg-cyan-500/10 border border-cyan-400/25 transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Back to App</span>
        </button>

        <div className="flex items-center gap-3 min-w-0">
          <JarvisCoreOrb state={jarvisState} size={46} />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg font-semibold text-white font-display leading-tight truncate">
                Medical AI
              </h1>
              <span className="hidden md:inline-flex">
                <HudTelemetryPill prefix="JARVIS HUD" state={jarvisState} />
              </span>
            </div>
            <p className="text-xs text-cyan-200/75 truncate">
              {modelMode === 'deep' ? 'Deep Reasoning Mode' : 'High-Quota Fast Mode'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute voice responses' : 'Mute voice responses'}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
              muted
                ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                : 'bg-teal-950/60 border-teal-700/50 text-teal-300 hover:bg-teal-900/60'
            }`}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span className="hidden sm:inline">{muted ? 'Muted' : 'Voice On'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen((prev) => !prev)}
            aria-label="Medical AI model settings"
            aria-expanded={settingsOpen}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-900 border border-slate-800 transition-colors"
          >
            {settingsOpen ? <X className="w-4 h-4" /> : <Settings className="w-4 h-4" />}
          </button>
        </div>

        {settingsOpen && (
          <div className="absolute right-4 sm:right-6 top-16 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-xl z-20">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-white font-display">
                Reasoning Model
              </h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label="Close settings"
                className="p-1 text-slate-400 hover:text-white rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setModelMode('fast');
                  setSettingsOpen(false);
                }}
                className={`w-full text-left p-3 rounded-lg border transition-colors ${
                  modelMode === 'fast'
                    ? 'bg-teal-950/60 border-teal-500/60 text-white'
                    : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="text-sm font-medium">Fast / High-Quota</div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Uses standard generateContent with gemini-3.5-flash-lite (20s timeout) and fallback to gemini-3.8-flash.
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setModelMode('deep');
                  setSettingsOpen(false);
                }}
                className={`w-full text-left p-3 rounded-lg border transition-colors ${
                  modelMode === 'deep'
                    ? 'bg-teal-950/60 border-teal-500/60 text-white'
                    : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="text-sm font-medium">Balanced Clinical</div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Uses structured MBBS explanations via gemini-3.5-flash-lite (20s timeout) with fallback to gemini-3.8-flash.
                </div>
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Conversation Stream with Interactive 3D X/Y/Z Hologram -> Ambient Stage */}
      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
        <JarvisHologram3D state={jarvisState} ambient={hasUserMessages} />
        <main
          className={`relative z-10 flex-1 overflow-y-auto px-4 sm:px-6 py-6 ${
            !hasUserMessages ? 'pointer-events-none' : 'pointer-events-auto'
          }`}
        >
          <div className={`max-w-4xl mx-auto ${!hasUserMessages ? 'min-h-full flex flex-col' : 'space-y-6'}`}>
            <div className="space-y-6 pointer-events-auto">
              {messages.map((msg) => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl bg-teal-950/60 border border-teal-800/60 px-4 py-3 text-sm sm:text-base text-slate-100 leading-relaxed">
                    {msg.text}
                  </div>
                </div>
              );
            }

            if (msg.isWelcome || msg.isRefusal || msg.isError) {
              const isSpeaking = speakingMessageId === msg.id;
              return (
                <div
                  key={msg.id}
                  className={`rounded-2xl border p-4 sm:p-5 ${
                    msg.isError
                      ? 'bg-red-950/30 border-red-900/60 text-red-200'
                      : msg.isRefusal
                        ? 'bg-amber-950/25 border-amber-800/50 text-amber-100'
                        : 'bg-slate-900 border-slate-800 text-slate-100'
                  }`}
                >
                  <p className="text-sm sm:text-base leading-relaxed">{msg.text}</p>
                  {!msg.isError && (
                    <div className="mt-3 pt-3 border-t border-slate-800/80 flex items-center justify-between gap-3">
                      <span className="text-xs text-slate-400">
                        {msg.isRefusal ? 'Medical-only access policy' : 'MedPlus AI Assistant'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleBubbleSpeechToggle(msg)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors whitespace-nowrap shrink-0"
                      >
                        {isSpeaking ? (
                          <>
                            <Square className="w-3.5 h-3.5" />
                            <span>Stop</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Listen</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              );
            }

            const isSpeaking = speakingMessageId === msg.id;
            const sections = msg.sections;
            const examImportanceLabel =
              sections?.examImportance?.trim() || '★★★ High-Yield / Long Essay';

            return (
              <article
                key={msg.id}
                className="rounded-2xl border border-indigo-400/25 bg-[#121629] p-4 sm:p-6 space-y-5 text-white shadow-[0_14px_40px_rgba(6,8,22,0.65)]"
              >
                {/* Top Exam-Importance Badge Row */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-indigo-400/15">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold tracking-wide border border-amber-400/40 bg-amber-500/15 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.22)]">
                    {examImportanceLabel}
                  </span>
                  <span className="text-xs font-medium text-indigo-200/80 truncate max-w-full sm:max-w-[60%]">
                    {msg.text}
                  </span>
                </div>

                {(msg.referenceImages?.length || msg.svgDiagram) && (
                  <MedicalReferenceCard
                    images={msg.referenceImages}
                    svgMarkup={msg.svgDiagram}
                    title={msg.text}
                  />
                )}

                {sections && (
                  <div className="space-y-4">
                    {/* Prominent Full-Width Highlighted Summary Callout Banner */}
                    {sections.definition && (
                      <section className="rounded-xl border border-purple-500/50 bg-purple-950/40 p-4 sm:p-5 shadow-[0_0_24px_rgba(168,85,247,0.14)]">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-purple-300 mb-1.5">
                          Core Summary &amp; Definition
                        </div>
                        <p className="text-sm sm:text-[15px] text-white leading-relaxed">
                          {renderRichMedicalText(sections.definition)}
                        </p>
                      </section>
                    )}

                    {/* Subtle ▼ Breakdown Divider */}
                    {(sections.keyConcepts.length > 0 ||
                      sections.clinicalCorrelation ||
                      sections.examPoints.length > 0) && (
                      <div className="flex items-center gap-3 py-0.5 select-none" aria-hidden="true">
                        <div className="h-px flex-1 bg-purple-500/35" />
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-purple-300/90">
                          <span>▼</span>
                          <span>Exam Breakdown</span>
                        </span>
                        <div className="h-px flex-1 bg-purple-500/35" />
                      </div>
                    )}

                    {/* Organized A, B, C Sections with Continuous Glowing Left-Accent Line */}
                    {(sections.keyConcepts.length > 0 ||
                      sections.clinicalCorrelation ||
                      sections.examPoints.length > 0) && (
                      <div className="border-l-2 border-purple-400 shadow-[-2px_0_12px_rgba(192,132,252,0.28)] pl-4 sm:pl-5 space-y-4">
                        {sections.keyConcepts.length > 0 && (
                          <section className="rounded-xl bg-[#181d36] border border-indigo-400/20 p-4 space-y-2.5">
                            <h3 className="text-xs font-bold tracking-wide uppercase text-purple-300 flex items-center gap-2">
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-purple-500/25 border border-purple-400/40 text-purple-100 text-[11px]">
                                A
                              </span>
                              <span>Classifications, Anatomy &amp; Mechanisms</span>
                            </h3>
                            <ul className="space-y-2.5 text-sm sm:text-[15px] text-white leading-relaxed">
                              {sections.keyConcepts.map((point, idx) => (
                                <li key={idx} className="flex items-start gap-2.5">
                                  <span className="font-mono text-xs text-purple-300/90 mt-1 tabular-nums shrink-0">
                                    {String(idx + 1).padStart(2, '0')}.
                                  </span>
                                  <span>{renderRichMedicalText(point)}</span>
                                </li>
                              ))}
                            </ul>
                          </section>
                        )}

                        {sections.clinicalCorrelation && (
                          <section className="rounded-xl bg-[#181d36] border border-indigo-400/20 p-4 space-y-2">
                            <h3 className="text-xs font-bold tracking-wide uppercase text-rose-300 flex items-center gap-2">
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-rose-500/20 border border-rose-400/40 text-rose-100 text-[11px]">
                                B
                              </span>
                              <span>Clinical Correlation &amp; Applied Pathology</span>
                            </h3>
                            <p className="text-sm sm:text-[15px] text-white leading-relaxed">
                              {renderRichMedicalText(sections.clinicalCorrelation)}
                            </p>
                          </section>
                        )}

                        {sections.examPoints.length > 0 && (
                          <section className="rounded-xl bg-[#181d36] border border-indigo-400/20 p-4 space-y-2.5">
                            <h3 className="text-xs font-bold tracking-wide uppercase text-amber-300 flex items-center gap-2">
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-100 text-[11px]">
                                C
                              </span>
                              <span>High-Yield Exam &amp; Viva Pearls</span>
                            </h3>
                            <ul className="space-y-2 text-sm sm:text-[15px] text-white leading-relaxed">
                              {sections.examPoints.map((pearl, idx) => (
                                <li key={idx} className="flex items-start gap-2.5">
                                  <span className="text-emerald-300 mt-0.5 shrink-0">•</span>
                                  <span>{renderRichMedicalText(pearl)}</span>
                                </li>
                              ))}
                            </ul>
                          </section>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-3.5 border-t border-indigo-400/15 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-indigo-200/75">
                    <span>{msg.modelUsed || 'gemini-3.5-flash-lite'}</span>
                    {msg.fallbackUsed && (
                      <>
                        <span className="mx-1.5">·</span>
                        <span>Quota fallback active</span>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleBubbleSpeechToggle(msg)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#181d36] hover:bg-indigo-900/70 border border-indigo-400/25 text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    {isSpeaking ? (
                      <>
                        <Square className="w-3.5 h-3.5" />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Listen</span>
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}

            </div>

          {!hasUserMessages && !loading && (
            <div className="mt-auto pt-4 flex flex-col gap-5">
              {/* Open interactive 3D viewport window — drag X/Y/Z or pinch/scroll zoom directly */}
              <div className="min-h-[280px] sm:min-h-[340px] flex flex-col items-center justify-end gap-1.5 pb-1 pointer-events-none select-none">
                <HudTelemetryPill prefix="JARVIS HUD" state={jarvisState} />
                <span className="text-[10px] font-mono tracking-[0.14em] uppercase text-cyan-200/70">
                  Drag to rotate X / Y / Z · Pinch or scroll to zoom
                </span>
              </div>

              <section className="space-y-2.5 pointer-events-auto">
                <h2 className="text-xs font-medium text-cyan-200/75 text-center sm:text-left">
                  Suggested Medical Topics
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {STARTER_TOPICS.map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => void submitQuery(topic)}
                      className="text-left px-4 py-3 rounded-xl border border-cyan-400/20 bg-[#081026]/80 backdrop-blur-sm hover:bg-[#0e1a3a]/90 hover:border-cyan-400/55 text-sm text-slate-100 transition-colors"
                    >
                      {topic}
                    </button>
                  ))}
                </div>
              </section>
            </div>
          )}

          {loading && (
            <div className="relative mt-6 rounded-2xl border border-amber-400/40 bg-[#0d1329]/95 p-4 flex items-center gap-4 text-sm text-amber-100 shadow-[0_0_28px_rgba(245,158,11,0.16)]">
              <HudCornerBrackets tone="amber" />
              <JarvisCoreOrb state="thinking" size={44} />
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-white">Getting medical answer...</span>
                  <HudTelemetryPill prefix="JARVIS HUD" state="thinking" />
                </div>
                <p className="text-xs text-amber-200/75">Synthesizing structured MBBS study notes</p>
              </div>
            </div>
          )}

          <div ref={scrollEndRef} />
          </div>
        </main>
      </div>

      {/* Bottom Query Composer */}
      <footer className="border-t border-cyan-500/20 bg-[#050a1c] px-4 sm:px-6 py-3 shrink-0">
        <form
          onSubmit={handleFormSubmit}
          className="max-w-4xl mx-auto flex items-end gap-2.5"
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            placeholder="Ask any medical, anatomy, physiology, pathology, or MBBS question..."
            aria-label="Ask a medical question"
            className="flex-1 resize-none rounded-xl border border-cyan-400/25 bg-[#0c142d] px-4 py-3 text-sm sm:text-base text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-400 max-h-32"
          />
          {voiceInput.supported && (
            <button
              type="button"
              onClick={voiceInput.toggleListening}
              disabled={loading}
              aria-label={voiceInput.isListening ? 'Stop voice input' : 'Start voice input'}
              title={voiceInput.isListening ? 'Stop voice input' : 'Voice input'}
              className={`inline-flex items-center justify-center p-3 rounded-xl border transition-all shrink-0 disabled:opacity-45 ${
                voiceInput.isListening
                  ? 'border-cyan-300 bg-cyan-500/25 text-cyan-100 shadow-[0_0_16px_rgba(0,240,255,0.45)]'
                  : 'border-cyan-400/25 bg-[#0c142d] text-cyan-200 hover:bg-cyan-500/15'
              }`}
            >
              {voiceInput.isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          )}
          <button
            type="submit"
            disabled={!input.trim() || loading}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-cyan-600 to-violet-600 hover:from-cyan-500 hover:to-violet-500 disabled:opacity-45 disabled:pointer-events-none text-white text-sm font-semibold shadow-[0_0_18px_rgba(0,240,255,0.22)] transition-all whitespace-nowrap shrink-0"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span className="hidden sm:inline">Ask AI</span>
          </button>
        </form>
      </footer>
    </div>
  );
}
