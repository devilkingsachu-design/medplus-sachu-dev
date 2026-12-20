import { useEffect, useRef } from 'react';

interface BootAudioHandle {
  stop: () => void;
  setMuted: (muted: boolean) => void;
}

const BOOT_DURATION_SEC = 4.0;

/**
 * Procedural Web Audio API sci-fi boot sound engine (zero external audio files):
 *  - 0.0s–4.0s: Rising turbine hum (sawtooth + sine sweeping 65Hz -> 240Hz through a resonant LPF)
 *               paired with subtle high-tech digital telemetry chirps as the eyes open.
 *  - At 4.0s:   Core ignition whoosh — deep sub-bass drop (140Hz -> 38Hz) + shimmering harmonic chord swell.
 *
 * Gracefully handles browser autoplay policies by resuming/triggering on first user gesture if suspended,
 * and respects the top-right Voice/Sound mute toggle immediately.
 */
function startMedPlusBootAudio(initialMuted: boolean): BootAudioHandle {
  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;

  if (!AudioCtx || initialMuted) {
    return { stop: () => undefined, setMuted: () => undefined };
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
        masterGain.gain.setTargetAtTime(0.0001, now, 0.03);
      } catch {
        // Ignore gain automation errors on teardown
      }
      const ctxToClose = ctx;
      ctx = null;
      masterGain = null;
      window.setTimeout(() => {
        ctxToClose.close().catch(() => undefined);
      }, 160);
    }
  };

  const scheduleSequence = (audioCtx: AudioContext, master: GainNode) => {
    if (scheduled || stopped) return;
    scheduled = true;

    const t0 = audioCtx.currentTime + 0.02;
    const tIgnite = t0 + BOOT_DURATION_SEC;

    // -------------------------------------------------------------------------
    // 1. 0.0s -> 4.0s RISING TURBINE HUM & OPTICAL SERVO SWEEP (65Hz -> 240Hz)
    // -------------------------------------------------------------------------
    const turbineFilter = audioCtx.createBiquadFilter();
    turbineFilter.type = 'lowpass';
    turbineFilter.Q.setValueAtTime(3.2, t0);
    turbineFilter.frequency.setValueAtTime(180, t0);
    turbineFilter.frequency.exponentialRampToValueAtTime(980, tIgnite);

    const turbineGain = audioCtx.createGain();
    turbineGain.gain.setValueAtTime(0.0001, t0);
    turbineGain.gain.exponentialRampToValueAtTime(0.11, t0 + 0.45);
    turbineGain.gain.linearRampToValueAtTime(0.17, tIgnite - 0.12);
    turbineGain.gain.exponentialRampToValueAtTime(0.0001, tIgnite + 0.18);

    const oscSaw = audioCtx.createOscillator();
    oscSaw.type = 'sawtooth';
    oscSaw.frequency.setValueAtTime(65, t0);
    oscSaw.frequency.exponentialRampToValueAtTime(240, tIgnite);

    const oscSine = audioCtx.createOscillator();
    oscSine.type = 'sine';
    oscSine.frequency.setValueAtTime(65, t0);
    oscSine.frequency.exponentialRampToValueAtTime(240, tIgnite);

    const sawTrim = audioCtx.createGain();
    sawTrim.gain.value = 0.42;
    const sineTrim = audioCtx.createGain();
    sineTrim.gain.value = 0.78;

    oscSaw.connect(sawTrim).connect(turbineFilter);
    oscSine.connect(sineTrim).connect(turbineFilter);
    turbineFilter.connect(turbineGain).connect(master);

    oscSaw.start(t0);
    oscSine.start(t0);
    oscSaw.stop(tIgnite + 0.25);
    oscSine.stop(tIgnite + 0.25);

    // Subtle high-tech digital telemetry chirps synced along the 4.0s eye-opening sweep
    const chirpTimes = [
      { offset: 0.55, fStart: 1320, fEnd: 1760, dur: 0.09, vol: 0.028 },
      { offset: 1.25, fStart: 1580, fEnd: 2040, dur: 0.075, vol: 0.024 },
      { offset: 2.05, fStart: 1180, fEnd: 1620, dur: 0.085, vol: 0.026 },
      { offset: 2.85, fStart: 1740, fEnd: 2320, dur: 0.08, vol: 0.03 },
      { offset: 3.45, fStart: 1960, fEnd: 2640, dur: 0.09, vol: 0.032 },
      { offset: 3.75, fStart: 2200, fEnd: 2960, dur: 0.08, vol: 0.028 },
    ];

    for (const c of chirpTimes) {
      const ct = t0 + c.offset;
      const chirpOsc = audioCtx.createOscillator();
      chirpOsc.type = 'sine';
      chirpOsc.frequency.setValueAtTime(c.fStart, ct);
      chirpOsc.frequency.exponentialRampToValueAtTime(c.fEnd, ct + c.dur);

      const chirpGain = audioCtx.createGain();
      chirpGain.gain.setValueAtTime(0.0001, ct);
      chirpGain.gain.exponentialRampToValueAtTime(c.vol, ct + 0.014);
      chirpGain.gain.exponentialRampToValueAtTime(0.0001, ct + c.dur);

      chirpOsc.connect(chirpGain).connect(master);
      chirpOsc.start(ct);
      chirpOsc.stop(ct + c.dur + 0.02);
    }

    // -------------------------------------------------------------------------
    // 2. AT 4.0s EXACT: CORE IGNITION WHOOSH (140Hz -> 38Hz Drop + Chord Swell)
    // -------------------------------------------------------------------------
    const subOsc = audioCtx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(140, tIgnite);
    subOsc.frequency.exponentialRampToValueAtTime(38, tIgnite + 1.05);

    const subGain = audioCtx.createGain();
    subGain.gain.setValueAtTime(0.0001, tIgnite);
    subGain.gain.exponentialRampToValueAtTime(0.32, tIgnite + 0.045);
    subGain.gain.exponentialRampToValueAtTime(0.0001, tIgnite + 1.35);

    subOsc.connect(subGain).connect(master);
    subOsc.start(tIgnite);
    subOsc.stop(tIgnite + 1.45);

    // Filtered noise whoosh sweep for core ignition expansion
    const noiseLen = Math.floor(audioCtx.sampleRate * 1.4);
    const noiseBuf = audioCtx.createBuffer(1, noiseLen, audioCtx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.5;
    }
    const noiseSrc = audioCtx.createBufferSource();
    noiseSrc.buffer = noiseBuf;

    const whooshFilter = audioCtx.createBiquadFilter();
    whooshFilter.type = 'bandpass';
    whooshFilter.Q.setValueAtTime(2.2, tIgnite);
    whooshFilter.frequency.setValueAtTime(320, tIgnite);
    whooshFilter.frequency.exponentialRampToValueAtTime(1850, tIgnite + 0.45);
    whooshFilter.frequency.exponentialRampToValueAtTime(260, tIgnite + 1.35);

    const whooshGain = audioCtx.createGain();
    whooshGain.gain.setValueAtTime(0.0001, tIgnite);
    whooshGain.gain.exponentialRampToValueAtTime(0.09, tIgnite + 0.08);
    whooshGain.gain.exponentialRampToValueAtTime(0.0001, tIgnite + 1.35);

    noiseSrc.connect(whooshFilter).connect(whooshGain).connect(master);
    noiseSrc.start(tIgnite);
    noiseSrc.stop(tIgnite + 1.4);

    // Shimmering harmonic chord swell as the plasma core fades from 0% -> 100%
    const chordFilter = audioCtx.createBiquadFilter();
    chordFilter.type = 'lowpass';
    chordFilter.frequency.setValueAtTime(520, tIgnite);
    chordFilter.frequency.exponentialRampToValueAtTime(3200, tIgnite + 0.75);
    chordFilter.frequency.exponentialRampToValueAtTime(900, tIgnite + 1.9);

    const chordGain = audioCtx.createGain();
    chordGain.gain.setValueAtTime(0.0001, tIgnite);
    chordGain.gain.exponentialRampToValueAtTime(0.075, tIgnite + 0.28);
    chordGain.gain.exponentialRampToValueAtTime(0.0001, tIgnite + 2.0);
    chordFilter.connect(chordGain).connect(master);

    const chordFreqs = [220, 329.63, 440, 554.37, 659.25];
    for (let i = 0; i < chordFreqs.length; i++) {
      const cOsc = audioCtx.createOscillator();
      cOsc.type = i % 2 === 0 ? 'triangle' : 'sine';
      cOsc.frequency.setValueAtTime(chordFreqs[i], tIgnite);
      cOsc.connect(chordFilter);
      cOsc.start(tIgnite);
      cOsc.stop(tIgnite + 2.05);
    }

    // Automatically clean up audio context shortly after the ignition chord fades out
    window.setTimeout(() => {
      if (!stopped) stopAll();
    }, (BOOT_DURATION_SEC + 2.3) * 1000);
  };

  try {
    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.85, ctx.currentTime);
    masterGain.connect(ctx.destination);

    const attemptResumeAndPlay = () => {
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
      attemptResumeAndPlay();
      const onGesture = () => attemptResumeAndPlay();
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

  return {
    stop: stopAll,
    setMuted: (muted: boolean) => {
      if (muted) stopAll();
    },
  };
}

/**
 * React hook that triggers the procedural 4.0s sci-fi boot sound once on mount
 * (unless skipped or muted) and stops immediately whenever muted or unmounted.
 */
export function useMedPlusBootAudio(muted: boolean, skip = false) {
  const handleRef = useRef<BootAudioHandle | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (skip || startedRef.current) return;
    if (muted) return;
    startedRef.current = true;
    handleRef.current = startMedPlusBootAudio(false);

    return () => {
      handleRef.current?.stop();
      handleRef.current = null;
    };
    // Intentionally run once for boot sequence launch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (muted || skip) {
      handleRef.current?.stop();
      handleRef.current = null;
    }
  }, [muted, skip]);
}
