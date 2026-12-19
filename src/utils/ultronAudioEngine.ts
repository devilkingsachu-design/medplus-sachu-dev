/**
 * Web Audio API metallic Ultron resonance engine & real-time AnalyserNode telemetry.
 *
 * Plays MP3 audio returned from /api/tts through:
 *   Low-Shelf BiquadFilter (130 Hz, +5 dB) -> deep chest bass
 *   Peaking BiquadFilter (1400 Hz, +4 dB, Q 2.5) -> metallic clarity
 *   Short Comb-Filter Delay (0.011 s, 0.24 feedback loop, subtle dry/wet mix) -> hollow doubling
 *   AnalyserNode -> real-time word-by-word amplitude driving the 3D plasma orb pulse
 */

interface UltronAudioState {
  ctx: AudioContext | null;
  analyser: AnalyserNode | null;
  freqData: Uint8Array<ArrayBuffer> | null;
  timeData: Uint8Array<ArrayBuffer> | null;
  activeSource: AudioBufferSourceNode | null;
  activeAbort: AbortController | null;
  playbackSeq: number;
  isPlaying: boolean;
  smoothedLevel: number;
  cache: Map<string, ArrayBuffer>;
}

const state: UltronAudioState = {
  ctx: null,
  analyser: null,
  freqData: null,
  timeData: null,
  activeSource: null,
  activeAbort: null,
  playbackSeq: 0,
  isPlaying: false,
  smoothedLevel: 0,
  cache: new Map(),
};

const MAX_CACHE_ENTRIES = 10;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (state.ctx && state.ctx.state !== 'closed') {
    return state.ctx;
  }
  const win = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  if (!Ctor) return null;

  try {
    state.ctx = new Ctor();
    const analyser = state.ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.72;
    state.analyser = analyser;
    state.freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    state.timeData = new Uint8Array(new ArrayBuffer(analyser.fftSize));
    return state.ctx;
  } catch {
    return null;
  }
}

/**
 * Stops any in-flight /api/tts request and active Web Audio Ultron playback.
 */
export function stopUltronSpeech(): void {
  state.playbackSeq += 1;
  state.isPlaying = false;
  state.smoothedLevel = 0;

  if (state.activeAbort) {
    try {
      state.activeAbort.abort();
    } catch {
      // Ignore abort errors
    }
    state.activeAbort = null;
  }

  if (state.activeSource) {
    const src = state.activeSource;
    state.activeSource = null;
    try {
      src.onended = null;
      src.stop(0);
      src.disconnect();
    } catch {
      // Ignore already-stopped source errors
    }
  }
}

/**
 * Returns whether Web Audio Ultron neural playback is currently active.
 */
export function isUltronAudioPlaying(): boolean {
  return state.isPlaying;
}

/**
 * Returns real-time normalized speech amplitude [0..1] from the AnalyserNode
 * so the Crimson Red 3D plasma orb pulses directly with every spoken word.
 */
export function getUltronAudioLevel(): number {
  if (!state.isPlaying || !state.analyser || !state.timeData || !state.freqData) {
    state.smoothedLevel *= 0.82;
    if (state.smoothedLevel < 0.005) state.smoothedLevel = 0;
    return state.smoothedLevel;
  }

  // RMS energy from waveform time-domain samples gives ultra-crisp syllable transients
  state.analyser.getByteTimeDomainData(state.timeData);
  let sumSq = 0;
  for (let i = 0; i < state.timeData.length; i++) {
    const centered = (state.timeData[i] - 128) / 128;
    sumSq += centered * centered;
  }
  const rms = Math.sqrt(sumSq / state.timeData.length);

  // Vocal frequency band energy (~100 Hz - 3 kHz) for rich syllable presence
  state.analyser.getByteFrequencyData(state.freqData);
  let freqSum = 0;
  const startBin = 1;
  const endBin = Math.min(state.freqData.length, 24);
  for (let i = startBin; i < endBin; i++) {
    freqSum += state.freqData[i];
  }
  const freqAvg = freqSum / Math.max(1, (endBin - startBin) * 255);

  const rawLevel = Math.min(1, Math.max(0, rms * 3.1 + freqAvg * 0.72));
  // Fast attack, slightly slower release so pulsing feels organic and weighty
  const alpha = rawLevel > state.smoothedLevel ? 0.55 : 0.22;
  state.smoothedLevel += (rawLevel - state.smoothedLevel) * alpha;
  return state.smoothedLevel;
}

function buildUltronFilterChain(ctx: AudioContext, source: AudioBufferSourceNode, analyser: AnalyserNode) {
  // 1. Deep chest bass: Low-Shelf BiquadFilter at 130 Hz (+5 dB gain)
  const lowShelf = ctx.createBiquadFilter();
  lowShelf.type = 'lowshelf';
  lowShelf.frequency.value = 130;
  lowShelf.gain.value = 5;

  // 2. Crisp metallic clarity: Peaking BiquadFilter at 1400 Hz (+4 dB gain, Q 2.5)
  const peaking = ctx.createBiquadFilter();
  peaking.type = 'peaking';
  peaking.frequency.value = 1400;
  peaking.gain.value = 4;
  peaking.Q.value = 2.5;

  // 3. Subtle hollow metallic comb-filter delay: 0.011s DelayNode with 0.24 feedback loop
  const dryGain = ctx.createGain();
  dryGain.gain.value = 0.86;

  const delay = ctx.createDelay(0.1);
  delay.delayTime.value = 0.011;

  const feedbackGain = ctx.createGain();
  feedbackGain.gain.value = 0.24;

  const wetGain = ctx.createGain();
  wetGain.gain.value = 0.34;

  const masterGain = ctx.createGain();
  masterGain.gain.value = 0.94;

  source.connect(lowShelf);
  lowShelf.connect(peaking);

  // Dry path
  peaking.connect(dryGain);
  dryGain.connect(masterGain);

  // Comb-filter metallic delay + feedback loop
  peaking.connect(delay);
  delay.connect(feedbackGain);
  feedbackGain.connect(delay);
  delay.connect(wetGain);
  wetGain.connect(masterGain);

  // Output through AnalyserNode to drive the crimson red 3D plasma orb
  masterGain.connect(analyser);
  try {
    analyser.disconnect();
  } catch {
    // Ignore if not yet connected
  }
  analyser.connect(ctx.destination);

  return () => {
    try {
      source.disconnect();
      lowShelf.disconnect();
      peaking.disconnect();
      dryGain.disconnect();
      delay.disconnect();
      feedbackGain.disconnect();
      wetGain.disconnect();
      masterGain.disconnect();
    } catch {
      // Ignore disconnect errors on cleanup
    }
  };
}

/**
 * Fetches MP3 audio from /api/tts (Microsoft Edge Neural TTS en-US-ChristopherNeural)
 * and plays it through the Web Audio API Ultron resonance filter & AnalyserNode.
 * Resolves `true` if neural playback started successfully, or `false` to trigger fallback.
 */
export async function playUltronNeuralSpeech(
  text: string,
  options?: {
    isRoast?: boolean;
    onStart?: () => void;
    onEnd?: () => void;
  }
): Promise<boolean> {
  const cleaned = text.trim();
  if (!cleaned || typeof window === 'undefined' || typeof fetch === 'undefined') {
    return false;
  }

  stopUltronSpeech();
  const seq = state.playbackSeq;

  const abortController = new AbortController();
  state.activeAbort = abortController;
  const fetchTimer = window.setTimeout(() => abortController.abort(), 9500);

  const cacheKey = `${options?.isRoast ? 'roast' : 'med'}::${cleaned}`;

  try {
    let mp3Bytes: ArrayBuffer;
    const cached = state.cache.get(cacheKey);
    if (cached) {
      mp3Bytes = cached.slice(0);
    } else {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: cleaned.slice(0, 2000),
          isRoast: Boolean(options?.isRoast),
        }),
        signal: abortController.signal,
      });
      if (!response.ok) {
        return false;
      }
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('audio')) {
        return false;
      }
      const rawBuffer = await response.arrayBuffer();
      if (rawBuffer.byteLength < 256) {
        return false;
      }
      if (state.cache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = state.cache.keys().next().value;
        if (oldestKey) state.cache.delete(oldestKey);
      }
      state.cache.set(cacheKey, rawBuffer.slice(0));
      mp3Bytes = rawBuffer;
    }

    if (seq !== state.playbackSeq) {
      return true; // Superseded by a newer speech request or manual stop
    }

    const ctx = getAudioContext();
    if (!ctx || !state.analyser) {
      return false;
    }

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }

    if (ctx.state !== 'running') {
      // Autoplay blocked before first user gesture; let caller handle fallback gracefully
      return false;
    }

    const audioBuffer = await ctx.decodeAudioData(mp3Bytes);
    if (seq !== state.playbackSeq) {
      return true;
    }

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    const cleanupGraph = buildUltronFilterChain(ctx, source, state.analyser);

    state.activeSource = source;
    state.isPlaying = true;

    source.onended = () => {
      cleanupGraph();
      if (state.activeSource === source) {
        state.activeSource = null;
      }
      if (seq === state.playbackSeq) {
        state.isPlaying = false;
        state.smoothedLevel = 0;
        options?.onEnd?.();
      }
    };

    options?.onStart?.();
    source.start(0);
    return true;
  } catch {
    return false;
  } finally {
    window.clearTimeout(fetchTimer);
    if (state.activeAbort === abortController) {
      state.activeAbort = null;
    }
  }
}
