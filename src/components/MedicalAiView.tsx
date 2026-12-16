import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Loader2,
  Send,
  Settings,
  Square,
  Stethoscope,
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

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const mountedRef = useRef(true);
  const activeAbortRef = useRef<AbortController | null>(null);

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
      stopMedicalSpeech();
    };
  }, [triggerSpeech, welcomeText]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const handleBackToApp = () => {
    stopMedicalSpeech();
    setSpeakingMessageId(null);
    onClose();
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
      className="fixed inset-0 z-[9998] bg-slate-950 text-slate-100 flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Medical AI Assistant"
    >
      {/* Top Header */}
      <header className="relative h-16 px-4 sm:px-6 border-b border-slate-800 bg-slate-950 flex items-center justify-between gap-4 shrink-0">
        <button
          type="button"
          onClick={handleBackToApp}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-slate-200 hover:text-white hover:bg-slate-900 border border-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to App</span>
        </button>

        <div className="flex items-center gap-2.5 min-w-0">
          <Stethoscope className="w-5 h-5 text-teal-400 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-semibold text-white font-display leading-tight truncate">
              Medical AI
            </h1>
            <p className="text-xs text-slate-400 truncate">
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

      {/* Main Conversation Stream */}
      <main className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="max-w-4xl mx-auto space-y-6">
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

            return (
              <article
                key={msg.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 sm:p-6 space-y-5"
              >
                {(msg.referenceImages?.length || msg.svgDiagram) && (
                  <MedicalReferenceCard
                    images={msg.referenceImages}
                    svgMarkup={msg.svgDiagram}
                    title={msg.text}
                  />
                )}

                {sections && (
                  <div className="space-y-5">
                    {sections.definition && (
                      <section>
                        <h3 className="text-xs font-semibold tracking-wide text-teal-400 mb-1.5">
                          Definition
                        </h3>
                        <p className="text-sm sm:text-[15px] text-slate-100 leading-relaxed">
                          {sections.definition}
                        </p>
                      </section>
                    )}

                    {sections.keyConcepts.length > 0 && (
                      <section className="pt-4 border-t border-slate-800/80">
                        <h3 className="text-xs font-semibold tracking-wide text-sky-400 mb-2">
                          Anatomical / Physiological Basis
                        </h3>
                        <ul className="space-y-2 text-sm sm:text-[15px] text-slate-200 leading-relaxed">
                          {sections.keyConcepts.map((point, idx) => (
                            <li key={idx} className="flex items-start gap-2.5">
                              <span className="font-mono text-xs text-slate-400 mt-1 tabular-nums">
                                {String(idx + 1).padStart(2, '0')}.
                              </span>
                              <span>{point}</span>
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}

                    {sections.clinicalCorrelation && (
                      <section className="pt-4 border-t border-slate-800/80">
                        <h3 className="text-xs font-semibold tracking-wide text-amber-300 mb-1.5">
                          Clinical Correlation
                        </h3>
                        <p className="text-sm sm:text-[15px] text-slate-200 leading-relaxed">
                          {sections.clinicalCorrelation}
                        </p>
                      </section>
                    )}

                    {sections.examPoints.length > 0 && (
                      <section className="pt-4 border-t border-slate-800/80">
                        <h3 className="text-xs font-semibold tracking-wide text-emerald-300 mb-2">
                          High-Yield Exam Points
                        </h3>
                        <ul className="space-y-1.5 text-sm sm:text-[15px] text-slate-200 leading-relaxed">
                          {sections.examPoints.map((pearl, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span className="text-teal-400 mt-0.5">•</span>
                              <span>{pearl}</span>
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}
                  </div>
                )}

                <div className="pt-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-slate-400">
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
              </article>
            );
          })}

          {messages.length === 1 && !loading && (
            <section className="space-y-2.5">
              <h2 className="text-xs font-medium text-slate-400">
                Suggested Medical Topics
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {STARTER_TOPICS.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => void submitQuery(topic)}
                    className="text-left px-4 py-3 rounded-xl border border-slate-800 bg-slate-900/60 hover:bg-slate-900 hover:border-teal-600/50 text-sm text-slate-200 transition-colors"
                  >
                    {topic}
                  </button>
                ))}
              </div>
            </section>
          )}

          {loading && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex items-center gap-3 text-sm text-slate-300">
              <Loader2 className="w-4 h-4 text-teal-400 animate-spin shrink-0" />
              <span>Getting medical answer...</span>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>
      </main>

      {/* Bottom Query Composer */}
      <footer className="border-t border-slate-800 bg-slate-950 px-4 sm:px-6 py-3 shrink-0">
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
            className="flex-1 resize-none rounded-xl border border-slate-800 bg-slate-900 px-4 py-3 text-sm sm:text-base text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-500 max-h-32"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-45 disabled:pointer-events-none text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Ask AI</span>
          </button>
        </form>
      </footer>
    </div>
  );
}
