import { useEffect, useRef } from 'react';

interface AssemblyAudioHandle {
  stop: () => void;
}

const HUMAN_STAGE1_SEC = 4.0;
const HUMAN_TOTAL_SEC = 6.0;

/**
 * Procedural Web Audio API 6.0-second two-stage particle assembly soundscape:
 *  - 0.0s -> 4.0s: Rising harmonic crystallization synth sweep & subtle digital pings
 *                  synced as base particles stream forward and upward into the Human bust.
 *  - 4.0s -> 6.0s: Wide atmospheric mountain emergence swell + resonant chord lock-in.
 */
export function startHumanAssemblyAudio(muted: boolean): AssemblyAudioHandle {
  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;

  if (!AudioCtx || muted) {
    return { stop: () => undefined };
  }

  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let stopped = false;
  let scheduled = false;
  let gestureCleanup: (() => void) | null = null;

  const stopAll = () => {
    if (stopped) return;
    stopped = true;
    gestureCleanup?.();
    gestureCleanup = null;

    if (ctx && masterGain) {
      try {
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setTargetAtTime(0.0001, now, 0.04);
      } catch {
        // Ignore teardown errors
      }
      const ctxToClose = ctx;
      ctx = null;
      masterGain = null;
      window.setTimeout(() => {
        ctxToClose.close().catch(() => undefined);
      }, 180);
    }
  };

  const scheduleSequence = (audioCtx: AudioContext, master: GainNode) => {
    if (scheduled || stopped) return;
    scheduled = true;

    const t0 = audioCtx.currentTime + 0.02;
    const tBustDone = t0 + HUMAN_STAGE1_SEC;
    const tEnd = t0 + HUMAN_TOTAL_SEC;

    // -------------------------------------------------------------------------
    // STAGE 1 (0.0s -> 4.0s): Rising Particle Assembly Synth (Human Bust)
    // -------------------------------------------------------------------------
    const sweepFilter = audioCtx.createBiquadFilter();
    sweepFilter.type = 'lowpass';
    sweepFilter.Q.setValueAtTime(3.0, t0);
    sweepFilter.frequency.setValueAtTime(220, t0);
    sweepFilter.frequency.exponentialRampToValueAtTime(1650, tBustDone);
    sweepFilter.frequency.exponentialRampToValueAtTime(920, tEnd);

    const sweepGain = audioCtx.createGain();
    sweepGain.gain.setValueAtTime(0.0001, t0);
    sweepGain.gain.exponentialRampToValueAtTime(0.095, t0 + 0.55);
    sweepGain.gain.linearRampToValueAtTime(0.14, tBustDone - 0.15);
    sweepGain.gain.exponentialRampToValueAtTime(0.055, tEnd - 0.25);
    sweepGain.gain.exponentialRampToValueAtTime(0.0001, tEnd + 0.6);

    const oscLow = audioCtx.createOscillator();
    oscLow.type = 'sawtooth';
    oscLow.frequency.setValueAtTime(82.41, t0); // E2
    oscLow.frequency.exponentialRampToValueAtTime(196.0, tBustDone); // G3

    const oscMid = audioCtx.createOscillator();
    oscMid.type = 'triangle';
    oscMid.frequency.setValueAtTime(164.81, t0); // E3
    oscMid.frequency.exponentialRampToValueAtTime(329.63, tBustDone); // E4

    const lowTrim = audioCtx.createGain();
    lowTrim.gain.value = 0.34;
    const midTrim = audioCtx.createGain();
    midTrim.gain.value = 0.62;

    oscLow.connect(lowTrim).connect(sweepFilter);
    oscMid.connect(midTrim).connect(sweepFilter);
    sweepFilter.connect(sweepGain).connect(master);

    oscLow.start(t0);
    oscMid.start(t0);
    oscLow.stop(tEnd + 0.7);
    oscMid.stop(tEnd + 0.7);

    // Subtle rising holographic crystallization chimes along 0.0s -> 4.0s
    const chimes = [
      { offset: 0.35, freq: 523.25, dur: 0.28, vol: 0.022 },
      { offset: 0.95, freq: 659.25, dur: 0.24, vol: 0.024 },
      { offset: 1.65, freq: 783.99, dur: 0.24, vol: 0.025 },
      { offset: 2.35, freq: 987.77, dur: 0.26, vol: 0.028 },
      { offset: 3.10, freq: 1174.66, dur: 0.28, vol: 0.03 },
      { offset: 3.72, freq: 1318.51, dur: 0.34, vol: 0.034 },
    ];
    for (const c of chimes) {
      const ct = t0 + c.offset;
      const o = audioCtx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(c.freq, ct);
      o.frequency.exponentialRampToValueAtTime(c.freq * 1.03, ct + c.dur);
      const g = audioCtx.createGain();
      g.gain.setValueAtTime(0.0001, ct);
      g.gain.exponentialRampToValueAtTime(c.vol, ct + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, ct + c.dur);
      o.connect(g).connect(master);
      o.start(ct);
      o.stop(ct + c.dur + 0.04);
    }

    // -------------------------------------------------------------------------
    // STAGE 2 (4.0s -> 6.0s): Mountain Backdrop Particle Emergence Swell
    // -------------------------------------------------------------------------
    const noiseLen = Math.floor(audioCtx.sampleRate * 2.4);
    const noiseBuf = audioCtx.createBuffer(1, noiseLen, audioCtx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.48;
    }
    const noiseSrc = audioCtx.createBufferSource();
    noiseSrc.buffer = noiseBuf;

    const mountainFilter = audioCtx.createBiquadFilter();
    mountainFilter.type = 'bandpass';
    mountainFilter.Q.setValueAtTime(1.8, tBustDone);
    mountainFilter.frequency.setValueAtTime(240, tBustDone);
    mountainFilter.frequency.exponentialRampToValueAtTime(1280, tBustDone + 1.05);
    mountainFilter.frequency.exponentialRampToValueAtTime(340, tEnd + 0.35);

    const mountainGain = audioCtx.createGain();
    mountainGain.gain.setValueAtTime(0.0001, tBustDone);
    mountainGain.gain.exponentialRampToValueAtTime(0.085, tBustDone + 0.38);
    mountainGain.gain.exponentialRampToValueAtTime(0.0001, tEnd + 0.45);

    noiseSrc.connect(mountainFilter).connect(mountainGain).connect(master);
    noiseSrc.start(tBustDone);
    noiseSrc.stop(tEnd + 0.5);

    // Wide resonant harmonic lock-in chord emerging across 4.0s -> 6.0s
    const chordFilter = audioCtx.createBiquadFilter();
    chordFilter.type = 'lowpass';
    chordFilter.frequency.setValueAtTime(420, tBustDone);
    chordFilter.frequency.exponentialRampToValueAtTime(2600, tEnd - 0.15);
    chordFilter.frequency.exponentialRampToValueAtTime(860, tEnd + 0.9);

    const chordGain = audioCtx.createGain();
    chordGain.gain.setValueAtTime(0.0001, tBustDone);
    chordGain.gain.exponentialRampToValueAtTime(0.072, tBustDone + 0.85);
    chordGain.gain.exponentialRampToValueAtTime(0.0001, tEnd + 0.95);
    chordFilter.connect(chordGain).connect(master);

    const chordFreqs = [146.83, 220.0, 293.66, 369.99, 440.0];
    for (let i = 0; i < chordFreqs.length; i++) {
      const cOsc = audioCtx.createOscillator();
      cOsc.type = i % 2 === 0 ? 'triangle' : 'sine';
      cOsc.frequency.setValueAtTime(chordFreqs[i], tBustDone);
      cOsc.connect(chordFilter);
      cOsc.start(tBustDone);
      cOsc.stop(tEnd + 1.0);
    }

    // Subtle deep completion pulse at 6.0s
    const lockOsc = audioCtx.createOscillator();
    lockOsc.type = 'sine';
    lockOsc.frequency.setValueAtTime(110, tEnd - 0.15);
    lockOsc.frequency.exponentialRampToValueAtTime(55, tEnd + 0.8);
    const lockGain = audioCtx.createGain();
    lockGain.gain.setValueAtTime(0.0001, tEnd - 0.15);
    lockGain.gain.exponentialRampToValueAtTime(0.18, tEnd);
    lockGain.gain.exponentialRampToValueAtTime(0.0001, tEnd + 0.85);
    lockOsc.connect(lockGain).connect(master);
    lockOsc.start(tEnd - 0.15);
    lockOsc.stop(tEnd + 0.95);

    window.setTimeout(() => {
      if (!stopped) stopAll();
    }, (HUMAN_TOTAL_SEC + 1.2) * 1000);
  };

  try {
    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.85, ctx.currentTime);
    masterGain.connect(ctx.destination);

    const tryPlay = () => {
      if (stopped || !ctx || !masterGain) return;
      if (ctx.state === 'running') {
        gestureCleanup?.();
        gestureCleanup = null;
        scheduleSequence(ctx, masterGain);
        return;
      }
      void ctx
        .resume()
        .then(() => {
          if (!stopped && ctx && masterGain && ctx.state === 'running') {
            gestureCleanup?.();
            gestureCleanup = null;
            scheduleSequence(ctx, masterGain);
          }
        })
        .catch(() => undefined);
    };

    if (ctx.state === 'running') {
      scheduleSequence(ctx, masterGain);
    } else {
      tryPlay();
      const onGesture = () => tryPlay();
      window.addEventListener('pointerdown', onGesture, { passive: true });
      window.addEventListener('touchstart', onGesture, { passive: true });
      window.addEventListener('keydown', onGesture, { passive: true });
      gestureCleanup = () => {
        window.removeEventListener('pointerdown', onGesture);
        window.removeEventListener('touchstart', onGesture);
        window.removeEventListener('keydown', onGesture);
      };
    }
  } catch {
    stopAll();
  }

  return { stop: stopAll };
}

/**
 * Plays the 6.0-second Human hologram assembly sound whenever `active` becomes true
 * (and `assemblyKey` increments), respecting the mute toggle cleanly.
 */
export function useHumanAssemblyAudio(active: boolean, muted: boolean, assemblyKey: number) {
  const handleRef = useRef<AssemblyAudioHandle | null>(null);

  useEffect(() => {
    if (!active || muted) {
      handleRef.current?.stop();
      handleRef.current = null;
      return;
    }

    handleRef.current?.stop();
    handleRef.current = startHumanAssemblyAudio(false);

    return () => {
      handleRef.current?.stop();
      handleRef.current = null;
    };
  }, [active, muted, assemblyKey]);
}
