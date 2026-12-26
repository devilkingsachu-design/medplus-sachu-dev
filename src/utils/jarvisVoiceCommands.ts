import { useCallback, useEffect, useRef, useState } from 'react';
import { AnatomicalLayerId } from '../types/medical';
import {
  formatUltronSpokenText,
  pulseUltronSyllable,
  selectDeepUltronVoice,
  startUltronResonance,
  stopUltronSpeech,
  ULTRON_VOICE_PITCH,
  ULTRON_VOICE_RATE,
  waitForSpeechVoices,
} from './ultronAudioEngine';

export type JarvisNavTarget =
  | 'atlas3d'
  | 'subjects19'
  | 'competitivePyqs'
  | 'slides'
  | 'gptAstra'
  | 'codeBlue'
  | 'bioFlow'
  | 'embryology4d';

export interface JarvisIsolateTarget {
  structureId: string;
  layerFocus: AnatomicalLayerId[];
  caption: string;
}

export type JarvisCommandAction =
  | {
      kind: 'external_open';
      url: string;
      label: string;
      speech: string;
    }
  | {
      kind: 'navigate';
      tab: JarvisNavTarget;
      speech: string;
      isolateTarget?: JarvisIsolateTarget;
    }
  | {
      kind: 'hand_control';
      enabled: boolean;
      speech: string;
    }
  | {
      kind: 'stop_talking';
    }
  | {
      kind: 'call_satan';
      speech: string;
    }
  | {
      kind: 'exit_satan';
      speech: string;
    }
  | {
      kind: 'call_syntax';
      speech: string;
    }
  | {
      kind: 'exit_syntax';
      speech: string;
    };

// Optional leading wake phrases so commands work with or without them.
const WAKE_PREFIX_REGEX =
  /^(?:hey|ok|okay|hi)\s+(?:med\s*plus|med-plus|mad\s*plus|met\s*plus|medplus|jarvis|astra)[\s,.;:!?\-–—]*/i;

const ORGAN_MAP: Array<{
  pattern: RegExp;
  label: string;
  target: JarvisIsolateTarget;
}> = [
  {
    pattern: /\b(heart|cardiac|ventricle|atrium|coronary)\b/i,
    label: 'Heart',
    target: {
      structureId: 'heart-chambers',
      layerFocus: ['cardiovascular'],
      caption: 'Voice-isolated Heart & Chambers',
    },
  },
  {
    pattern: /\b(brain|cerebrum|cerebellum|cortex|circle of willis|brainstem)\b/i,
    label: 'Brain',
    target: {
      structureId: 'brain-cerebrum',
      layerFocus: ['nervous'],
      caption: 'Voice-isolated Brain & Cerebrum',
    },
  },
  {
    pattern: /\b(lung|lungs|trachea|bronch|pulmonary)\b/i,
    label: 'Lungs',
    target: {
      structureId: 'lungs-tracheobronchial',
      layerFocus: ['respiratory'],
      caption: 'Voice-isolated Lungs & Tracheobronchial Tree',
    },
  },
  {
    pattern: /\b(liver|gallbladder|hepatic|biliary)\b/i,
    label: 'Liver',
    target: {
      structureId: 'liver-gallbladder',
      layerFocus: ['digestive'],
      caption: 'Voice-isolated Liver & Gallbladder',
    },
  },
  {
    pattern: /\b(kidney|kidneys|ureter|renal|nephron)\b/i,
    label: 'Kidneys',
    target: {
      structureId: 'kidneys-ureters',
      layerFocus: ['urogenital'],
      caption: 'Voice-isolated Kidneys & Ureters',
    },
  },
  {
    pattern: /\b(skull|cranium|mandible)\b/i,
    label: 'Skull',
    target: {
      structureId: 'cranium-skull',
      layerFocus: ['skeletal'],
      caption: 'Voice-isolated Cranium & Skull',
    },
  },
  {
    pattern: /\b(thorax|rib|ribs|ribcage|thoracic cage|sternum)\b/i,
    label: 'Thoracic Cage',
    target: {
      structureId: 'thoracic-cage',
      layerFocus: ['skeletal'],
      caption: 'Voice-isolated Thoracic Cage',
    },
  },
  {
    pattern: /\b(intestine|intestines|colon|bowel|gut|gi)\b/i,
    label: 'Intestines',
    target: {
      structureId: 'intestines-colon',
      layerFocus: ['digestive'],
      caption: 'Voice-isolated Intestines & Colon',
    },
  },
  {
    pattern: /\b(uterus|ovary|ovaries|pelvis|female pelvis)\b/i,
    label: 'Uterus & Ovaries',
    target: {
      structureId: 'uterus-ovaries',
      layerFocus: ['urogenital'],
      caption: 'Voice-isolated Uterus & Ovaries',
    },
  },
];

function stripTrailingPunctuation(s: string): string {
  return s.replace(/^[\s,.;:!?\-–—]+|[\s,.;:!?\-–—]+$/g, '').trim();
}

/**
 * Intercepts spoken Jarvis Live commands (external sites/apps, tab navigation,
 * 3D organ isolation, hologram mode, hand control, and mute/stop) BEFORE calling Gemini.
 */
export function parseJarvisVoiceCommand(rawInput: string): JarvisCommandAction | null {
  let cleaned = stripTrailingPunctuation(rawInput);
  if (!cleaned) return null;

  // Strip optional leading wake phrase ("Hey MedPlus", "Hey Jarvis", etc.)
  cleaned = stripTrailingPunctuation(cleaned.replace(WAKE_PREFIX_REGEX, ''));
  if (!cleaned) return null;

  const lower = cleaned.toLowerCase();

  // 1) Stop talking / Mute
  if (
    /^(?:stop\s+(?:talking|speaking|voice|it)|mute(?:\s+(?:yourself|voice|audio))?|quiet|be\s+quiet|shut\s+up|silence|cancel\s+speech)$/i.test(
      lower
    )
  ) {
    return { kind: 'stop_talking' };
  }

  // 1b) "Call Satan" Overdrive Hacker Terminal commands
  if (
    /\b(?:call\s+satan|summon\s+satan|satan\s+(?:mode|overdrive|terminal)|activate\s+satan|overdrive\s+mode|open\s+hacker\s+terminal|hacker\s+mode)\b/i.test(
      lower
    )
  ) {
    return {
      kind: 'call_satan',
      speech: 'Blackout engaged. Initiating Satan Overdrive terminal, Sachu.',
    };
  }
  if (
    /\b(?:exit\s+satan|close\s+satan|disable\s+satan|deactivate\s+satan|end\s+overdrive|exit\s+hacker\s+terminal|return\s+to\s+jarvis|back\s+to\s+normal)\b/i.test(
      lower
    )
  ) {
    return {
      kind: 'exit_satan',
      speech: 'Overdrive disengaged. Returning to Jarvis Core, Sachu.',
    };
  }

  // 1c) "Call Syntax" Minimalist Workspace commands
  if (
    /\b(?:call\s+syntax|open\s+syntax|activate\s+syntax|syntax\s+(?:mode|workspace|terminal)|start\s+syntax)\b/i.test(
      lower
    )
  ) {
    return {
      kind: 'call_syntax',
      speech: 'SYNTAX workspace ready.',
    };
  }
  if (/\b(?:exit\s+syntax|close\s+syntax|disable\s+syntax|deactivate\s+syntax)\b/i.test(lower)) {
    return {
      kind: 'exit_syntax',
      speech: 'SYNTAX closed.',
    };
  }

  // 2) External YouTube search / play
  const ytSearchMatch =
    /^(?:search|play|find|look\s*up)\s+(.+?)\s+(?:on|in)\s+you\s*tube$/i.exec(cleaned) ||
    /^(?:you\s*tube)\s+(?:search|play)\s+(.+)$/i.exec(cleaned);
  if (ytSearchMatch?.[1]) {
    const topic = stripTrailingPunctuation(ytSearchMatch[1]);
    if (topic) {
      return {
        kind: 'external_open',
        url: `https://www.youtube.com/results?search_query=${encodeURIComponent(topic)}`,
        label: `YouTube: ${topic}`,
        speech: `Searching YouTube for ${topic}, Sachu.`,
      };
    }
  }

  // 3) External Google search
  const googleSearchMatch =
    /^(?:search|google|look\s*up|find)\s+(.+?)\s+(?:on|in)\s+google$/i.exec(cleaned) ||
    /^google\s+(.+)$/i.exec(cleaned);
  if (googleSearchMatch?.[1]) {
    const query = stripTrailingPunctuation(googleSearchMatch[1]);
    if (query) {
      return {
        kind: 'external_open',
        url: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
        label: `Google: ${query}`,
        speech: `Searching Google for ${query}, Sachu.`,
      };
    }
  }

  // 4) Direct external site/app launchers
  if (/^(?:open|launch|go\s+to|start)\s+you\s*tube$/i.test(lower)) {
    return {
      kind: 'external_open',
      url: 'https://youtube.com',
      label: 'YouTube',
      speech: 'Opening YouTube, Sachu.',
    };
  }
  if (/^(?:open|launch|go\s+to|start)\s+whats\s*app$/i.test(lower)) {
    return {
      kind: 'external_open',
      url: 'https://wa.me',
      label: 'WhatsApp',
      speech: 'Opening WhatsApp, Sachu.',
    };
  }
  if (/^(?:open|launch|go\s+to|start)\s+instagram$/i.test(lower)) {
    return {
      kind: 'external_open',
      url: 'https://instagram.com',
      label: 'Instagram',
      speech: 'Opening Instagram, Sachu.',
    };
  }

  // 5) MediaPipe hand control toggles
  if (/\b(?:turn\s+on|enable|activate|start)\s+(?:the\s+)?hand\s+(?:control|tracking|gestures?)\b/i.test(lower)) {
    return {
      kind: 'hand_control',
      enabled: true,
      speech: 'Hand control activated, Sachu.',
    };
  }
  if (/\b(?:turn\s+off|disable|deactivate|stop)\s+(?:the\s+)?hand\s+(?:control|tracking|gestures?)\b/i.test(lower)) {
    return {
      kind: 'hand_control',
      enabled: false,
      speech: 'Hand control deactivated, Sachu.',
    };
  }

  // 7) Isolate [organ] in 3D Atlas
  const isolateMatch = /^(?:isolate|focus(?:\s+on)?|dissect)\s+(?:the\s+)?(.+)$/i.exec(cleaned);
  if (isolateMatch?.[1]) {
    const organPhrase = isolateMatch[1];
    const matched = ORGAN_MAP.find((item) => item.pattern.test(organPhrase));
    if (matched) {
      return {
        kind: 'navigate',
        tab: 'atlas3d',
        isolateTarget: matched.target,
        speech: `Opening 3D Atlas and isolating ${matched.label}, Sachu.`,
      };
    }
  }

  // 8) Internal MedPlus AI tab navigation
  if (/\b(?:open|go\s+to|show|launch|switch\s+to)\s+(?:the\s+)?3\s*d\s*atlas\b|\bopen\s+atlas\b/i.test(lower)) {
    return {
      kind: 'navigate',
      tab: 'atlas3d',
      speech: 'Opening 3D Atlas, Sachu.',
    };
  }
  if (/\b(?:open|go\s+to|show|launch|switch\s+to)\s+(?:the\s+)?(?:slide\s+identification|slides|histology(?:\s+slides)?)\b/i.test(lower)) {
    return {
      kind: 'navigate',
      tab: 'slides',
      speech: 'Opening Slide Identification, Sachu.',
    };
  }
  if (/\b(?:open|go\s+to|show|launch|switch\s+to)\s+(?:the\s+)?embryology(?:\s*4\s*d)?\b/i.test(lower)) {
    return {
      kind: 'navigate',
      tab: 'embryology4d',
      speech: 'Opening Embryology 4D, Sachu.',
    };
  }
  if (/\b(?:open|go\s+to|show|launch|switch\s+to)\s+(?:the\s+)?bio[\s-]*flow(?:\s*3\s*d)?\b/i.test(lower)) {
    return {
      kind: 'navigate',
      tab: 'bioFlow',
      speech: 'Opening Bio-Flow 3D, Sachu.',
    };
  }
  if (/\b(?:open|go\s+to|show|launch|switch\s+to)\s+(?:the\s+)?(?:icu|code\s*blue(?:\s+icu)?)\b/i.test(lower)) {
    return {
      kind: 'navigate',
      tab: 'codeBlue',
      speech: 'Opening ICU Simulator, Sachu.',
    };
  }
  if (/\b(?:open|go\s+to|show|launch|switch\s+to)\s+(?:the\s+)?nmc(?:\s+question(?:\s+answer)?)?\b/i.test(lower)) {
    return {
      kind: 'navigate',
      tab: 'subjects19',
      speech: 'Opening NMC Question Answer Bank, Sachu.',
    };
  }
  if (/\b(?:open|go\s+to|show|launch|switch\s+to)\s+(?:the\s+)?(?:neet\s*pg|neet|ini[\s-]*cet|usmle|pyqs?)\b/i.test(lower)) {
    return {
      kind: 'navigate',
      tab: 'competitivePyqs',
      speech: 'Opening NEET PG, INI-CET, and USMLE PYQs, Sachu.',
    };
  }
  if (/\b(?:open|go\s+to|show|launch|switch\s+to)\s+(?:the\s+)?(?:gpt\s*astra|astra)\b/i.test(lower)) {
    return {
      kind: 'navigate',
      tab: 'gptAstra',
      speech: 'Opening GPT Astra, Sachu.',
    };
  }

  return null;
}

let jarvisSpeakSeq = 0;

/**
 * Speaks a deep metallic Ultron confirmation or answer (pitch 0.52, rate 0.88)
 * with dramatic pause cadence and synchronized Web Audio sub-bass resonator hum.
 */
export function speakJarvisReply(
  text: string,
  callbacks?: { onStart?: () => void; onEnd?: () => void }
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    stopUltronSpeech();
    callbacks?.onEnd?.();
    return;
  }

  const cleaned = text
    .replace(/\[pill:[a-z]+:([^\]]+)\]/gi, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[*#`~_>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const spokenText = formatUltronSpokenText(cleaned);
  if (!spokenText) {
    stopUltronSpeech();
    callbacks?.onEnd?.();
    return;
  }

  jarvisSpeakSeq += 1;
  const seq = jarvisSpeakSeq;
  stopUltronSpeech();
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }

  const run = (loadedVoices: SpeechSynthesisVoice[]) => {
    if (seq !== jarvisSpeakSeq) return;
    // Re-fetch voices immediately before speaking to guarantee the deepest male voice
    const freshVoices = window.speechSynthesis.getVoices();
    const chosen = selectDeepUltronVoice(
      freshVoices.length > 0 ? freshVoices : loadedVoices
    );
    const utterance = new SpeechSynthesisUtterance(spokenText);
    if (chosen) {
      utterance.voice = chosen;
      utterance.lang = chosen.lang;
    } else {
      utterance.lang = 'en-GB';
    }
    utterance.pitch = ULTRON_VOICE_PITCH;
    utterance.rate = ULTRON_VOICE_RATE;

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      if (seq === jarvisSpeakSeq) {
        stopUltronSpeech();
        callbacks?.onEnd?.();
      }
    };
    utterance.onstart = () => {
      if (seq === jarvisSpeakSeq) {
        startUltronResonance();
        callbacks?.onStart?.();
      }
    };
    utterance.onboundary = () => {
      if (seq === jarvisSpeakSeq) {
        pulseUltronSyllable(0.75 + Math.random() * 0.25);
      }
    };
    utterance.onend = finish;
    utterance.onerror = finish;

    window.speechSynthesis.speak(utterance);
  };

  const immediate = window.speechSynthesis.getVoices();
  if (immediate.length > 0) {
    run(immediate);
    return;
  }

  void waitForSpeechVoices().then((loaded) => {
    if (seq !== jarvisSpeakSeq) return;
    run(loaded);
  });
}

export function stopJarvisSpeech(): void {
  jarvisSpeakSeq += 1;
  stopUltronSpeech();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionErrorLike {
  readonly error?: string;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((ev: SpeechRecognitionErrorLike) => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SpeechRecCtor = new () => SpeechRecognitionLike;

function getRecCtor(): SpeechRecCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecCtor;
    webkitSpeechRecognition?: SpeechRecCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

interface UseJarvisLiveLoopOptions {
  /** Pause listening while AI is thinking/speaking so Jarvis never hears itself. */
  paused: boolean;
  /** Called with the complete spoken phrase when the user finishes speaking. */
  onUtterance: (transcript: string) => void;
}

/**
 * Continuous hands-free Jarvis Live voice conversation loop using browser SpeechRecognition
 * with interim live subtitles, auto-submit on pause/final, and safe restart after speech ends.
 */
export function useJarvisLiveLoop({ paused, onUtterance }: UseJarvisLiveLoopOptions) {
  const [liveEnabled, setLiveEnabled] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [liveSubtitle, setLiveSubtitle] = useState('');
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const supported = getRecCtor() !== null;

  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const enabledRef = useRef(liveEnabled);
  enabledRef.current = liveEnabled;
  const onUtteranceRef = useRef(onUtterance);
  onUtteranceRef.current = onUtterance;

  const toggleLive = useCallback(() => {
    setErrorNotice(null);
    setLiveSubtitle('');
    setLiveEnabled((prev) => !prev);
  }, []);

  const disableLive = useCallback(() => {
    setLiveEnabled(false);
    setLiveSubtitle('');
    setIsListening(false);
  }, []);

  useEffect(() => {
    if (!liveEnabled || paused) {
      setIsListening(false);
      return;
    }
    const Ctor = getRecCtor();
    if (!Ctor) {
      setErrorNotice('Voice recognition is not supported in this browser.');
      setLiveEnabled(false);
      return;
    }

    let disposed = false;
    let rec: SpeechRecognitionLike | null = null;
    let silenceTimer: number | null = null;
    let restartTimer: number | null = null;
    let latestTranscript = '';
    let submittedCurrent = false;
    let blocked = false;

    const clearTimers = () => {
      if (silenceTimer !== null) {
        window.clearTimeout(silenceTimer);
        silenceTimer = null;
      }
      if (restartTimer !== null) {
        window.clearTimeout(restartTimer);
        restartTimer = null;
      }
    };

    const flushUtterance = (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || submittedCurrent || disposed || pausedRef.current || !enabledRef.current) return;
      submittedCurrent = true;
      latestTranscript = '';
      clearTimers();
      setLiveSubtitle('');
      try {
        rec?.stop();
      } catch {
        // ignore
      }
      onUtteranceRef.current(trimmed);
    };

    const start = () => {
      if (disposed || pausedRef.current || !enabledRef.current || blocked || rec) return;
      submittedCurrent = false;
      latestTranscript = '';
      try {
        const instance = new Ctor();
        instance.lang = 'en-IN';
        instance.continuous = true;
        instance.interimResults = true;

        instance.onstart = () => {
          if (!disposed) {
            setIsListening(true);
            setErrorNotice(null);
          }
        };

        instance.onresult = (event) => {
          if (disposed || pausedRef.current || !enabledRef.current) return;
          let interim = '';
          let finalText = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            const piece = res?.[0]?.transcript ?? '';
            if (res?.isFinal) {
              finalText += (finalText ? ' ' : '') + piece;
            } else {
              interim += (interim ? ' ' : '') + piece;
            }
          }
          const combined = (finalText || interim).trim();
          if (!combined) return;
          latestTranscript = combined;
          setLiveSubtitle(combined);

          if (silenceTimer !== null) {
            window.clearTimeout(silenceTimer);
            silenceTimer = null;
          }

          if (finalText.trim()) {
            flushUtterance(finalText.trim());
            return;
          }

          // Auto-submit on natural 1.15s pause after speaking
          silenceTimer = window.setTimeout(() => {
            silenceTimer = null;
            flushUtterance(latestTranscript);
          }, 1150);
        };

        instance.onerror = (ev) => {
          const code = ev?.error ?? '';
          if (code === 'not-allowed' || code === 'service-not-allowed') {
            blocked = true;
            setErrorNotice('Microphone permission blocked. Allow mic access and try again.');
            setLiveEnabled(false);
          }
        };

        instance.onend = () => {
          if (rec === instance) rec = null;
          if (!disposed) setIsListening(false);
          if (!disposed && !pausedRef.current && enabledRef.current && !blocked && !submittedCurrent) {
            restartTimer = window.setTimeout(() => {
              restartTimer = null;
              start();
            }, 350);
          }
        };

        rec = instance;
        instance.start();
      } catch {
        rec = null;
        restartTimer = window.setTimeout(() => {
          restartTimer = null;
          start();
        }, 700);
      }
    };

    start();

    return () => {
      disposed = true;
      clearTimers();
      setIsListening(false);
      if (rec) {
        const cur = rec;
        rec = null;
        try {
          cur.onend = null;
          cur.onerror = null;
          cur.onresult = null;
          cur.abort();
        } catch {
          // ignore
        }
      }
    };
  }, [liveEnabled, paused]);

  return {
    supported,
    liveEnabled,
    isListening,
    liveSubtitle,
    errorNotice,
    toggleLive,
    disableLive,
    setLiveSubtitle,
  };
}
