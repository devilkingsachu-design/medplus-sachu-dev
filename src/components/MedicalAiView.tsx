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
import * as THREE from 'three';
import { auth } from '../firebase';
import {
  ActiveThemeColorRefValue,
  getNextColorOverride,
  getOverrideButtonLabel,
  HologramColorOverride,
  resolveHologramTheme,
} from '../utils/jarvisThemePalette';
import {
  buildMedicalSystemInstruction,
  buildMedicalWelcome,
  fetchWikimediaMedicalImages,
  formatMedicalAiUserError,
  MedicalAiModelMode,
  MedicalChatMessage,
  queryMedicalAiDirect,
  speakMedicalText,
  stopMedicalSpeech,
} from '../utils/medicalAiHelpers';
import { ensureUltronVoicesListener } from '../utils/ultronAudioEngine';
import { extractStudentFirstName } from '../utils/userNameParser';
import { useMedPlusBootAudio } from '../utils/medPlusBootAudio';
import { useHandGestureControl } from '../utils/useHandGestureControl';
import { useVoiceInput } from '../utils/useVoiceInput';
import {
  JarvisIsolateTarget,
  JarvisNavTarget,
  parseJarvisVoiceCommand,
  speakJarvisReply,
  stopJarvisSpeech,
  useJarvisLiveLoop,
} from '../utils/jarvisVoiceCommands';
import { HandTrackingHudPreview } from './HandTrackingHudPreview';
import {
  HudCornerBrackets,
  HudTelemetryPill,
  JarvisCoreOrb,
  JarvisCoreState,
} from './JarvisCoreOrb';
import { JarvisHologram3D } from './JarvisHologram3D';
import { JarvisTelemetryHud } from './JarvisTelemetryHud';
import { SyntaxOverdriveTerminal } from './SyntaxOverdriveTerminal';
import { OwnerPinModal } from './OwnerPinModal';
import {
  ACCESS_DENIED_MESSAGE,
  checkOwnerProtocolAccess,
  type SecretProtocol,
} from '../utils/ownerAccessLock';
import {
  useMedPlusBootSequence,
  WakingTelemetryText,
} from './MedPlusBootEffects';
import { MedicalReferenceCard } from './MedicalReferenceCard';
import { SatanOverdriveTerminal } from './SatanOverdriveTerminal';
import { UltronVisorEyes } from './UltronVisorEyes';

interface MedicalAiViewProps {
  onClose: () => void;
  studentName?: string;
  studentEmail?: string;
  initialVoicePrompt?: { id: number; text: string } | null;
  onConsumeVoicePrompt?: () => void;
  onSpeakingChange?: (speaking: boolean) => void;
  onManualListeningChange?: (listening: boolean) => void;
  onVoiceNavigate?: (tab: JarvisNavTarget, isolateTarget?: JarvisIsolateTarget) => void;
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

export function MedicalAiView({
  onClose,
  studentName,
  studentEmail,
  initialVoicePrompt = null,
  onConsumeVoicePrompt,
  onSpeakingChange,
  onManualListeningChange,
  onVoiceNavigate,
}: MedicalAiViewProps) {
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

  const [colorOverride, setColorOverride] = useState<HologramColorOverride>('auto');
  const [satanActive, setSatanActive] = useState(false);
  const [syntaxActive, setSyntaxActive] = useState(false);
  const [pendingPinProtocol, setPendingPinProtocol] = useState<SecretProtocol | null>(null);
  const allowSatanVoiceRef = useRef(false);
  const attemptOpenProtocol = (protocol: SecretProtocol) => {
    setInput('');
    setSettingsOpen(false);
    stopMedicalSpeech();
    stopJarvisSpeech();
    setSpeakingMessageId(null);
    const access = checkOwnerProtocolAccess(studentEmail);
    if (access === 'allowed') {
      if (protocol === 'satan') {
        setSyntaxActive(false);
        setSatanActive(true);
      } else {
        setSatanActive(false);
        setSyntaxActive(true);
      }
      return;
    }
    if (access === 'needs_pin') {
      setPendingPinProtocol(protocol);
      return;
    }
    showJarvisNotice(ACCESS_DENIED_MESSAGE);
  };
  const voiceInput = useVoiceInput((transcript) => {
    const spokenCmd = parseJarvisVoiceCommand(transcript);
    if (spokenCmd?.kind === 'call_satan') {
      attemptOpenProtocol('satan');
      return;
    }
    if (spokenCmd?.kind === 'call_syntax') {
      attemptOpenProtocol('syntax');
      return;
    }
    setInput(transcript);
  });
  const handControl = useHandGestureControl();
  const [jarvisNotice, setJarvisNotice] = useState<{ label: string; url?: string } | null>(null);
  const jarvisNoticeTimerRef = useRef<number | null>(null);

  const jarvisLive = useJarvisLiveLoop({
    paused:
      loading ||
      speakingMessageId !== null ||
      voiceInput.isListening ||
      satanActive ||
      syntaxActive ||
      pendingPinProtocol !== null,
    onUtterance: (transcript) => {
      allowSatanVoiceRef.current = true;
      void submitQueryRef.current(transcript);
    },
  });

  const hasUserMessages = messages.some((m) => m.role === 'user');
  const { stage: bootStage } = useMedPlusBootSequence(hasUserMessages);
  useMedPlusBootAudio(muted, hasUserMessages);
  const coreRevealed = bootStage === 'ready' || hasUserMessages;
  const jarvisState: JarvisCoreState = loading
    ? 'thinking'
    : voiceInput.isListening || jarvisLive.isListening
      ? 'listening'
      : speakingMessageId !== null
        ? 'speaking'
        : 'idle';

  const resolvedTheme = resolveHologramTheme(jarvisState, handControl.enabled, colorOverride);
  const activeThemeColorRef = useRef<ActiveThemeColorRefValue>({
    primary: new THREE.Color(resolvedTheme.primaryHex),
    secondary: new THREE.Color(resolvedTheme.secondaryHex),
    cssHex: resolvedTheme.cssHex,
  });

  useEffect(() => {
    activeThemeColorRef.current.primary.set(resolvedTheme.primaryHex);
    activeThemeColorRef.current.secondary.set(resolvedTheme.secondaryHex);
    activeThemeColorRef.current.cssHex = resolvedTheme.cssHex;
  }, [resolvedTheme.primaryHex, resolvedTheme.secondaryHex, resolvedTheme.cssHex]);

  // Switch viewport to Desktop Mode ONLY while MedicalAiView is open; restore mobile viewport on exit
  useEffect(() => {
    const meta = document.querySelector('meta[name="viewport"]');
    if (!meta) return;
    const count = Number(document.documentElement.dataset.aiDesktopCount || '0') + 1;
    document.documentElement.dataset.aiDesktopCount = String(count);
    meta.setAttribute('content', 'width=1280, initial-scale=0.35, maximum-scale=5.0');
    return () => {
      const next = Math.max(0, Number(document.documentElement.dataset.aiDesktopCount || '1') - 1);
      document.documentElement.dataset.aiDesktopCount = String(next);
      if (next === 0) {
        meta.setAttribute('content', 'width=device-width, initial-scale=1.0, maximum-scale=5.0');
      }
    };
  }, []);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const mountedRef = useRef(true);
  const activeAbortRef = useRef<AbortController | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const hadInitialVoicePromptRef = useRef<boolean>(Boolean(initialVoicePrompt?.text?.trim()));
  const lastHandledVoicePromptIdRef = useRef<number | null>(null);
  const submitQueryRef = useRef<(rawPrompt: string) => Promise<void>>(async () => undefined);

  const triggerSpeech = useCallback(
    (messageId: string, textToSpeak: string, forceJarvisVoice = false) => {
      if (mutedRef.current) return;
      ensureUltronVoicesListener();
      if (forceJarvisVoice) {
        stopMedicalSpeech();
        speakJarvisReply(textToSpeak, {
          onStart: () => setSpeakingMessageId(messageId),
          onEnd: () =>
            setSpeakingMessageId((curr) => (curr === messageId ? null : curr)),
        });
        return;
      }
      speakMedicalText(textToSpeak, {
        muted: mutedRef.current,
        onStart: () => setSpeakingMessageId(messageId),
        onEnd: () =>
          setSpeakingMessageId((curr) => (curr === messageId ? null : curr)),
      });
    },
    []
  );

  // Sync speaking / manual listening state upward so global wake-word listener pauses cleanly
  useEffect(() => {
    onSpeakingChange?.(speakingMessageId !== null);
  }, [speakingMessageId, onSpeakingChange]);

  useEffect(() => {
    onManualListeningChange?.(voiceInput.isListening || jarvisLive.liveEnabled);
  }, [voiceInput.isListening, jarvisLive.liveEnabled, onManualListeningChange]);

  // Automatically speak the welcome message on open (unless launched with a spoken question) and clean up on unmount
  useEffect(() => {
    mountedRef.current = true;
    ensureUltronVoicesListener();
    if (!hadInitialVoicePromptRef.current) {
      triggerSpeech('welcome-msg', welcomeText);
    }
    return () => {
      mountedRef.current = false;
      activeAbortRef.current?.abort();
      activeAbortRef.current = null;
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      if (jarvisNoticeTimerRef.current !== null) {
        window.clearTimeout(jarvisNoticeTimerRef.current);
      }
      onSpeakingChange?.(false);
      onManualListeningChange?.(false);
      stopMedicalSpeech();
      stopJarvisSpeech();
    };
  }, [triggerSpeech, welcomeText, onSpeakingChange, onManualListeningChange]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const handleBackToApp = () => {
    if (isClosing) return;
    jarvisLive.disableLive();
    voiceInput.stopListening();
    stopMedicalSpeech();
    stopJarvisSpeech();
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
    ensureUltronVoicesListener();
    speakMedicalText(text, {
      muted: false,
      onStart: () => setSpeakingMessageId(msg.id),
      onEnd: () =>
        setSpeakingMessageId((curr) => (curr === msg.id ? null : curr)),
    });
  };

  const showJarvisNotice = (label: string, url?: string) => {
    setJarvisNotice({ label, url });
    if (jarvisNoticeTimerRef.current !== null) {
      window.clearTimeout(jarvisNoticeTimerRef.current);
    }
    jarvisNoticeTimerRef.current = window.setTimeout(() => {
      setJarvisNotice(null);
    }, 7000);
  };

  const submitQuery = async (rawPrompt: string) => {
    const trimmed = rawPrompt.trim();
    if (trimmed.toLowerCase() === '/satan') {
      attemptOpenProtocol('satan');
      return;
    }
    if (trimmed.toLowerCase() === '/syntax') {
      attemptOpenProtocol('syntax');
      return;
    }
    if (!trimmed || loading) return;

    // Intercept Jarvis Live external launchers, navigation, hologram & mute commands BEFORE Gemini
    const cmd = parseJarvisVoiceCommand(trimmed);
    if (cmd) {
      setInput('');
      setSettingsOpen(false);
      if (cmd.kind === 'stop_talking') {
        stopMedicalSpeech();
        stopJarvisSpeech();
        setSpeakingMessageId(null);
        showJarvisNotice('Voice muted.');
        return;
      }
      if (cmd.kind === 'call_satan') {
        const fromVoice = allowSatanVoiceRef.current;
        allowSatanVoiceRef.current = false;
        if (!fromVoice) {
          return;
        }
        attemptOpenProtocol('satan');
        return;
      }
      if (cmd.kind === 'call_syntax') {
        const fromVoice = allowSatanVoiceRef.current;
        allowSatanVoiceRef.current = false;
        if (!fromVoice) {
          return;
        }
        attemptOpenProtocol('syntax');
        return;
      }
      if (cmd.kind === 'exit_satan') {
        setSatanActive(false);
        showJarvisNotice('Returned to Jarvis Core.');
        return;
      }
      if (cmd.kind === 'exit_syntax') {
        setSyntaxActive(false);
        showJarvisNotice('Returned to Jarvis Core.');
        return;
      }
      if (cmd.kind === 'hand_control') {
        if (cmd.enabled && !handControl.enabled) handControl.toggleEnabled();
        if (!cmd.enabled && handControl.enabled) handControl.toggleEnabled();
        showJarvisNotice(cmd.speech);
        if (!mutedRef.current) {
          speakJarvisReply(cmd.speech, {
            onStart: () => setSpeakingMessageId('jarvis-cmd'),
            onEnd: () => setSpeakingMessageId(null),
          });
        }
        return;
      }
      if (cmd.kind === 'external_open') {
        showJarvisNotice(`Opening ${cmd.label}`, cmd.url);
        try {
          window.open(cmd.url, '_blank', 'noopener,noreferrer');
        } catch {
          // Clickable link remains visible in HUD notice
        }
        if (!mutedRef.current) {
          speakJarvisReply(cmd.speech, {
            onStart: () => setSpeakingMessageId('jarvis-cmd'),
            onEnd: () => setSpeakingMessageId(null),
          });
        }
        return;
      }
      if (cmd.kind === 'navigate') {
        showJarvisNotice(cmd.speech);
        if (!mutedRef.current) {
          speakJarvisReply(cmd.speech);
        }
        jarvisLive.disableLive();
        onVoiceNavigate?.(cmd.tab, cmd.isolateTarget);
        return;
      }
    }

    stopMedicalSpeech();
    stopJarvisSpeech();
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

      // Render Gemini's explanation immediately and load Wikimedia reference image in background if applicable
      setMessages((prev) => [...prev, answerMsg]);
      if (data.spokenText) {
        triggerSpeech(answerId, data.spokenText, jarvisLive.liveEnabled);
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

  submitQueryRef.current = submitQuery;

  // Auto-submit any spoken question captured by global "Hey MedPlus" wake-word activation
  useEffect(() => {
    if (!initialVoicePrompt) return;
    const text = initialVoicePrompt.text.trim();
    if (!text) return;
    if (lastHandledVoicePromptIdRef.current === initialVoicePrompt.id) return;
    lastHandledVoicePromptIdRef.current = initialVoicePrompt.id;
    mutedRef.current = false;
    setMuted(false);
    onConsumeVoicePrompt?.();
    void submitQueryRef.current(text);
  }, [initialVoicePrompt, onConsumeVoicePrompt]);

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
      className={`fixed inset-0 z-[9998] bg-black text-slate-100 flex flex-col ${
        isClosing ? 'jarvis-panel-exit' : 'jarvis-panel-enter'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Medical AI Assistant"
    >
      <HudCornerBrackets
        colorHex={resolvedTheme.cssHex}
        className="z-20"
      />

      {/* Top Holographic Jarvis HUD Header */}
      <header className="relative h-16 px-4 sm:px-6 border-b border-[#1E293B] bg-black flex items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          onClick={handleBackToApp}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-white bg-black hover:border-[#00D4FF]/60 border border-[#1E293B] transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Back to App</span>
        </button>

        <div className="flex items-center gap-3 min-w-0">
          <JarvisCoreOrb
            state={jarvisState}
            size={44}
            primaryHex={resolvedTheme.primaryHex}
            secondaryHex={resolvedTheme.secondaryHex}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg font-semibold text-white font-display leading-tight truncate">
                MedPlus AI
              </h1>
              <span className="hidden md:inline-flex">
                <HudTelemetryPill
                  prefix="JARVIS HUD"
                  state={jarvisState}
                  colorHex={resolvedTheme.cssHex}
                />
              </span>
            </div>
            <p className="text-xs text-[#00D4FF]/75 truncate">
              {modelMode === 'deep' ? 'Deep Reasoning Mode' : 'High-Quota Fast Mode'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Hands-free Jarvis Live Continuous Voice Mode */}
          <button
            type="button"
            onClick={() => {
              if (!jarvisLive.liveEnabled && muted) {
                setMuted(false);
                mutedRef.current = false;
              }
              jarvisLive.toggleLive();
            }}
            aria-pressed={jarvisLive.liveEnabled}
            aria-label={jarvisLive.liveEnabled ? 'Stop Jarvis Live voice loop' : 'Start Jarvis Live voice loop'}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
              jarvisLive.liveEnabled
                ? 'bg-[#00e5ff]/20 border-[#00e5ff] text-[#7ef3ff] shadow-[0_0_14px_rgba(0,229,255,0.4)]'
                : 'bg-black border-[#1E293B] text-slate-300 hover:text-white hover:border-[#00e5ff]/55'
            }`}
          >
            <span aria-hidden="true">🎙️</span>
            <span className="hidden sm:inline">{jarvisLive.liveEnabled ? 'Jarvis Live ON' : 'Jarvis Live'}</span>
          </button>

          <button
            type="button"
            onClick={handControl.toggleEnabled}
            aria-pressed={handControl.enabled}
            aria-label={handControl.enabled ? 'Disable hand gesture control' : 'Enable hand gesture control'}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
              handControl.enabled
                ? 'bg-black border-[#ff1e1e]/75 text-[#ff6b6b] shadow-[0_0_12px_rgba(255,30,30,0.3)]'
                : 'bg-black border-[#1E293B] text-slate-300 hover:text-white hover:border-[#ff1e1e]/45'
            }`}
          >
            <span aria-hidden="true">🖐️</span>
            <span className="hidden sm:inline">Hand Control</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const nextOverride = getNextColorOverride(colorOverride);
              const nextTheme = resolveHologramTheme(jarvisState, handControl.enabled, nextOverride);
              activeThemeColorRef.current.primary.set(nextTheme.primaryHex);
              activeThemeColorRef.current.secondary.set(nextTheme.secondaryHex);
              activeThemeColorRef.current.cssHex = nextTheme.cssHex;
              setColorOverride(nextOverride);
            }}
            aria-label={`Hologram color mode: ${getOverrideButtonLabel(colorOverride)}. Tap to cycle colors.`}
            title={`Hologram color: ${getOverrideButtonLabel(colorOverride)}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium border border-[#1E293B] bg-black text-slate-200 hover:border-white/35 transition-colors whitespace-nowrap shrink-0"
          >
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0 transition-colors duration-300"
              style={{
                background:
                  colorOverride === 'auto'
                    ? `linear-gradient(135deg, ${resolvedTheme.primaryHex}, ${resolvedTheme.secondaryHex})`
                    : resolvedTheme.cssHex,
                boxShadow: `0 0 8px ${resolvedTheme.cssHex}`,
              }}
              aria-hidden="true"
            />
            <span className="hidden md:inline">{getOverrideButtonLabel(colorOverride)}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute voice responses' : 'Mute voice responses'}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
              muted
                ? 'bg-black border-[#1E293B] text-slate-400 hover:text-white'
                : 'bg-black border-[#00D4FF]/55 text-[#00D4FF] hover:border-[#00D4FF]'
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
            className="p-2 rounded-lg text-slate-300 hover:text-white bg-black hover:border-[#00D4FF]/50 border border-[#1E293B] transition-colors"
          >
            {settingsOpen ? <X className="w-4 h-4" /> : <Settings className="w-4 h-4" />}
          </button>
        </div>

        {settingsOpen && (
          <div className="absolute right-4 sm:right-6 top-16 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-[#1E293B] bg-black p-4 shadow-[0_0_28px_rgba(0,0,0,0.9)] z-20">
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
                    ? 'bg-black border-[#00D4FF]/70 text-white'
                    : 'bg-black border-[#1E293B] text-slate-300 hover:border-[#0088FF]/50'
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
                    ? 'bg-black border-[#00D4FF]/70 text-white'
                    : 'bg-black border-[#1E293B] text-slate-300 hover:border-[#0088FF]/50'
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

      {/* Main Conversation Stream with Clean Borderless Eyes -> Smooth 3D Core Fade-In -> Ambient Stage */}
      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-black">
        {/* 3D Jarvis Plasma Core Hologram Stage */}
        <div
          className={`absolute inset-0 z-0 ${
            !coreRevealed || hasUserMessages
              ? 'pointer-events-none [&_*]:!pointer-events-none'
              : 'pointer-events-auto'
          }`}
          style={{
            opacity: coreRevealed ? 1 : 0,
            transition: 'opacity 1400ms ease-out',
          }}
        >
          <JarvisHologram3D
            state={jarvisState}
            ambient={hasUserMessages}
            handTargetRef={handControl.gestureTargetRef}
            activeThemeColorRef={activeThemeColorRef}
          />
        </div>

        {/* Sci-Fi Cyan Telemetry HUD Frame (Corner Brackets, Top Readouts, Top-Center Pill & Bottom Line) */}
        <JarvisTelemetryHud
          state={jarvisState}
          handActive={handControl.enabled}
          coreIdLabel="CORE // MEDPLUS-VIII"
          visible={coreRevealed}
          ambient={hasUserMessages}
        />

        {/* Optional Tiny Corner Dual-Tracker HUD Preview (Hands + Eye-Sync) */}
        <HandTrackingHudPreview
          enabled={handControl.enabled}
          status={handControl.status}
          doublePinchActive={handControl.doublePinchActive}
          eyeSyncActive={handControl.eyeSyncActive}
          errorMessage={handControl.errorMessage}
          videoRef={handControl.videoRef}
          overlayCanvasRef={handControl.overlayCanvasRef}
          className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 z-20"
        />

        {/* Live Jarvis Subtitles / Launcher Notice HUD Banner */}
        {(jarvisLive.liveEnabled || jarvisLive.errorNotice || jarvisNotice) && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 max-w-[min(640px,92vw)]">
            {jarvisLive.liveEnabled && (
              <div className="rounded-lg border border-[#00e5ff]/55 bg-black/90 px-3.5 py-1.5 text-center font-mono text-xs text-[#9af6ff] shadow-[0_0_16px_rgba(0,229,255,0.22)]">
                {jarvisLive.liveSubtitle
                  ? `“${jarvisLive.liveSubtitle}”`
                  : speakingMessageId
                    ? 'JARVIS SPEAKING…'
                    : loading
                      ? 'ANALYZING…'
                      : 'LISTENING FOR COMMAND… (e.g. “Open YouTube” or “Isolate heart”)'}
              </div>
            )}
            {jarvisLive.errorNotice && (
              <div className="rounded-lg border border-rose-500/60 bg-black/90 px-3 py-1 text-xs text-rose-300">
                {jarvisLive.errorNotice}
              </div>
            )}
            {jarvisNotice && (
              <div className="pointer-events-auto rounded-lg border border-emerald-400/50 bg-black/92 px-3.5 py-1.5 text-xs text-emerald-200 flex items-center gap-2">
                <span>{jarvisNotice.label}</span>
                {jarvisNotice.url && (
                  <a
                    href={jarvisNotice.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline text-[#00e5ff] font-semibold"
                  >
                    Open ↗
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {/* Persistent Clean Borderless Slanted Eyes + Stage 1 "WAKING UP MEDPLUS..." Text */}
        <div
          className="pointer-events-none select-none absolute left-1/2 -translate-x-1/2 top-[calc(53%-108px)] sm:top-[calc(53%-128px)] z-[5] flex flex-col items-center gap-3.5 transition-opacity duration-700 ease-in-out"
          style={{ opacity: hasUserMessages ? 0.14 : 1 }}
        >
          <UltronVisorEyes
            state={jarvisState}
            cssHex={resolvedTheme.cssHex}
            activeThemeColorRef={activeThemeColorRef}
            leftEyeOpenRef={handControl.leftEyeOpenRef}
            rightEyeOpenRef={handControl.rightEyeOpenRef}
            faceActiveRef={handControl.faceActiveRef}
          />
          {bootStage === 'waking' && !hasUserMessages && (
            <WakingTelemetryText state={jarvisState} cssHex={resolvedTheme.cssHex} />
          )}
        </div>

        <main
          className={`relative z-10 flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 ${
            !hasUserMessages ? 'pointer-events-none' : 'pointer-events-auto'
          }`}
        >
          <div className={`max-w-4xl mx-auto ${!hasUserMessages ? 'min-h-full flex flex-col' : 'space-y-6'}`}>
            <div className="space-y-6 pointer-events-auto">
              {messages.map((msg) => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl bg-black border border-[#0088FF]/50 px-4 py-3 text-sm sm:text-base text-white leading-relaxed">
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
                  className={`rounded-2xl border p-4 sm:p-5 bg-black ${
                    msg.isError
                      ? 'border-[#FF1A1A]/60 text-[#FF4D4D]'
                      : msg.isRefusal
                        ? 'border-[#FF1A1A]/45 text-white'
                        : 'border-[#1E293B] text-white'
                  }`}
                >
                  <p className="text-sm sm:text-base leading-relaxed text-white">{msg.text}</p>
                  {!msg.isError && (
                    <div className="mt-3 pt-3 border-t border-[#1E293B] flex items-center justify-between gap-3">
                      <span className="text-xs text-slate-400">
                        MedPlus AI Assistant
                      </span>
                      <button
                        type="button"
                        onClick={() => handleBubbleSpeechToggle(msg)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-black border border-[#1E293B] hover:border-[#00D4FF]/60 text-white transition-colors whitespace-nowrap shrink-0"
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
                className="rounded-2xl border border-[#1E293B] bg-black p-4 sm:p-6 space-y-5 text-white"
              >
                {/* Top Exam-Importance Badge Row */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-[#1E293B]">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold tracking-wide border border-[#00D4FF]/45 bg-black text-[#00D4FF]">
                    {examImportanceLabel}
                  </span>
                  <span className="text-xs font-medium text-slate-300 truncate max-w-full sm:max-w-[60%]">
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
                      <section className="rounded-xl border border-[#0088FF]/45 bg-black p-4 sm:p-5">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#00D4FF] mb-1.5">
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
                        <div className="h-px flex-1 bg-[#1E293B]" />
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-[#00D4FF]/85">
                          <span>▼</span>
                          <span>Exam Breakdown</span>
                        </span>
                        <div className="h-px flex-1 bg-[#1E293B]" />
                      </div>
                    )}

                    {/* Organized A, B, C Sections with Continuous Left-Accent Line */}
                    {(sections.keyConcepts.length > 0 ||
                      sections.clinicalCorrelation ||
                      sections.examPoints.length > 0) && (
                      <div className="border-l-2 border-[#0088FF] pl-4 sm:pl-5 space-y-4">
                        {sections.keyConcepts.length > 0 && (
                          <section className="rounded-xl bg-black border border-[#1E293B] p-4 space-y-2.5">
                            <h3 className="text-xs font-bold tracking-wide uppercase text-[#00D4FF] flex items-center gap-2">
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-black border border-[#0088FF]/55 text-[#00D4FF] text-[11px]">
                                A
                              </span>
                              <span>Classifications, Anatomy &amp; Mechanisms</span>
                            </h3>
                            <ul className="space-y-2.5 text-sm sm:text-[15px] text-white leading-relaxed">
                              {sections.keyConcepts.map((point, idx) => (
                                <li key={idx} className="flex items-start gap-2.5">
                                  <span className="font-mono text-xs text-[#00D4FF] mt-1 tabular-nums shrink-0">
                                    {String(idx + 1).padStart(2, '0')}.
                                  </span>
                                  <span>{renderRichMedicalText(point)}</span>
                                </li>
                              ))}
                            </ul>
                          </section>
                        )}

                        {sections.clinicalCorrelation && (
                          <section className="rounded-xl bg-black border border-[#1E293B] p-4 space-y-2">
                            <h3 className="text-xs font-bold tracking-wide uppercase text-[#FF4D4D] flex items-center gap-2">
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-black border border-[#FF1A1A]/55 text-[#FF4D4D] text-[11px]">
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
                          <section className="rounded-xl bg-black border border-[#1E293B] p-4 space-y-2.5">
                            <h3 className="text-xs font-bold tracking-wide uppercase text-[#00D4FF] flex items-center gap-2">
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-black border border-[#00D4FF]/55 text-[#00D4FF] text-[11px]">
                                C
                              </span>
                              <span>High-Yield Exam &amp; Viva Pearls</span>
                            </h3>
                            <ul className="space-y-2 text-sm sm:text-[15px] text-white leading-relaxed">
                              {sections.examPoints.map((pearl, idx) => (
                                <li key={idx} className="flex items-start gap-2.5">
                                  <span className="text-[#00D4FF] mt-0.5 shrink-0">•</span>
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

                <div className="pt-3.5 border-t border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-black hover:border-[#00D4FF]/60 border border-[#1E293B] text-white transition-colors whitespace-nowrap shrink-0"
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
            <div className="mt-auto pt-2 flex flex-col gap-4">
              {/* Open interactive 3D viewport window — eyes, 4-layer core & telemetry HUD sit in the centered boot stage */}
              <div className="min-h-[300px] sm:min-h-[340px] pointer-events-none select-none" />

              <section className="space-y-2.5 pointer-events-auto">
                <h2 className="text-xs font-medium text-slate-400 text-center sm:text-left">
                  Suggested Medical Topics
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {STARTER_TOPICS.map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => void submitQuery(topic)}
                      className="text-left px-4 py-3 rounded-xl border border-[#1E293B] bg-black hover:border-[#00D4FF]/60 text-sm text-white transition-colors"
                    >
                      {topic}
                    </button>
                  ))}
                </div>
              </section>
            </div>
          )}

          {loading && (
            <div className="relative mt-6 rounded-2xl border border-[#FF1A1A]/50 bg-black/95 p-4 flex items-center gap-4 text-sm text-white shadow-[0_0_30px_rgba(255,26,26,0.22)]">
              <HudCornerBrackets tone="red" />
              <JarvisCoreOrb state="thinking" size={44} />
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-white">Getting medical answer...</span>
                  <HudTelemetryPill prefix="JARVIS HUD" state="thinking" />
                </div>
                <p className="text-xs text-[#FF4D4D]/90">Synthesizing structured MBBS study notes</p>
              </div>
            </div>
          )}

          <div ref={scrollEndRef} />
          </div>
        </main>
      </div>

      {/* Bottom Query Composer */}
      <footer className="border-t border-[#1E293B] bg-black px-4 sm:px-6 py-3 shrink-0">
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
            className="flex-1 resize-none rounded-xl border border-[#1E293B] bg-black px-4 py-3 text-sm sm:text-base text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00D4FF] max-h-32"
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
                  ? 'border-[#00D4FF] bg-black text-white shadow-[0_0_16px_rgba(0,212,255,0.5)]'
                  : 'border-[#1E293B] bg-black text-[#00D4FF] hover:border-[#00D4FF]/60'
              }`}
            >
              {voiceInput.isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          )}
          <button
            type="submit"
            disabled={!input.trim() || loading}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-[#0066CC] to-[#00A8FF] hover:from-[#0088FF] hover:to-[#00D4FF] disabled:opacity-45 disabled:pointer-events-none text-white text-sm font-semibold shadow-[0_0_18px_rgba(0,136,255,0.35)] transition-all whitespace-nowrap shrink-0"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span className="hidden sm:inline">Ask AI</span>
          </button>
        </form>
      </footer>

      {satanActive && (
        <SatanOverdriveTerminal
          muted={muted}
          onToggleMute={() => {
            const next = !muted;
            setMuted(next);
            mutedRef.current = next;
          }}
          onExit={() => setSatanActive(false)}
        />
      )}

      {syntaxActive && <SyntaxOverdriveTerminal onExit={() => setSyntaxActive(false)} />}

      {pendingPinProtocol && (
        <OwnerPinModal
          protocol={pendingPinProtocol}
          onUnlock={(unlocked) => {
            setPendingPinProtocol(null);
            if (unlocked === 'satan') setSatanActive(true);
            else setSyntaxActive(true);
          }}
          onCancel={() => {
            setPendingPinProtocol(null);
            showJarvisNotice(ACCESS_DENIED_MESSAGE);
          }}
        />
      )}
    </div>
  );
}
