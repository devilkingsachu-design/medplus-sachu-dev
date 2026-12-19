/**
 * Frontend-only Web Audio API "Ultron Metallic Resonance Synthesizer".
 *
 * Generates a subtle low-frequency vibranium harmonic drone (~110 Hz detuned pair)
 * layered with a modulated bandpass shimmer (~950 Hz) that swells with speech
 * syllable cadence whenever browser speechSynthesis is speaking.
 */

interface ResonanceState {
  ctx: AudioContext | null;
  analyser: AnalyserNode | null;
  freqData: Uint8Array<ArrayBuffer> | null;
  masterGain: GainNode | null;
  envelopeGain: GainNode | null;
  bandpassFilter: BiquadFilterNode | null;
  oscillators: OscillatorNode[];
  nodes: AudioNode[];
  active: boolean;
  cadenceEnergy: number;
  targetEnergy: number;
  smoothedLevel: number;
  lastPulseAt: number;
  fadeTimer: number | null;
}

const synth: ResonanceState = {
  ctx: null,
  analyser: null,
  freqData: null,
  masterGain: null,
  envelopeGain: null,
  bandpassFilter: null,
  oscillators: [],
  nodes: [],
  active: false,
  cadenceEnergy: 0,
  targetEnergy: 0,
  smoothedLevel: 0,
  lastPulseAt: 0,
  fadeTimer: null,
};

function ensureAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (synth.ctx && synth.ctx.state !== 'closed') return synth.ctx;
  const win = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  if (!Ctor) return null;
  try {
    synth.ctx = new Ctor();
    const analyser = synth.ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.72;
    synth.analyser = analyser;
    synth.freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    return synth.ctx;
  } catch {
    return null;
  }
}

function teardownNodes(): void {
  for (const osc of synth.oscillators) {
    try {
      osc.stop();
      osc.disconnect();
    } catch {
      // Ignore already-stopped oscillator
    }
  }
  synth.oscillators = [];
  for (const node of synth.nodes) {
    try {
      node.disconnect();
    } catch {
      // Ignore disconnect errors
    }
  }
  synth.nodes = [];
  synth.masterGain = null;
  synth.envelopeGain = null;
  synth.bandpassFilter = null;
}

/**
 * Starts the subtle metallic Ultron drone + 950 Hz modulated bandpass shimmer
 * automatically when speechSynthesis begins speaking.
 */
export function startUltronResonance(): void {
  if (synth.fadeTimer !== null) {
    window.clearTimeout(synth.fadeTimer);
    synth.fadeTimer = null;
  }

  synth.active = true;
  synth.cadenceEnergy = 0.65;
  synth.targetEnergy = 0.55;
  synth.lastPulseAt = performance.now();

  const ctx = ensureAudioContext();
  if (!ctx || !synth.analyser) return;

  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {
      // Autoplay policy before user gesture: keep cadence envelope active visually
    });
  }

  // Already running — smoothly raise back up
  if (synth.masterGain && synth.oscillators.length > 0) {
    const now = ctx.currentTime;
    synth.masterGain.gain.cancelScheduledValues(now);
    synth.masterGain.gain.setTargetAtTime(0.032, now, 0.08);
    return;
  }

  teardownNodes();

  try {
    const now = ctx.currentTime;

    // 1. Deep metallic chest drone: detuned 110 Hz pair creates cold vibranium beating
    const droneA = ctx.createOscillator();
    droneA.type = 'sawtooth';
    droneA.frequency.value = 110;

    const droneB = ctx.createOscillator();
    droneB.type = 'triangle';
    droneB.frequency.value = 110.9;

    const droneSub = ctx.createOscillator();
    droneSub.type = 'sine';
    droneSub.frequency.value = 55;

    const droneLowpass = ctx.createBiquadFilter();
    droneLowpass.type = 'lowpass';
    droneLowpass.frequency.value = 240;
    droneLowpass.Q.value = 3.2;

    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.68;

    // 2. Modulated metallic shimmer around 950 Hz (hollow robotic resonance)
    const shimmerOsc = ctx.createOscillator();
    shimmerOsc.type = 'sawtooth';
    shimmerOsc.frequency.value = 950;

    const shimmerBandpass = ctx.createBiquadFilter();
    shimmerBandpass.type = 'bandpass';
    shimmerBandpass.frequency.value = 950;
    shimmerBandpass.Q.value = 5.0;

    // Slow LFO sweeps the 950 Hz metallic bandpass filter subtly
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 3.6;

    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 160;

    const shimmerGain = ctx.createGain();
    shimmerGain.gain.value = 0.19;

    // 3. Syllable-cadence envelope & ultra-subtle master output so medical speech stays crystal clear
    const envelopeGain = ctx.createGain();
    envelopeGain.gain.setValueAtTime(0.45, now);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.exponentialRampToValueAtTime(0.032, now + 0.18);

    // Wire drone path
    droneA.connect(droneLowpass);
    droneB.connect(droneLowpass);
    droneSub.connect(droneLowpass);
    droneLowpass.connect(droneGain);
    droneGain.connect(envelopeGain);

    // Wire 950 Hz shimmer path
    lfo.connect(lfoDepth);
    lfoDepth.connect(shimmerBandpass.frequency);
    shimmerOsc.connect(shimmerBandpass);
    shimmerBandpass.connect(shimmerGain);
    shimmerGain.connect(envelopeGain);

    // Output through AnalyserNode -> speakers
    envelopeGain.connect(masterGain);
    masterGain.connect(synth.analyser);
    try {
      synth.analyser.disconnect();
    } catch {
      // Ignore if not previously connected
    }
    synth.analyser.connect(ctx.destination);

    droneA.start(now);
    droneB.start(now);
    droneSub.start(now);
    shimmerOsc.start(now);
    lfo.start(now);

    synth.oscillators = [droneA, droneB, droneSub, shimmerOsc, lfo];
    synth.nodes = [
      droneLowpass,
      droneGain,
      shimmerBandpass,
      lfoDepth,
      shimmerGain,
      envelopeGain,
      masterGain,
    ];
    synth.masterGain = masterGain;
    synth.envelopeGain = envelopeGain;
    synth.bandpassFilter = shimmerBandpass;
  } catch {
    teardownNodes();
  }
}

/**
 * Pulses the metallic resonance shimmer & orb energy on every spoken word boundary.
 */
export function pulseUltronSyllable(intensity = 1.0): void {
  if (!synth.active) return;
  const clamped = Math.min(1, Math.max(0.35, intensity));
  synth.targetEnergy = clamped;
  synth.cadenceEnergy = Math.max(synth.cadenceEnergy, clamped);
  synth.lastPulseAt = performance.now();

  if (synth.ctx && synth.envelopeGain && synth.bandpassFilter && synth.ctx.state === 'running') {
    const now = synth.ctx.currentTime;
    try {
      synth.envelopeGain.gain.cancelScheduledValues(now);
      synth.envelopeGain.gain.setValueAtTime(0.38, now);
      synth.envelopeGain.gain.linearRampToValueAtTime(0.55 + clamped * 0.45, now + 0.035);
      synth.envelopeGain.gain.exponentialRampToValueAtTime(0.28, now + 0.28);

      synth.bandpassFilter.frequency.cancelScheduledValues(now);
      synth.bandpassFilter.frequency.setTargetAtTime(920 + clamped * 160, now, 0.04);
      synth.bandpassFilter.frequency.setTargetAtTime(950, now + 0.16, 0.12);
    } catch {
      // Ignore scheduling errors
    }
  }
}

/**
 * Smoothly fades out and stops the metallic Ultron resonance synthesizer.
 */
export function stopUltronSpeech(): void {
  synth.active = false;
  synth.targetEnergy = 0;

  if (synth.fadeTimer !== null) {
    window.clearTimeout(synth.fadeTimer);
    synth.fadeTimer = null;
  }

  if (synth.ctx && synth.masterGain && synth.oscillators.length > 0) {
    const now = synth.ctx.currentTime;
    try {
      synth.masterGain.gain.cancelScheduledValues(now);
      synth.masterGain.gain.setTargetAtTime(0.0001, now, 0.06);
    } catch {
      // Ignore fade errors
    }
    synth.fadeTimer = window.setTimeout(() => {
      synth.fadeTimer = null;
      if (!synth.active) {
        teardownNodes();
      }
    }, 240);
  } else {
    teardownNodes();
  }
}

export function isUltronAudioPlaying(): boolean {
  return synth.active;
}

/**
 * Returns real-time normalized speech resonance level [0..1] combining syllable boundary pulses,
 * a subtle fallback cadence wave (for voices without onboundary events), and AnalyserNode energy.
 */
export function getUltronAudioLevel(): number {
  if (!synth.active) {
    synth.smoothedLevel *= 0.84;
    if (synth.smoothedLevel < 0.005) synth.smoothedLevel = 0;
    return synth.smoothedLevel;
  }

  const nowMs = performance.now();
  const msSincePulse = nowMs - synth.lastPulseAt;

  // Gentle organic decay after each word boundary
  synth.cadenceEnergy = synth.cadenceEnergy * 0.90 + synth.targetEnergy * 0.10;
  if (msSincePulse > 160) {
    synth.targetEnergy *= 0.92;
  }

  // Fallback rhythmic syllable modulation if the browser voice doesn't emit frequent word boundaries
  const sec = nowMs / 1000;
  const fallbackWave =
    msSincePulse > 420
      ? 0.28 + 0.28 * Math.abs(Math.sin(sec * 5.8)) + 0.18 * Math.abs(Math.sin(sec * 11.1))
      : 0;

  let analyserBoost = 0;
  if (synth.analyser && synth.freqData && synth.ctx?.state === 'running') {
    synth.analyser.getByteFrequencyData(synth.freqData);
    let sum = 0;
    const endBin = Math.min(synth.freqData.length, 20);
    for (let i = 1; i < endBin; i++) {
      sum += synth.freqData[i];
    }
    analyserBoost = (sum / Math.max(1, (endBin - 1) * 255)) * 0.45;
  }

  const combined = Math.min(1, Math.max(0, Math.max(synth.cadenceEnergy, fallbackWave) + analyserBoost));
  const alpha = combined > synth.smoothedLevel ? 0.52 : 0.20;
  synth.smoothedLevel += (combined - synth.smoothedLevel) * alpha;
  return synth.smoothedLevel;
}
