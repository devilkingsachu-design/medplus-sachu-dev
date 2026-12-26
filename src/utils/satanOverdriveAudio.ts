/**
 * Procedural Web Audio API sound engine for the 3-stage "Call Satan" Overdrive sequence:
 * - Stage 1 (0.0s -> 2.0s): Deep 45Hz sub-bass rumble in pure pitch-black darkness
 * - Stage 2 (2.0s -> 4.5s): Sharp lightning cracks + rolling thunderclap audio as ONLY the eyes appear
 * - Stage 3 (4.5s -> 7.0s): Deep swirling wind / crimson smoke rumble as the full silhouette emerges
 * Zero external audio files required.
 */

let activeCtx: AudioContext | null = null;
let stopScheduledTimer: number | null = null;

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buf = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.04 * white) / 1.04;
    data[i] = last * 3.2 + white * 0.14;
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
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    activeCtx = ctx;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.46, now);
    master.connect(ctx.destination);

    // STAGE 1 (0.0s -> 2.0s+): Low 45Hz sub-bass rumble
    const subOsc = ctx.createOscillator();
    const subHarm = ctx.createOscillator();
    const subFilter = ctx.createBiquadFilter();
    const subGain = ctx.createGain();

    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(45, now);
    subOsc.frequency.linearRampToValueAtTime(42, now + 2.0);
    subOsc.frequency.linearRampToValueAtTime(48, now + 7.0);
    subOsc.frequency.exponentialRampToValueAtTime(34, now + 9.6);

    subHarm.type = 'sawtooth';
    subHarm.frequency.setValueAtTime(45, now);

    subFilter.type = 'lowpass';
    subFilter.frequency.setValueAtTime(110, now);
    subFilter.frequency.linearRampToValueAtTime(165, now + 2.5);
    subFilter.frequency.exponentialRampToValueAtTime(68, now + 9.6);

    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.58, now + 0.35);
    subGain.gain.setValueAtTime(0.48, now + 7.2);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 9.7);

    subOsc.connect(subGain);
    subHarm.connect(subFilter);
    subFilter.connect(subGain);
    subGain.connect(master);
    subOsc.start(now);
    subHarm.start(now);
    subOsc.stop(now + 9.8);
    subHarm.stop(now + 9.8);

    // STAGE 2 & 3 (2.0s -> 9.6s): Thunderstorm rain + rolling smoke wind bed
    const stormNoise = createNoiseBuffer(ctx, 7.8);
    const rainSource = ctx.createBufferSource();
    rainSource.buffer = stormNoise;

    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.setValueAtTime(760, now + 2.0);
    rainFilter.frequency.exponentialRampToValueAtTime(260, now + 9.3);
    rainFilter.Q.setValueAtTime(0.5, now + 2.0);

    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0.0001, now + 2.0);
    rainGain.gain.linearRampToValueAtTime(0.18, now + 2.5);
    rainGain.gain.setValueAtTime(0.20, now + 7.2);
    rainGain.gain.exponentialRampToValueAtTime(0.0001, now + 9.6);

    rainSource.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(master);
    rainSource.start(now + 2.0);
    rainSource.stop(now + 9.8);

    // Thunderclap generator synced with canvas lightning bolts
    const scheduleThunderClap = (offsetSec: number, intensity: number) => {
      const t = now + offsetSec;
      const crackNoise = createNoiseBuffer(ctx, 2.6);
      const src = ctx.createBufferSource();
      src.buffer = crackNoise;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1850, t);
      filter.frequency.exponentialRampToValueAtTime(88, t + 1.9);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(intensity, t + 0.035);
      gain.gain.exponentialRampToValueAtTime(intensity * 0.44, t + 0.32);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.35);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(t);
      src.stop(t + 2.45);

      const boom = ctx.createOscillator();
      const boomGain = ctx.createGain();
      boom.type = 'triangle';
      boom.frequency.setValueAtTime(62, t);
      boom.frequency.exponentialRampToValueAtTime(26, t + 1.35);
      boomGain.gain.setValueAtTime(0.0001, t);
      boomGain.gain.linearRampToValueAtTime(intensity * 0.52, t + 0.05);
      boomGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.55);
      boom.connect(boomGain);
      boomGain.connect(master);
      boom.start(t);
      boom.stop(t + 1.6);
    };

    // Lightning bolts strike through the 5.0s thunderstorm + trailing roll into smoke reveal
    scheduleThunderClap(2.20, 0.90);
    scheduleThunderClap(3.55, 0.78);
    scheduleThunderClap(4.95, 0.98);
    scheduleThunderClap(6.25, 0.84);
    scheduleThunderClap(7.60, 0.50);

    stopScheduledTimer = window.setTimeout(() => {
      stopSatanOverdriveAudio();
    }, 10100);
  } catch {
    // Web Audio unavailable — fail silently
  }
}
