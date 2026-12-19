import { useEffect, useRef } from 'react';

interface SpeechRecognitionResultAlternative {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionResultAlternative;
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  readonly error?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

// Matches "Hey MedPlus" and common Web Speech phonetic variants, capturing any trailing question.
const WAKE_WORD_REGEX =
  /(?:^|[\s,.;:!?])(?:hey|ok|okay|hi)\s+(?:med\s*plus|med-plus|mad\s*plus|met\s*plus|medplus)(?:[\s,.;:!?\-–—]+(.*))?$/i;

function extractWakePhrase(transcript: string): { matched: boolean; question?: string } {
  const match = WAKE_WORD_REGEX.exec(transcript);
  if (!match) return { matched: false };
  const rawQuestion = (match[1] ?? '').replace(/^[\s,.;:!?\-–—]+/, '').trim();
  return {
    matched: true,
    question: rawQuestion.length > 0 ? rawQuestion : undefined,
  };
}

interface UseGlobalWakeWordOptions {
  /** Whether the wake-word engine should be active (e.g., user is signed in). */
  enabled: boolean;
  /** Temporarily pause recognition (e.g., while AI is speaking or manual mic input is active). */
  paused?: boolean;
  /** Called immediately when "Hey MedPlus" is detected, with any spoken question that followed. */
  onWakeWord: (question?: string) => void;
}

/**
 * Global hands-free "Hey MedPlus" wake-word listener using the Web Speech API with
 * safe auto-restart, interim-to-final question capture, and permission-denial backoff.
 */
export function useGlobalWakeWord({
  enabled,
  paused = false,
  onWakeWord,
}: UseGlobalWakeWordOptions) {
  const onWakeWordRef = useRef(onWakeWord);
  onWakeWordRef.current = onWakeWord;

  const enabledRef = useRef(enabled);
  const pausedRef = useRef(paused);
  enabledRef.current = enabled;
  pausedRef.current = paused;

  useEffect(() => {
    if (!enabled || paused) return;

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    let disposed = false;
    let recognition: SpeechRecognitionInstance | null = null;
    let restartTimer: number | null = null;
    let dispatchTimer: number | null = null;
    let pendingQuestion: string | undefined;
    let lastTriggerAt = 0;
    let lastDispatchedSignature = '';
    let permissionBlocked = false;
    let retriedOnGesture = false;
    let errorBackoffMs = 450;

    const clearTimers = () => {
      if (restartTimer !== null) {
        window.clearTimeout(restartTimer);
        restartTimer = null;
      }
      if (dispatchTimer !== null) {
        window.clearTimeout(dispatchTimer);
        dispatchTimer = null;
      }
    };

    const fireWakeWord = (question?: string, signature?: string) => {
      if (disposed || !enabledRef.current || pausedRef.current) return;
      const now = Date.now();
      if (now - lastTriggerAt < 2200) return;
      if (signature && signature === lastDispatchedSignature && now - lastTriggerAt < 4000) {
        return;
      }
      lastTriggerAt = now;
      if (signature) lastDispatchedSignature = signature;
      pendingQuestion = undefined;
      if (dispatchTimer !== null) {
        window.clearTimeout(dispatchTimer);
        dispatchTimer = null;
      }
      onWakeWordRef.current(question);
    };

    const scheduleRestart = (delayMs: number) => {
      if (disposed || !enabledRef.current || pausedRef.current || permissionBlocked) return;
      if (restartTimer !== null) {
        window.clearTimeout(restartTimer);
      }
      restartTimer = window.setTimeout(() => {
        restartTimer = null;
        startRecognition();
      }, delayMs);
    };

    const startRecognition = () => {
      if (disposed || !enabledRef.current || pausedRef.current || permissionBlocked) return;
      if (recognition) return;

      try {
        const rec = new Ctor();
        rec.lang = 'en-IN';
        rec.continuous = true;
        rec.interimResults = true;

        rec.onstart = () => {
          errorBackoffMs = 450;
        };

        rec.onresult = (event) => {
          if (disposed || !enabledRef.current || pausedRef.current) return;

          // Combine recent results from event.resultIndex onward so multi-word phrases stay intact.
          const startIdx = Math.max(0, event.resultIndex);
          let combined = '';
          let anyFinal = false;

          for (let i = startIdx; i < event.results.length; i++) {
            const res = event.results[i];
            const piece = res?.[0]?.transcript;
            if (piece) {
              combined += (combined ? ' ' : '') + piece;
            }
            if (res?.isFinal) anyFinal = true;
          }

          // Fallback: also inspect the most recent single segment in case continuous buffer split oddly.
          const latestRes = event.results[event.results.length - 1];
          const latestText = latestRes?.[0]?.transcript?.trim() ?? '';
          const candidate = WAKE_WORD_REGEX.test(combined) ? combined.trim() : latestText;
          if (!candidate) return;

          const parsed = extractWakePhrase(candidate);
          if (!parsed.matched) return;

          const signature = `${parsed.question ?? '__open__'}`;
          const wordCount = parsed.question ? parsed.question.split(/\s+/).filter(Boolean).length : 0;

          if (parsed.question && (anyFinal || latestRes?.isFinal) && wordCount >= 2) {
            fireWakeWord(parsed.question, signature);
            return;
          }

          pendingQuestion = parsed.question;
          if (dispatchTimer !== null) {
            window.clearTimeout(dispatchTimer);
          }
          const waitMs = parsed.question ? 1350 : 1050;
          dispatchTimer = window.setTimeout(() => {
            dispatchTimer = null;
            fireWakeWord(pendingQuestion, `${pendingQuestion ?? '__open__'}`);
          }, waitMs);
        };

        rec.onerror = (event) => {
          const code = event?.error ?? '';
          if (code === 'not-allowed' || code === 'service-not-allowed') {
            permissionBlocked = true;
            if (!retriedOnGesture) {
              window.addEventListener('pointerdown', handleGestureRetry, { once: true, passive: true });
            }
          } else if (code === 'network' || code === 'audio-capture') {
            errorBackoffMs = 1200;
          }
        };

        rec.onend = () => {
          if (recognition === rec) {
            recognition = null;
          }
          if (!disposed && enabledRef.current && !pausedRef.current && !permissionBlocked) {
            scheduleRestart(errorBackoffMs);
          }
        };

        recognition = rec;
        rec.start();
      } catch {
        recognition = null;
        scheduleRestart(1200);
      }
    };

    const handleGestureRetry = () => {
      if (disposed || retriedOnGesture || !enabledRef.current || pausedRef.current) return;
      retriedOnGesture = true;
      permissionBlocked = false;
      startRecognition();
    };

    startRecognition();

    return () => {
      disposed = true;
      clearTimers();
      window.removeEventListener('pointerdown', handleGestureRetry);
      if (recognition) {
        const current = recognition;
        recognition = null;
        try {
          current.onend = null;
          current.onerror = null;
          current.onresult = null;
          current.abort();
        } catch {
          // Ignore teardown errors
        }
      }
    };
  }, [enabled, paused]);
}
