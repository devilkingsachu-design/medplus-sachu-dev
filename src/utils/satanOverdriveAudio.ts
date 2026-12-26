/**
 * Procedural Web Audio API sound engine for the "Call Satan" Overdrive sequence:
 * - 0.0s -> 2.0s: deep sub-bass power-down blackout drop into silence
 * - 2.0s -> 7.0s: 5-second procedural thunderstorm (rolling low-pass noise + thunder claps + rainbed)
 * Zero external audio files required.
 */

let activeCtx: AudioContext | null = null;
let stopScheduledTimer: number | null = null;

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buf = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buf.getChannelData(0);
  // Soft brown-ish pink noise for rich organic thunder & rain
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.04 * white) / 1.04;
    data[i] = last * 3.1 + white * 0.14;
  }
  return buf;
}

export function stopSatanOverdriveAudio(): void {
  if (stopScheduledTimer !== null) {
    window.clearTimeout(stopScheduledTimer);
    stopScheduledTimer = null;
  }
  if (activeCtx) {
    const ctx = activeCtx;
    activeCtx = null;
    try {
      void ctx.close();
    } catch {
      // Ignore already closed context
    }
  }
}

export function playSatanBootSequenceAudio(muted: boolean): void {
  stopSatanOverdriveAudio();
  if (muted) return;

  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    activeCtx = ctx;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.42, now);
    master.connect(ctx.destination);

    // 1) 0.0s -> 2.0s: Blackout sub-bass power-down drop
    const dropOsc = ctx.createOscillator();
    const dropGain = ctx.createGain();
    dropOsc.type = 'sawtooth';
    dropOsc.frequency.setValueAtTime(112, now);
    dropOsc.frequency.exponentialRampToValueAtTime(24, now + 1.55);

    const dropFilter = ctx.createBiquadFilter();
    dropFilter.type = 'lowpass';
    dropFilter.frequency.setValueAtTime(320, now);
    dropFilter.frequency.exponentialRampToValueAtTime(55, now + 1.6);

    dropGain.gain.setValueAtTime(0.001, now);
    dropGain.gain.linearRampToValueAtTime(0.55, now + 0.08);
    dropGain.gain.exponentialRampToValueAtTime(0.001, now + 1.85);

    dropOsc.connect(dropFilter);
    dropFilter.connect(dropGain);
    dropGain.connect(master);
    dropOsc.start(now);
    dropOsc.stop(now + 1.9);

    // 2) 2.0s -> 7.0s: 5-second procedural thunderstorm (rainbed + 3 rolling thunder claps)
    const rainNoise = createNoiseBuffer(ctx, 5.2);
    const rainSource = ctx.createBufferSource();
    rainSource.buffer = rainNoise;

    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.setValueAtTime(880, now + 2.0);
    rainFilter.Q.setValueAtTime(0.45, now + 2.0);

    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0.0001, now + 2.0);
    rainGain.gain.linearRampToValueAtTime(0.16, now + 2.55);
    rainGain.gain.setValueAtTime(0.14, now + 6.1);
    rainGain.gain.exponentialRampToValueAtTime(0.0001, now + 7.05);

    rainSource.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(master);
    rainSource.start(now + 2.0);
    rainSource.stop(now + 7.15);

    // Helper for crisp lightning crack + deep rolling thunder rumble
    const scheduleThunderClap = (offsetSec: number, intensity: number) => {
      const t = now + offsetSec;
      const crackNoise = createNoiseBuffer(ctx, 2.6);
      const src = ctx.createBufferSource();
      src.buffer = crackNoise;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, t);
      filter.frequency.exponentialRampToValueAtTime(95, t + 1.85);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(intensity, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(intensity * 0.42, t + 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(t);
      src.stop(t + 2.5);

      // Deep sub-harmonic boom
      const boom = ctx.createOscillator();
      const boomGain = ctx.createGain();
      boom.type = 'triangle';
      boom.frequency.setValueAtTime(64, t);
      boom.frequency.exponentialRampToValueAtTime(28, t + 1.4);
      boomGain.gain.setValueAtTime(0.0001, t);
      boomGain.gain.linearRampToValueAtTime(intensity * 0.55, t + 0.06);
      boomGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      boom.connect(boomGain);
      boomGain.connect(master);
      boom.start(t);
      boom.stop(t + 1.65);
    };

    // Match lightning flash keyframes at 11% (~2.55s), 39% (~3.95s), and 70% (~5.50s)
    scheduleThunderClap(2.55, 0.85);
    scheduleThunderClap(3.95, 0.95);
    scheduleThunderClap(5.50, 0.65);

    stopScheduledTimer = window.setTimeout(() => {
      stopSatanOverdriveAudio();
    }, 7600);
  } catch {
    // Web Audio unavailable — fail silently
  }
}
