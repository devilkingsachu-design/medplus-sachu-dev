import React, { useEffect, useRef, useState } from 'react';
import {
  Brain,
  Camera,
  Crosshair,
  Eye,
  EyeOff,
  Loader2,
  Mic,
  MicOff,
  Puzzle,
  ScanLine,
  Send,
  Sparkles,
  Square,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  X,
  Zap,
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
  ASTRA_API_KEY_ERROR_MESSAGE,
  AstraChatMessage,
  AstraMediaAttachment,
  AstraMode,
  AstraScanResult,
  buildAstraWelcome,
  encodeImageFileForAstra,
  extractPenMotionFramesForAstra,
  getAstraApiKey,
  isAstraApiKeyErrorMessage,
  queryGptAstra,
  sanitizeAstraErrorText,
  scanPageOrBoneWithAstra,
} from '../utils/astraClient';
import {
  JarvisIsolateTarget,
  JarvisNavTarget,
  parseJarvisVoiceCommand,
  speakJarvisReply,
  stopJarvisSpeech,
  useJarvisLiveLoop,
} from '../utils/jarvisVoiceCommands';
import { speakMedicalText, stopMedicalSpeech } from '../utils/medicalAiHelpers';
import { ensureUltronVoicesListener } from '../utils/ultronAudioEngine';
import { extractStudentFirstName } from '../utils/userNameParser';
import { useMedPlusBootAudio } from '../utils/medPlusBootAudio';
import { useHandGestureControl } from '../utils/useHandGestureControl';
import { useVoiceInput } from '../utils/useVoiceInput';
import { SyntaxOverdriveTerminal } from './SyntaxOverdriveTerminal';
import { OwnerPinModal } from './OwnerPinModal';
import {
  ACCESS_DENIED_MESSAGE,
  checkOwnerProtocolAccess,
  type SecretProtocol,
} from '../utils/ownerAccessLock';
import { HandTrackingHudPreview } from './HandTrackingHudPreview';
import {
  HudCornerBrackets,
  HudTelemetryPill,
  JarvisCoreOrb,
  JarvisCoreState,
} from './JarvisCoreOrb';
import { JarvisHologram3D } from './JarvisHologram3D';
import { SatanOverdriveTerminal } from './SatanOverdriveTerminal';
import { JarvisTelemetryHud } from './JarvisTelemetryHud';
import {
  useMedPlusBootSequence,
  WakingTelemetryText,
} from './MedPlusBootEffects';
import { UltronVisorEyes } from './UltronVisorEyes';

interface GptAstraViewProps {
  studentName?: string;
  studentEmail?: string;
  onVoiceNavigate?: (tab: JarvisNavTarget, isolateTarget?: JarvisIsolateTarget) => void;
  onVoiceActiveChange?: (active: boolean) => void;
}

interface ScanSessionState {
  id: string;
  previewUrl: string;
  name: string;
  scanning: boolean;
  error: string | null;
  result: AstraScanResult | null;
  activePinId: string | null;
  showLabels: boolean;
}

type PillVariant = 'purple' | 'red' | 'green' | 'amber';

const ASTRA_PILL_CLASSES: Record<PillVariant, string> = {
  purple:
    'inline-flex items-center px-2 py-0.5 mx-0.5 rounded-full text-xs font-semibold border bg-purple-500/20 text-purple-200 border-purple-400/40 shadow-[0_0_10px_rgba(168,85,247,0.25)] align-baseline',
  red: 'inline-flex items-center px-2 py-0.5 mx-0.5 rounded-full text-xs font-semibold border bg-rose-500/20 text-rose-200 border-rose-400/40 shadow-[0_0_10px_rgba(244,63,94,0.25)] align-baseline',
  green:
    'inline-flex items-center px-2 py-0.5 mx-0.5 rounded-full text-xs font-semibold border bg-emerald-500/20 text-emerald-200 border-emerald-400/40 shadow-[0_0_10px_rgba(16,185,129,0.25)] align-baseline',
  amber:
    'inline-flex items-center px-2 py-0.5 mx-0.5 rounded-full text-xs font-semibold border bg-amber-500/20 text-amber-200 border-amber-400/40 shadow-[0_0_10px_rgba(245,158,11,0.25)] align-baseline',
};

function normalizeAstraPillColor(raw: string): PillVariant {
  const lower = raw.toLowerCase();
  if (lower === 'red' || lower === 'crimson' || lower === 'rose') return 'red';
  if (lower === 'green' || lower === 'emerald') return 'green';
  if (lower === 'amber' || lower === 'gold' || lower === 'yellow') return 'amber';
  return 'purple';
}

function renderBoldInline(segment: string, keyPrefix: string): React.ReactNode {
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

function renderAstraRichText(text: string): React.ReactNode {
  if (!text) return null;
  const pillRegex = /\[pill:([a-z]+):([^\]]+)\]/gi;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIdx = 0;

  while ((match = pillRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(
        <React.Fragment key={`seg-${tokenIdx++}`}>
          {renderBoldInline(text.slice(lastIndex, match.index), `seg-${tokenIdx}`)}
        </React.Fragment>
      );
    }
    const variant = normalizeAstraPillColor(match[1]);
    const label = match[2].trim();
    if (label) {
      nodes.push(
        <span key={`pill-${tokenIdx++}`} className={ASTRA_PILL_CLASSES[variant]}>
          {label}
        </span>
      );
    }
    lastIndex = pillRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(
      <React.Fragment key={`seg-${tokenIdx++}`}>
        {renderBoldInline(text.slice(lastIndex), `seg-${tokenIdx}`)}
      </React.Fragment>
    );
  }

  return nodes.length > 0 ? nodes : text;
}

const PRESET_MODES: Array<{
  id: AstraMode;
  label: string;
  shortDesc: string;
  placeholder: string;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
}> = [
  {
    id: 'reconstruct',
    label: '🧩 Reconstruct & Correct Pieced Paper',
    shortDesc: '3-step grid & line transcription, torn-edge alignment, and honest incomplete fragments',
    placeholder: 'Optional hint (e.g., "Check Top-Right & Middle-Left torn edges and list unmatched scraps")...',
    icon: Puzzle,
    accentClass:
      'border-purple-400/50 bg-purple-500/15 text-purple-100 shadow-[0_0_16px_rgba(168,85,247,0.22)]',
  },
  {
    id: 'video',
    label: '✍️ Decode Pen-Movement Video',
    shortDesc: 'Decode exact letters, words, names, Tamil/Tanglish, or numbers from stroke motion',
    placeholder: 'Optional hint (e.g., "Decode the exact word, name, or Tamil/English text written")...',
    icon: Video,
    accentClass:
      'border-cyan-400/50 bg-cyan-500/15 text-cyan-100 shadow-[0_0_16px_rgba(34,211,238,0.22)]',
  },
  {
    id: 'reasoning',
    label: '🧠 Deep MBBS Reasoning',
    shortDesc: 'Solve complex clinical vignettes & long essays with glowing study pills',
    placeholder: 'Ask a complex clinical vignette, biochemistry pathway, or MBBS essay question...',
    icon: Brain,
    accentClass:
      'border-amber-400/50 bg-amber-500/15 text-amber-100 shadow-[0_0_16px_rgba(245,158,11,0.2)]',
  },
  {
    id: 'fast',
    label: '⚡ Quick Astra Recall',
    shortDesc: 'Rapid text explanations & high-yield definitions',
    placeholder: 'Ask any rapid-recall MBBS question...',
    icon: Zap,
    accentClass:
      'border-emerald-400/50 bg-emerald-500/15 text-emerald-100 shadow-[0_0_16px_rgba(16,185,129,0.2)]',
  },
];

const TORN_EDGE_MATCHING_RULES = `Apply strict Horizontal + Vertical Torn-Edge Matching Rules:
- Step 1 (Grid & Line Transcription): Identify each paper scrap by its position (e.g., Top-Left, Top-Right, Middle-Left) and list EVERY line of text on that scrap separately from top to bottom (e.g., Line 1: "SAC" | Line 2: "KIS"). Explicitly note if any scrap is completely blank (possibly flipped face-down).
- Step 2 (Pairwise Edge & Line Alignment): Match left-edge fragments with right-edge fragments ONLY when their vertical line positions and torn paper shapes align (e.g., Top-Right Line 1: SAC + Middle-Left Line 1: HU -> SACHU, and Line 2: KIS + Line 2: HORE -> KISHORE).
- Step 3 (No Guessing Incomplete Scraps): If a fragment like "JA" or "SIKH" has no matching partner visible (or its partner scrap is flipped blank-side up), list it honestly as an incomplete fragment (JA..., ...SIKH) instead of hallucinating a fake word.`;

const QUICK_PROMPTS = [
  'Classify Amino Acids by side chain with metabolic fates & exceptions',
  '62M smoker with hemoptysis, hyponatremia & central lung mass — trace diagnosis',
  'Compare Myasthenia Gravis vs Lambert-Eaton Syndrome for MBBS Long Essay',
  'Trace the Circle of Willis branches & Berry Aneurysm clinical presentation',
];

export function GptAstraView({
  studentName,
  studentEmail,
  onVoiceNavigate,
  onVoiceActiveChange,
}: GptAstraViewProps) {
  const studentFirstName = extractStudentFirstName(
    studentName ?? auth.currentUser?.displayName ?? undefined,
    studentEmail ?? auth.currentUser?.email ?? undefined
  );

  const [mode, setMode] = useState<AstraMode>('reasoning');
  const [messages, setMessages] = useState<AstraChatMessage[]>(() => [
    {
      id: 'astra-welcome',
      role: 'assistant',
      text: buildAstraWelcome(studentFirstName),
      isWelcome: true,
    },
  ]);
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<AstraMediaAttachment[]>([]);
  const [preparingMedia, setPreparingMedia] = useState(false);
  const [mediaStatusNotice, setMediaStatusNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [muted, setMuted] = useState(true);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [scanSession, setScanSession] = useState<ScanSessionState | null>(null);
  const [jarvisNotice, setJarvisNotice] = useState<{ label: string; url?: string } | null>(null);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const scanInputRef = useRef<HTMLInputElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const scanCardRef = useRef<HTMLDivElement | null>(null);
  const mountedRef = useRef(true);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const abortRef = useRef<AbortController | null>(null);
  const scanAbortRef = useRef<AbortController | null>(null);
  const jarvisNoticeTimerRef = useRef<number | null>(null);
  const handleSubmitRef = useRef<(overridePrompt?: string, overrideMode?: AstraMode) => Promise<void>>(
    async () => undefined
  );

  const [apiKeyError, setApiKeyError] = useState<string | null>(() =>
    getAstraApiKey() ? null : ASTRA_API_KEY_ERROR_MESSAGE
  );
  const [colorOverride, setColorOverride] = useState<HologramColorOverride>('auto');
  const [satanActive, setSatanActive] = useState(false);
  const [syntaxActive, setSyntaxActive] = useState(false);
  const [pendingPinProtocol, setPendingPinProtocol] = useState<SecretProtocol | null>(null);
  const allowSatanVoiceRef = useRef(false);
  const attemptOpenProtocol = (protocol: SecretProtocol) => {
    setInput('');
    stopMedicalSpeech();
    stopJarvisSpeech();
    setSpeakingId(null);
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
  const jarvisLive = useJarvisLiveLoop({
    paused:
      loading ||
      preparingMedia ||
      Boolean(scanSession?.scanning) ||
      speakingId !== null ||
      voiceInput.isListening ||
      satanActive ||
      syntaxActive ||
      pendingPinProtocol !== null,
    onUtterance: (transcript) => {
      allowSatanVoiceRef.current = true;
      void handleSubmitRef.current(transcript);
    },
  });
  const activePreset = PRESET_MODES.find((p) => p.id === mode) ?? PRESET_MODES[2];
  const hasUserMessages = messages.some((m) => m.role === 'user');
  const stageActive = hasUserMessages || Boolean(scanSession);
  const { stage: bootStage } = useMedPlusBootSequence(stageActive);
  useMedPlusBootAudio(muted, stageActive);
  const coreRevealed = bootStage === 'ready' || stageActive;
  const astraCoreState: JarvisCoreState =
    loading || preparingMedia || scanSession?.scanning
      ? 'thinking'
      : voiceInput.isListening || jarvisLive.isListening
        ? 'listening'
        : speakingId !== null
          ? 'speaking'
          : 'idle';

  const resolvedTheme = resolveHologramTheme(astraCoreState, handControl.enabled, colorOverride);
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

  // Switch viewport to Desktop Mode ONLY while GptAstraView is open; restore mobile viewport on exit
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

  // Sync active Jarvis Live / mic / speech state upward so global wake-word pauses cleanly
  useEffect(() => {
    onVoiceActiveChange?.(jarvisLive.liveEnabled || voiceInput.isListening || speakingId !== null);
  }, [jarvisLive.liveEnabled, voiceInput.isListening, speakingId, onVoiceActiveChange]);

  useEffect(() => {
    mountedRef.current = true;
    ensureUltronVoicesListener();
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      abortRef.current = null;
      scanAbortRef.current?.abort();
      scanAbortRef.current = null;
      if (jarvisNoticeTimerRef.current !== null) {
        window.clearTimeout(jarvisNoticeTimerRef.current);
      }
      onVoiceActiveChange?.(false);
      stopMedicalSpeech();
      stopJarvisSpeech();
    };
  }, [onVoiceActiveChange]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    setPreparingMedia(true);
    setMediaStatusNotice(null);
    try {
      const encoded = await Promise.all(files.slice(0, 8).map(encodeImageFileForAstra));
      if (!mountedRef.current) return;
      setAttachments((prev) => [...prev, ...encoded].slice(0, 10));
      setMode('reconstruct');
      setMediaStatusNotice(
        `Loaded ${encoded.length} paper photo${encoded.length > 1 ? 's' : ''} for GPT Astra reconstruction.`
      );
    } catch (err) {
      setMediaStatusNotice(
        err instanceof Error
          ? sanitizeAstraErrorText(err.message)
          : 'GPT Astra could not process one of the selected photos.'
      );
    } finally {
      if (mountedRef.current) setPreparingMedia(false);
    }
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setPreparingMedia(true);
    setMediaStatusNotice(null);
    try {
      const frames = await extractPenMotionFramesForAstra(file, 6);
      if (!mountedRef.current) return;
      const totalKb = Math.max(
        1,
        Math.round(
          frames.reduce((sum, frame) => sum + Math.ceil((frame.base64Data.length * 3) / 4), 0) / 1024
        )
      );
      setAttachments((prev) => [...prev.filter((a) => a.kind !== 'video-frame'), ...frames]);
      setMode('video');
      setMediaStatusNotice(
        `Extracted ${frames.length} key frames (~${totalKb} KB) from "${file.name}" for fast upload.`
      );
    } catch (err) {
      setMediaStatusNotice(
        err instanceof Error
          ? sanitizeAstraErrorText(err.message)
          : 'GPT Astra could not decode the uploaded video.'
      );
    } finally {
      if (mountedRef.current) setPreparingMedia(false);
    }
  };

  const handleScanUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    scanAbortRef.current?.abort();
    const controller = new AbortController();
    scanAbortRef.current = controller;

    setMediaStatusNotice(null);
    setPreparingMedia(true);
    try {
      const encoded = await encodeImageFileForAstra(file);
      if (!mountedRef.current || controller.signal.aborted) return;
      const scanId = `scan-${Date.now()}`;
      setScanSession({
        id: scanId,
        previewUrl: encoded.previewUrl,
        name: file.name,
        scanning: true,
        error: null,
        result: null,
        activePinId: null,
        showLabels: true,
      });
      setPreparingMedia(false);

      window.setTimeout(() => {
        scanCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);

      const scanResult = await scanPageOrBoneWithAstra({
        attachment: encoded,
        studentHint: input.trim() || undefined,
        signal: controller.signal,
      });
      if (!mountedRef.current || controller.signal.aborted) return;

      setScanSession((prev) =>
        prev && prev.id === scanId
          ? {
              ...prev,
              scanning: false,
              result: scanResult,
              activePinId: scanResult.pins[0]?.id ?? null,
            }
          : prev
      );
    } catch (err) {
      if (controller.signal.aborted || !mountedRef.current) return;
      const message =
        err instanceof Error
          ? sanitizeAstraErrorText(err.message)
          : 'GPT Astra could not scan this page or bone photo.';
      if (isAstraApiKeyErrorMessage(message)) {
        setApiKeyError(ASTRA_API_KEY_ERROR_MESSAGE);
      }
      setScanSession((prev) =>
        prev
          ? { ...prev, scanning: false, error: message }
          : {
              id: `scan-err-${Date.now()}`,
              previewUrl: '',
              name: file.name,
              scanning: false,
              error: message,
              result: null,
              activePinId: null,
              showLabels: true,
            }
      );
    } finally {
      if (mountedRef.current) {
        setPreparingMedia(false);
      }
      if (scanAbortRef.current === controller) {
        scanAbortRef.current = null;
      }
    }
  };

  const handleCloseScan = () => {
    scanAbortRef.current?.abort();
    scanAbortRef.current = null;
    setScanSession(null);
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  };

  const handleToggleSpeech = (msg: AstraChatMessage) => {
    if (speakingId === msg.id) {
      stopMedicalSpeech();
      setSpeakingId(null);
      return;
    }
    const textToSpeak = msg.spokenText || msg.response?.spokenSummary || msg.text;
    if (!textToSpeak) return;
    ensureUltronVoicesListener();
    speakMedicalText(textToSpeak, {
      muted: false,
      onStart: () => setSpeakingId(msg.id),
      onEnd: () => setSpeakingId((curr) => (curr === msg.id ? null : curr)),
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

  const handleSubmit = async (overridePrompt?: string, overrideMode?: AstraMode) => {
    const effectiveMode = overrideMode ?? mode;
    const trimmed = (overridePrompt ?? input).trim();
    if (trimmed.toLowerCase() === '/satan') {
      attemptOpenProtocol('satan');
      return;
    }
    if (trimmed.toLowerCase() === '/syntax') {
      attemptOpenProtocol('syntax');
      return;
    }
    if ((!trimmed && attachments.length === 0) || loading || preparingMedia) return;

    // Intercept Jarvis Live external launchers, navigation, hologram & mute commands BEFORE Gemini
    if (trimmed && attachments.length === 0) {
      const cmd = parseJarvisVoiceCommand(trimmed);
      if (cmd) {
        setInput('');
        if (cmd.kind === 'stop_talking') {
          stopMedicalSpeech();
          stopJarvisSpeech();
          setSpeakingId(null);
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
              onStart: () => setSpeakingId('jarvis-cmd'),
              onEnd: () => setSpeakingId((curr) => (curr === 'jarvis-cmd' ? null : curr)),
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
              onStart: () => setSpeakingId('jarvis-cmd'),
              onEnd: () => setSpeakingId((curr) => (curr === 'jarvis-cmd' ? null : curr)),
            });
          }
          return;
        }
        if (cmd.kind === 'navigate') {
          showJarvisNotice(cmd.speech);
          if (!mutedRef.current) {
            speakJarvisReply(cmd.speech);
          }
          if (cmd.tab !== 'gptAstra') {
            jarvisLive.disableLive();
            onVoiceNavigate?.(cmd.tab, cmd.isolateTarget);
          }
          return;
        }
      }
    }

    stopMedicalSpeech();
    stopJarvisSpeech();
    setSpeakingId(null);

    const attachedSnapshot = [...attachments];
    const displayPrompt =
      trimmed ||
      (effectiveMode === 'reconstruct'
        ? 'Reconstruct these torn paper fragments using 3-step grid, edge & line alignment.'
        : effectiveMode === 'video'
          ? 'Decode literally what is written across these pen-movement video frames.'
          : 'Analyze attached study material.');

    const promptForAstra =
      effectiveMode === 'reconstruct'
        ? [trimmed, TORN_EDGE_MATCHING_RULES].filter(Boolean).join('\n\n')
        : trimmed;

    const userMsg: AstraChatMessage = {
      id: `astra-user-${Date.now()}`,
      role: 'user',
      text: displayPrompt,
      mode: effectiveMode,
      attachments: attachedSnapshot.map((a) => ({
        id: a.id,
        name: a.name,
        previewUrl: a.previewUrl,
        kind: a.kind,
      })),
    };

    const historyPayload = messages
      .filter((m) => !m.isWelcome && !m.isError)
      .slice(-4)
      .map((m) => ({
        role: m.role,
        text:
          m.role === 'assistant'
            ? m.response?.spokenSummary || m.response?.summary || m.text
            : m.text,
      }));

    setMessages((prev) => [...prev, userMsg]);
    if (!overridePrompt) setInput('');
    setAttachments([]);
    setMediaStatusNotice(null);
    setLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await queryGptAstra({
        prompt: promptForAstra,
        mode: effectiveMode,
        studentFirstName,
        attachments: attachedSnapshot,
        history: historyPayload,
        signal: controller.signal,
      });

      if (!mountedRef.current) return;
      setApiKeyError(null);

      const aiId = `astra-ai-${Date.now()}`;
      const aiMsg: AstraChatMessage = {
        id: aiId,
        role: 'assistant',
        text: displayPrompt,
        mode: effectiveMode,
        response: result,
        spokenText: result.spokenSummary,
      };
      setMessages((prev) => [...prev, aiMsg]);

      if (!mutedRef.current && result.spokenSummary) {
        if (jarvisLive.liveEnabled) {
          stopMedicalSpeech();
          speakJarvisReply(result.spokenSummary, {
            onStart: () => setSpeakingId(aiId),
            onEnd: () => setSpeakingId((curr) => (curr === aiId ? null : curr)),
          });
        } else {
          speakMedicalText(result.spokenSummary, {
            muted: false,
            onStart: () => setSpeakingId(aiId),
            onEnd: () => setSpeakingId((curr) => (curr === aiId ? null : curr)),
          });
        }
      }
    } catch (err) {
      if (!mountedRef.current) return;
      const wasCancelled = controller.signal.aborted;
      const errText = wasCancelled
        ? 'GPT Astra analysis cancelled.'
        : err instanceof Error
          ? sanitizeAstraErrorText(err.message)
          : 'GPT Astra encountered an unexpected error. Please retry.';
      if (!wasCancelled && isAstraApiKeyErrorMessage(errText)) {
        setApiKeyError(ASTRA_API_KEY_ERROR_MESSAGE);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `astra-err-${Date.now()}`,
          role: 'assistant',
          text: errText,
          isError: !wasCancelled,
          isCancelled: wasCancelled,
        },
      ]);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      if (mountedRef.current) setLoading(false);
    }
  };

  handleSubmitRef.current = handleSubmit;

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const handlePresetClick = (presetId: AstraMode) => {
    setMode(presetId);
    if (attachments.length > 0 && (presetId === 'reconstruct' || presetId === 'video')) {
      void handleSubmit(input.trim() || undefined, presetId);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void handleSubmit();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  return (
    <div className="h-[calc(100vh-4rem)] bg-black text-white flex flex-col overflow-hidden">
      {/* Top GPT Astra Holographic HUD Header */}
      <div className="relative border-b border-[#0088FF]/30 bg-black/95 px-4 sm:px-6 py-4 shadow-[0_8px_32px_rgba(0,136,255,0.12)]">
        <HudCornerBrackets colorHex={resolvedTheme.cssHex} />
        <div className="relative max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <JarvisCoreOrb
              state={astraCoreState}
              size={56}
              primaryHex={resolvedTheme.primaryHex}
              secondaryHex={resolvedTheme.secondaryHex}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight font-display text-white">
                  GPT Astra
                </h1>
                <HudTelemetryPill
                  prefix="ASTRA-CORE"
                  state={astraCoreState}
                  colorHex={resolvedTheme.cssHex}
                />
                <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border border-purple-400/40 bg-purple-500/20 text-purple-200 shadow-[0_0_12px_rgba(168,85,247,0.3)]">
                  <Sparkles className="w-3 h-3" />
                  <span>Astra Vision &amp; Reasoning</span>
                </span>
              </div>
              <p className="text-xs text-cyan-100/75 mt-0.5 truncate">
                Hi {studentFirstName} · Torn-paper reconstruction, pen-motion decoding &amp; MBBS clinical reasoning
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
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                jarvisLive.liveEnabled
                  ? 'bg-[#00e5ff]/20 border-[#00e5ff] text-[#7ef3ff] shadow-[0_0_14px_rgba(0,229,255,0.4)]'
                  : 'bg-[#121629] border-indigo-400/25 text-indigo-200/85 hover:text-white hover:border-[#00e5ff]/55'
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
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                handControl.enabled
                  ? 'bg-black border-[#ff1e1e]/75 text-[#ff6b6b] shadow-[0_0_12px_rgba(255,30,30,0.3)]'
                  : 'bg-[#121629] border-indigo-400/25 text-indigo-200/80 hover:text-white hover:border-[#ff1e1e]/50'
              }`}
            >
              <span aria-hidden="true">🖐️</span>
              <span className="hidden sm:inline">Hand Control</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const nextOverride = getNextColorOverride(colorOverride);
                const nextTheme = resolveHologramTheme(
                  astraCoreState,
                  handControl.enabled,
                  nextOverride
                );
                activeThemeColorRef.current.primary.set(nextTheme.primaryHex);
                activeThemeColorRef.current.secondary.set(nextTheme.secondaryHex);
                activeThemeColorRef.current.cssHex = nextTheme.cssHex;
                setColorOverride(nextOverride);
              }}
              aria-label={`Hologram color mode: ${getOverrideButtonLabel(colorOverride)}. Tap to cycle colors.`}
              title={`Hologram color: ${getOverrideButtonLabel(colorOverride)}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-indigo-400/25 bg-[#121629] text-slate-200 hover:border-white/40 transition-colors whitespace-nowrap shrink-0"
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
              onClick={() => {
                setMuted((prev) => {
                  const next = !prev;
                  mutedRef.current = next;
                  if (next) {
                    stopMedicalSpeech();
                    stopJarvisSpeech();
                    setSpeakingId(null);
                  }
                  return next;
                });
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                muted
                  ? 'bg-[#121629] border-indigo-400/25 text-indigo-200/80 hover:text-white'
                  : 'bg-purple-500/20 border-purple-400/45 text-purple-100'
              }`}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{muted ? 'Voice Off' : 'Voice On'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Prominent Media Upload Bar + One-Tap Preset Modes */}
      <div className="border-b border-indigo-500/20 bg-[#0e1226] px-4 sm:px-6 py-3.5">
        <div className="max-w-5xl mx-auto space-y-3">
          {/* Upload Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => void handlePhotoUpload(e)}
              />
              <input
                ref={videoInputRef}
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => void handleVideoUpload(e)}
              />
              <input
                ref={scanInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => void handleScanUpload(e)}
              />

              <button
                type="button"
                disabled={preparingMedia || loading}
                onClick={() => photoInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border border-purple-400/45 bg-purple-500/15 hover:bg-purple-500/25 text-purple-100 shadow-[0_0_14px_rgba(168,85,247,0.2)] transition-colors disabled:opacity-50"
              >
                <Camera className="w-4 h-4 text-purple-300" />
                <span>📷 Upload Torn Paper Photos</span>
              </button>

              <button
                type="button"
                disabled={preparingMedia || loading}
                onClick={() => videoInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border border-cyan-400/45 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-100 shadow-[0_0_14px_rgba(34,211,238,0.2)] transition-colors disabled:opacity-50"
              >
                <Video className="w-4 h-4 text-cyan-300" />
                <span>🎥 Pen-Movement Video</span>
              </button>
            </div>

            {preparingMedia && (
              <span className="inline-flex items-center gap-1.5 text-xs text-purple-200">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>GPT Astra is preparing media frames...</span>
              </span>
            )}
            {!preparingMedia && mediaStatusNotice && (
              <span className="text-xs text-emerald-300">{mediaStatusNotice}</span>
            )}
          </div>

          {/* One-Tap Preset Mode Selector */}
          <div className="flex flex-wrap items-center gap-2">
            {PRESET_MODES.map((preset) => {
              const isSelected = mode === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePresetClick(preset.id)}
                  title={preset.shortDesc}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                    isSelected
                      ? preset.accentClass
                      : 'border-indigo-400/20 bg-[#121629] text-indigo-200/80 hover:text-white hover:border-indigo-400/40'
                  }`}
                >
                  <span>{preset.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              disabled={preparingMedia || loading || Boolean(scanSession?.scanning)}
              onClick={() => scanInputRef.current?.click()}
              title="Scan a textbook diagram, histology slide, or bone photo with interactive callout pins"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all disabled:opacity-50 ${
                scanSession
                  ? 'border-cyan-300 bg-cyan-500/25 text-white shadow-[0_0_16px_rgba(34,211,238,0.45)]'
                  : 'border-cyan-400/45 bg-cyan-500/15 text-cyan-100 hover:bg-cyan-500/25 hover:border-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.2)]'
              }`}
            >
              <ScanLine className="w-3.5 h-3.5 text-cyan-300" />
              <span>📸 Scan Page / Bone</span>
            </button>
          </div>

          {/* Staged Media Thumbnails */}
          {attachments.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pt-1 pb-0.5">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="relative group shrink-0 rounded-lg border border-purple-400/40 bg-[#121629] p-1"
                >
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    className="w-14 h-14 object-cover rounded"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveAttachment(att.id)}
                    aria-label={`Remove ${att.name}`}
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow hover:bg-rose-500"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                  <div className="text-[10px] text-indigo-200 truncate max-w-[56px] mt-0.5">
                    {att.kind === 'video-frame' ? 'Frame' : 'Photo'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main Conversation Workspace with Clean Borderless Eyes -> Smooth 3D Core Fade-In -> Ambient Stage */}
      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-black">
        {/* 3D Jarvis Plasma Core Hologram Stage */}
        <div
          className={`absolute inset-0 z-0 ${
            !coreRevealed || stageActive
              ? 'pointer-events-none [&_*]:!pointer-events-none'
              : 'pointer-events-auto'
          }`}
          style={{
            opacity: coreRevealed ? 1 : 0,
            transition: 'opacity 1400ms ease-out',
          }}
        >
          <JarvisHologram3D
            state={astraCoreState}
            ambient={stageActive}
            handTargetRef={handControl.gestureTargetRef}
            activeThemeColorRef={activeThemeColorRef}
          />
        </div>

        {/* Sci-Fi Cyan Telemetry HUD Frame (Corner Brackets, Top Readouts, Top-Center Pill & Bottom Line) */}
        <JarvisTelemetryHud
          state={astraCoreState}
          handActive={handControl.enabled}
          coreIdLabel="CORE // MEDPLUS-VIII"
          visible={coreRevealed}
          ambient={stageActive}
        />

        {/* Jarvis Live Subtitle & External App Launcher Notice */}
        {(jarvisLive.liveEnabled || jarvisLive.errorNotice || jarvisNotice) && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5 max-w-[90%]">
            {jarvisLive.liveEnabled && (
              <div className="rounded-lg border border-[#00e5ff]/55 bg-black/90 px-3.5 py-1.5 text-center font-mono text-xs text-[#9af6ff] shadow-[0_0_16px_rgba(0,229,255,0.22)]">
                {jarvisLive.liveSubtitle
                  ? `“${jarvisLive.liveSubtitle}”`
                  : speakingId
                    ? 'JARVIS SPEAKING…'
                    : loading || preparingMedia || scanSession?.scanning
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

        {/* Persistent Clean Borderless Slanted Eyes + Stage 1 "WAKING UP MEDPLUS..." Text */}
        <div
          className="pointer-events-none select-none absolute left-1/2 -translate-x-1/2 top-[calc(53%-108px)] sm:top-[calc(53%-128px)] z-[5] flex flex-col items-center gap-3.5 transition-opacity duration-700 ease-in-out"
          style={{ opacity: stageActive ? 0.14 : 1 }}
        >
          <UltronVisorEyes
            state={astraCoreState}
            cssHex={resolvedTheme.cssHex}
            activeThemeColorRef={activeThemeColorRef}
            leftEyeOpenRef={handControl.leftEyeOpenRef}
            rightEyeOpenRef={handControl.rightEyeOpenRef}
            faceActiveRef={handControl.faceActiveRef}
          />
          {bootStage === 'waking' && !stageActive && (
            <WakingTelemetryText state={astraCoreState} cssHex={resolvedTheme.cssHex} />
          )}
        </div>

        <div
          className={`relative z-10 flex-1 overflow-y-auto px-4 sm:px-6 py-6 ${
            !stageActive ? 'pointer-events-none' : 'pointer-events-auto'
          }`}
        >
          <div className={`max-w-5xl mx-auto ${!stageActive ? 'min-h-full flex flex-col' : 'space-y-5'}`}>
            <div className="space-y-5 pointer-events-auto">
              {apiKeyError && (
                <div className="rounded-xl border border-amber-400/45 bg-amber-500/15 px-4 py-3 text-xs sm:text-sm font-medium text-amber-100">
                  {apiKeyError}
                </div>
              )}

              {scanSession && (() => {
                const pins = scanSession.result?.pins ?? [];
                const activePin =
                  pins.find((p) => p.id === scanSession.activePinId) ?? pins[0] ?? null;
                return (
                  <section
                    ref={scanCardRef}
                    className="relative rounded-2xl border border-cyan-400/45 bg-[#0a0f1f]/95 p-4 sm:p-5 space-y-4 shadow-[0_0_32px_rgba(34,211,238,0.18)]"
                  >
                    <HudCornerBrackets tone="cyan" />
                    <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-cyan-400/20">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shrink-0">
                          <Crosshair className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm sm:text-base font-semibold text-white truncate">
                            {scanSession.scanning
                              ? 'Scanning Page / Bone Specimen...'
                              : scanSession.result?.title || scanSession.name}
                          </h3>
                          <p className="text-[11px] text-cyan-200/80 truncate">
                            {scanSession.scanning
                              ? 'Mapping anatomical landmarks, neurovascular supply & clinical pearls'
                              : scanSession.result
                                ? `${scanSession.result.imageType} · ${pins.length} interactive callout pin${pins.length === 1 ? '' : 's'}`
                                : scanSession.name}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {pins.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setScanSession((prev) =>
                                prev ? { ...prev, showLabels: !prev.showLabels } : prev
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-cyan-400/30 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-100 transition-colors"
                          >
                            {scanSession.showLabels ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                            <span>{scanSession.showLabels ? 'Hide Labels' : 'Show Labels'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => scanInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-purple-400/40 bg-purple-500/15 hover:bg-purple-500/25 text-purple-100 transition-colors"
                        >
                          <ScanLine className="w-3.5 h-3.5" />
                          <span>Scan Another</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleCloseScan}
                          aria-label="Close scanner"
                          className="inline-flex items-center justify-center p-1.5 rounded-lg border border-slate-600/60 bg-slate-900/80 hover:bg-rose-500/20 hover:border-rose-400/50 text-slate-200 hover:text-rose-100 transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {scanSession.error && (
                      <div className="relative z-10 rounded-xl border border-rose-500/45 bg-rose-950/40 px-4 py-3 text-xs sm:text-sm text-rose-100">
                        {scanSession.error}
                      </div>
                    )}

                    {scanSession.previewUrl && (
                      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-4 items-start">
                        {/* Image Stage With Exact Normalized Callout Pins */}
                        <div className="rounded-xl border border-cyan-400/25 bg-black/90 p-2 sm:p-3 flex items-center justify-center overflow-hidden">
                          <div className="relative inline-block max-w-full">
                            <img
                              src={scanSession.previewUrl}
                              alt={scanSession.result?.title || scanSession.name}
                              className="block max-w-full max-h-[500px] w-auto h-auto rounded-lg select-none"
                            />

                            {/* Scanning Overlay */}
                            {scanSession.scanning && (
                              <div className="absolute inset-0 rounded-lg bg-cyan-950/35 backdrop-blur-[1px] flex flex-col items-center justify-center gap-3 border border-cyan-400/50">
                                <div className="w-full h-0.5 bg-gradient-to-r from-transparent via-cyan-300 to-transparent shadow-[0_0_16px_rgba(34,211,238,0.9)] animate-pulse" />
                                <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-black/85 border border-cyan-400/50 text-xs font-semibold text-cyan-100">
                                  <Loader2 className="w-4 h-4 animate-spin text-cyan-300" />
                                  <span>Detecting structures &amp; coordinates...</span>
                                </div>
                              </div>
                            )}

                            {/* Interactive Glowing Callout Pins */}
                            {!scanSession.scanning &&
                              pins.map((pin, idx) => {
                                const isActive = activePin?.id === pin.id;
                                const alignLeft = pin.x > 66;
                                return (
                                  <button
                                    key={pin.id}
                                    type="button"
                                    onClick={() =>
                                      setScanSession((prev) =>
                                        prev ? { ...prev, activePinId: pin.id } : prev
                                      )
                                    }
                                    style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                                    className="group absolute -translate-x-1/2 -translate-y-1/2 z-10 focus:outline-none"
                                    aria-label={`Inspect ${pin.label}`}
                                  >
                                    <span
                                      className={`absolute inset-0 rounded-full ${
                                        isActive
                                          ? 'animate-ping bg-cyan-300/60'
                                          : 'bg-cyan-400/25 group-hover:bg-cyan-300/45'
                                      }`}
                                    />
                                    <span
                                      className={`relative w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold border-2 transition-transform ${
                                        isActive
                                          ? 'scale-115 bg-cyan-400 text-slate-950 border-white shadow-[0_0_18px_rgba(34,211,238,0.95)]'
                                          : 'bg-[#071224]/90 text-cyan-100 border-cyan-300/90 shadow-[0_0_12px_rgba(34,211,238,0.65)] group-hover:scale-110'
                                      }`}
                                    >
                                      {idx + 1}
                                    </span>

                                    {(scanSession.showLabels || isActive) && (
                                      <span
                                        className={`pointer-events-none hidden sm:block absolute top-1/2 -translate-y-1/2 whitespace-nowrap px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-opacity ${
                                          alignLeft ? 'right-full mr-2' : 'left-full ml-2'
                                        } ${
                                          isActive
                                            ? 'bg-cyan-500/90 text-slate-950 border-white shadow-[0_0_12px_rgba(34,211,238,0.6)]'
                                            : 'bg-black/85 text-cyan-100 border-cyan-400/45'
                                        }`}
                                      >
                                        {pin.label}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                          </div>
                        </div>

                        {/* Pin Inspector & Clinical Pearl Panel */}
                        <div className="space-y-3 min-w-0">
                          {scanSession.result?.summary && (
                            <div className="rounded-xl border border-indigo-400/25 bg-[#121629]/90 p-3.5 text-xs sm:text-sm text-indigo-100 leading-relaxed">
                              {scanSession.result.summary}
                            </div>
                          )}

                          {activePin && (
                            <div className="rounded-xl border border-cyan-400/45 bg-cyan-950/25 p-4 space-y-3 shadow-[0_0_20px_rgba(34,211,238,0.12)]">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                                    Pin {pins.findIndex((p) => p.id === activePin.id) + 1} · {activePin.category}
                                  </div>
                                  <h4 className="text-base font-bold text-white leading-snug mt-0.5">
                                    {activePin.label}
                                  </h4>
                                </div>
                              </div>

                              <div className="space-y-2.5 text-xs sm:text-sm">
                                <div className="rounded-lg bg-black/50 border border-cyan-400/20 p-2.5">
                                  <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300 mb-0.5">
                                    Nerve / Blood Supply &amp; Key Feature
                                  </div>
                                  <p className="text-slate-100 leading-relaxed">{activePin.supply}</p>
                                </div>

                                <div className="rounded-lg bg-black/50 border border-purple-400/25 p-2.5">
                                  <div className="text-[10px] font-semibold uppercase tracking-wider text-purple-300 mb-0.5">
                                    Clinical Pearl
                                  </div>
                                  <p className="text-slate-100 leading-relaxed">{activePin.clinicalPearl}</p>
                                </div>
                              </div>
                            </div>
                          )}

                          {pins.length > 0 && (
                            <div className="space-y-1.5">
                              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                                Detected Structures ({pins.length})
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {pins.map((pin, idx) => {
                                  const isActive = activePin?.id === pin.id;
                                  return (
                                    <button
                                      key={pin.id}
                                      type="button"
                                      onClick={() =>
                                        setScanSession((prev) =>
                                          prev ? { ...prev, activePinId: pin.id } : prev
                                        )
                                      }
                                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${
                                        isActive
                                          ? 'border-cyan-300 bg-cyan-500/25 text-white'
                                          : 'border-indigo-400/25 bg-[#121629] text-indigo-100 hover:border-cyan-400/50'
                                      }`}
                                    >
                                      <span className="font-bold text-cyan-300 tabular-nums">{idx + 1}.</span>
                                      <span>{pin.label}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </section>
                );
              })()}

              {messages.map((msg) => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl bg-indigo-950/75 border border-purple-400/35 px-4 py-3 space-y-2.5 text-sm sm:text-base text-white">
                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {msg.attachments.map((att) => (
                          <img
                            key={att.id}
                            src={att.previewUrl}
                            alt={att.name}
                            className="w-16 h-16 object-cover rounded-lg border border-purple-400/40"
                          />
                        ))}
                      </div>
                    )}
                    <p className="leading-relaxed">{msg.text}</p>
                  </div>
                </div>
              );
            }

            if (msg.isWelcome || msg.isRefusal || msg.isError || msg.isCancelled) {
              const isSpeaking = speakingId === msg.id;
              return (
                <div
                  key={msg.id}
                  className={`rounded-2xl border p-4 sm:p-5 ${
                    msg.isError
                      ? 'bg-rose-950/35 border-rose-500/40 text-rose-100'
                      : msg.isRefusal
                        ? 'bg-amber-950/30 border-amber-500/40 text-amber-100'
                        : 'bg-[#121629] border-indigo-400/25 text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-200">
                      <JarvisCoreOrb state={isSpeaking ? 'speaking' : 'idle'} size={22} />
                      <span>GPT Astra</span>
                    </span>
                    {!msg.isError && !msg.isCancelled && (
                      <button
                        type="button"
                        onClick={() => handleToggleSpeech(msg)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-[#181d36] hover:bg-indigo-900/70 border border-indigo-400/25 text-white"
                      >
                        {isSpeaking ? <Square className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                        <span>{isSpeaking ? 'Stop' : 'Listen'}</span>
                      </button>
                    )}
                  </div>
                  <p className="text-sm sm:text-[15px] leading-relaxed">{msg.text}</p>
                </div>
              );
            }

            const resp = msg.response;
            const isSpeaking = speakingId === msg.id;

            return (
              <article
                key={msg.id}
                className="rounded-2xl border border-indigo-400/25 bg-[#121629] p-4 sm:p-6 space-y-5 text-white shadow-[0_14px_40px_rgba(6,8,22,0.65)]"
              >
                {/* Top Exam-Importance Badge Row + Pure GPT Astra Branding */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-indigo-400/15">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold tracking-wide border border-amber-400/40 bg-amber-500/15 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.22)]">
                      {resp?.examImportance || '★★★ High-Yield / Long Essay'}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border border-cyan-400/40 bg-cyan-500/15 text-cyan-100 shadow-[0_0_12px_rgba(0,240,255,0.2)]">
                      <JarvisCoreOrb state={isSpeaking ? 'speaking' : 'idle'} size={18} />
                      <span>{resp?.engineBadge || 'GPT Astra'}</span>
                    </span>
                  </div>
                  <span className="text-xs font-medium text-indigo-200/80 truncate max-w-full sm:max-w-[45%]">
                    {msg.text}
                  </span>
                </div>

                {resp && (
                  <div className="space-y-4">
                    {/* Highlighted Summary Callout Banner */}
                    {resp.summary && (
                      <section className="rounded-xl border border-purple-500/50 bg-purple-950/40 p-4 sm:p-5 shadow-[0_0_24px_rgba(168,85,247,0.14)]">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-purple-300 mb-1.5">
                          GPT Astra Core Summary
                        </div>
                        <p className="text-sm sm:text-[15px] text-white leading-relaxed">
                          {renderAstraRichText(resp.summary)}
                        </p>
                      </section>
                    )}

                    {/* Subtle ▼ Breakdown Divider */}
                    {(resp.sectionA.items.length > 0 ||
                      resp.sectionB.content ||
                      resp.sectionC.items.length > 0) && (
                      <div className="flex items-center gap-3 py-0.5 select-none" aria-hidden="true">
                        <div className="h-px flex-1 bg-purple-500/35" />
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-purple-300/90">
                          <span>▼</span>
                          <span>Astra Breakdown</span>
                        </span>
                        <div className="h-px flex-1 bg-purple-500/35" />
                      </div>
                    )}

                    {/* Structured A, B, C Sections with Continuous Glowing Left-Accent Border */}
                    {(resp.sectionA.items.length > 0 ||
                      resp.sectionB.content ||
                      resp.sectionC.items.length > 0) && (
                      <div className="border-l-2 border-purple-400 shadow-[-2px_0_12px_rgba(192,132,252,0.28)] pl-4 sm:pl-5 space-y-4">
                        {resp.sectionA.items.length > 0 && (
                          <section className="rounded-xl bg-[#181d36] border border-indigo-400/20 p-4 space-y-2.5">
                            <h3 className="text-xs font-bold tracking-wide uppercase text-purple-300 flex items-center gap-2">
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-purple-500/25 border border-purple-400/40 text-purple-100 text-[11px]">
                                A
                              </span>
                              <span>{resp.sectionA.title}</span>
                            </h3>
                            <ul className="space-y-2.5 text-sm sm:text-[15px] text-white leading-relaxed">
                              {resp.sectionA.items.map((item, idx) => (
                                <li key={idx} className="flex items-start gap-2.5">
                                  <span className="font-mono text-xs text-purple-300/90 mt-1 tabular-nums shrink-0">
                                    {String(idx + 1).padStart(2, '0')}.
                                  </span>
                                  <span>{renderAstraRichText(item)}</span>
                                </li>
                              ))}
                            </ul>
                          </section>
                        )}

                        {resp.sectionB.content && (
                          <section className="rounded-xl bg-[#181d36] border border-indigo-400/20 p-4 space-y-2">
                            <h3 className="text-xs font-bold tracking-wide uppercase text-rose-300 flex items-center gap-2">
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-rose-500/20 border border-rose-400/40 text-rose-100 text-[11px]">
                                B
                              </span>
                              <span>{resp.sectionB.title}</span>
                            </h3>
                            <p className="text-sm sm:text-[15px] text-white leading-relaxed">
                              {renderAstraRichText(resp.sectionB.content)}
                            </p>
                          </section>
                        )}

                        {resp.sectionC.items.length > 0 && (
                          <section className="rounded-xl bg-[#181d36] border border-indigo-400/20 p-4 space-y-2.5">
                            <h3 className="text-xs font-bold tracking-wide uppercase text-amber-300 flex items-center gap-2">
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-100 text-[11px]">
                                C
                              </span>
                              <span>{resp.sectionC.title}</span>
                            </h3>
                            <ul className="space-y-2 text-sm sm:text-[15px] text-white leading-relaxed">
                              {resp.sectionC.items.map((pearl, idx) => (
                                <li key={idx} className="flex items-start gap-2.5">
                                  <span className="text-emerald-300 mt-0.5 shrink-0">•</span>
                                  <span>{renderAstraRichText(pearl)}</span>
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
                  <span className="text-xs font-medium text-purple-300/85">GPT Astra</span>
                  <button
                    type="button"
                    onClick={() => handleToggleSpeech(msg)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#181d36] hover:bg-indigo-900/70 border border-indigo-400/25 text-white transition-colors"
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

          {!stageActive && !loading && (
            <div className="mt-auto pt-2 flex flex-col gap-4">
              {/* Open interactive 3D viewport window — eyes, 4-layer core & telemetry HUD sit in the centered boot stage */}
              <div className="min-h-[300px] sm:min-h-[340px] pointer-events-none select-none" />

              <section className="space-y-2.5 pointer-events-auto">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-cyan-200/80 text-center sm:text-left">
                  Try Deep MBBS Reasoning Prompts
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void handleSubmit(q, 'reasoning')}
                      className="text-left px-4 py-3 rounded-xl border border-cyan-400/20 bg-[#121629]/80 backdrop-blur-sm hover:border-purple-400/55 hover:bg-[#181d36]/90 text-sm text-indigo-100 transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </section>
            </div>
          )}

          {loading && (
            <div className="relative mt-5 rounded-2xl border border-[#FF1A1A]/50 bg-black/95 p-4 sm:p-5 flex items-center justify-between gap-3 text-sm text-white shadow-[0_0_30px_rgba(255,26,26,0.22)]">
              <HudCornerBrackets tone="red" />
              <div className="flex items-center gap-3.5 min-w-0">
                <JarvisCoreOrb state="thinking" size={48} />
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-white">GPT Astra is analyzing...</span>
                    <HudTelemetryPill prefix="ASTRA-CORE" state="thinking" />
                  </div>
                  <p className="text-xs text-[#FF4D4D]/90 truncate">
                    Processing spatial vision, strokes &amp; deep reasoning
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCancel}
                className="relative z-10 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-rose-400/45 bg-rose-500/15 hover:bg-rose-500/25 text-rose-100 transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            </div>
          )}

          <div ref={scrollEndRef} />
          </div>
        </div>
      </div>

      {/* Bottom Composer */}
      <div className="border-t border-[#0088FF]/25 bg-black px-4 sm:px-6 py-3.5">
        <form onSubmit={handleFormSubmit} className="max-w-5xl mx-auto flex items-end gap-2.5">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            placeholder={activePreset.placeholder}
            aria-label="Ask GPT Astra"
            className="flex-1 resize-none rounded-xl border border-[#0088FF]/35 bg-black/90 px-4 py-3 text-sm sm:text-base text-white placeholder:text-slate-400 focus:outline-none focus:border-[#00D4FF] max-h-32"
          />
          {voiceInput.supported && !loading && (
            <button
              type="button"
              onClick={voiceInput.toggleListening}
              aria-label={voiceInput.isListening ? 'Stop voice input' : 'Start voice input'}
              title={voiceInput.isListening ? 'Stop voice input' : 'Voice input'}
              className={`inline-flex items-center justify-center p-3 rounded-xl border transition-all shrink-0 ${
                voiceInput.isListening
                  ? 'border-[#00D4FF] bg-[#0088FF]/25 text-white shadow-[0_0_16px_rgba(0,212,255,0.5)]'
                  : 'border-[#0088FF]/35 bg-black/90 text-[#00D4FF] hover:bg-[#0088FF]/15'
              }`}
            >
              {voiceInput.isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          )}
          {loading ? (
            <button
              type="button"
              onClick={handleCancel}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-[#FF1A1A]/55 bg-[#FF1A1A]/20 hover:bg-[#FF1A1A]/30 text-white text-sm font-semibold transition-all whitespace-nowrap shrink-0"
            >
              <X className="w-4 h-4" />
              <span>Cancel</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={(!input.trim() && attachments.length === 0) || preparingMedia}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-[#0066CC] to-[#00A8FF] hover:from-[#0088FF] hover:to-[#00D4FF] disabled:opacity-45 disabled:pointer-events-none text-white text-sm font-semibold shadow-[0_0_18px_rgba(0,136,255,0.35)] transition-all whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Ask GPT Astra</span>
            </button>
          )}
        </form>
      </div>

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
