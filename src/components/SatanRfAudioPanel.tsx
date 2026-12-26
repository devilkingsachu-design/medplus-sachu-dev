import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Radio, Square, Volume2 } from 'lucide-react';

interface SatanRfAudioPanelProps {
  onLog: (text: string, tone?: 'accent' | 'warn' | 'info') => void;
}

const MORSE_MAP: Record<string, string> = {
  A: '.-',
  B: '-...',
  C: '-.-.',
  D: '-..',
  E: '.',
  F: '..-.',
  G: '--.',
  H: '....',
  I: '..',
  J: '.---',
  K: '-.-',
  L: '.-..',
  M: '--',
  N: '-.',
  O: '---',
  P: '.--.',
  Q: '--.-',
  R: '.-.',
  S: '...',
  T: '-',
  U: '..-',
  V: '...-',
  W: '.--',
  X: '-..-',
  Y: '-.--',
  Z: '--..',
  '0': '-----',
  '1': '.----',
  '2': '..---',
  '3': '...--',
  '4': '....-',
  '5': '.....',
  '6': '-....',
  '7': '--...',
  '8': '---..',
  '9': '----.',
  '.': '.-.-.-',
  ',': '--..--',
  '?': '..--..',
  '/': '-..-.',
  '-': '-....-',
};

type RfChannel = 'atc' | 'marine' | null;

const TITLE_HEX = '#ff1e1e';
const DATA_HEX = '#00ff41';
const TITLE_SHADOW = '0 1px 8px #000000, 0 0 12px rgba(255, 30, 30, 0.48)';
const DATA_SHADOW = '0 1px 8px #000000, 0 0 10px rgba(0, 255, 65, 0.40)';
const SUBTLE_DIVIDER = 'rgba(255, 30, 30, 0.28)';

function encodeMorse(text: string): Array<{ char: string; code: string }> {
  return text
    .toUpperCase()
    .split('')
    .map((ch) => ({
      char: ch,
      code: ch === ' ' ? '/' : MORSE_MAP[ch] ?? '',
    }))
    .filter((entry) => entry.code.length > 0);
}

export function SatanRfAudioPanel({ onLog }: SatanRfAudioPanelProps) {
  const [phrase, setPhrase] = useState('HELLO SACHU');
  const [isTransmitting, setIsTransmitting] = useState(false);
  const [activeCharIdx, setActiveCharIdx] = useState<number>(-1);
  const [toneActive, setToneActive] = useState(false);
  const [waveBars, setWaveBars] = useState<number[]>(() => Array.from({ length: 28 }, () => 8));
  const [rfChannel, setRfChannel] = useState<RfChannel>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const timersRef = useRef<number[]>([]);
  const waveRafRef = useRef<number | null>(null);
  const rfNodesRef = useRef<{
    source: AudioBufferSourceNode;
    filter: BiquadFilterNode;
    gain: GainNode;
    squelchTimer: number;
  } | null>(null);

  const morseTokens = useMemo(() => encodeMorse(phrase), [phrase]);
  const morseString = useMemo(() => morseTokens.map((t) => t.code).join(' '), [morseTokens]);

  const ensureAudioCtx = (): AudioContext | null => {
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new Ctx();
      }
      if (audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume();
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  };

  const stopMorse = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    setIsTransmitting(false);
    setActiveCharIdx(-1);
    setToneActive(false);
  };

  const stopRfChannel = () => {
    if (rfNodesRef.current) {
      window.clearInterval(rfNodesRef.current.squelchTimer);
      try {
        rfNodesRef.current.source.stop();
        rfNodesRef.current.source.disconnect();
        rfNodesRef.current.filter.disconnect();
        rfNodesRef.current.gain.disconnect();
      } catch {
        // ignore
      }
      rfNodesRef.current = null;
    }
    setRfChannel(null);
  };

  // Live green waveform bar animation synced to Morse tone or RF channel static
  useEffect(() => {
    const animate = () => {
      if (toneActive) {
        const t = performance.now() * 0.032;
        setWaveBars(
          Array.from({ length: 28 }, (_, i) => {
            const env = Math.sin((i / 27) * Math.PI);
            const sig = 0.55 + 0.45 * Math.sin(t + i * 0.72);
            return Math.max(12, Math.round((26 + sig * 70) * (0.45 + 0.55 * env)));
          })
        );
      } else if (rfChannel) {
        setWaveBars(
          Array.from({ length: 28 }, () =>
            Math.round(14 + Math.random() * (rfChannel === 'atc' ? 46 : 36))
          )
        );
      } else {
        setWaveBars(Array.from({ length: 28 }, (_, i) => 7 + ((i * 5) % 9)));
      }
      waveRafRef.current = window.requestAnimationFrame(animate);
    };

    if (toneActive || rfChannel) {
      waveRafRef.current = window.requestAnimationFrame(animate);
    } else {
      setWaveBars(Array.from({ length: 28 }, () => 8));
    }

    return () => {
      if (waveRafRef.current !== null) {
        window.cancelAnimationFrame(waveRafRef.current);
        waveRafRef.current = null;
      }
    };
  }, [rfChannel, toneActive]);

  // Clean up audio resources on unmount
  useEffect(() => {
    return () => {
      stopMorse();
      stopRfChannel();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close();
      }
    };
  }, []);

  const handleTransmitMorse = () => {
    if (isTransmitting) {
      stopMorse();
      onLog('MORSE TRANSMISSION ABORTED.', 'warn');
      return;
    }
    if (morseTokens.length === 0) return;

    const ctx = ensureAudioCtx();
    if (!ctx) {
      onLog('WEB AUDIO API UNAVAILABLE IN THIS BROWSER.', 'warn');
      return;
    }

    stopMorse();
    setIsTransmitting(true);
    onLog(`TX 750Hz CW MORSE: "${phrase.toUpperCase()}"`, 'accent');

    const DOT_MS = 70;
    const DASH_MS = DOT_MS * 3;
    const SYM_GAP_MS = DOT_MS;
    const CHAR_GAP_MS = DOT_MS * 3;
    const WORD_GAP_MS = DOT_MS * 6;

    let elapsedMs = 40;
    const baseAudioTime = ctx.currentTime + 0.04;

    morseTokens.forEach((token, charIndex) => {
      const charStartTimer = window.setTimeout(() => {
        setActiveCharIdx(charIndex);
      }, elapsedMs);
      timersRef.current.push(charStartTimer);

      if (token.code === '/') {
        elapsedMs += WORD_GAP_MS;
        return;
      }

      for (let s = 0; s < token.code.length; s++) {
        const sym = token.code[s];
        const durMs = sym === '-' ? DASH_MS : DOT_MS;
        const startSec = baseAudioTime + elapsedMs / 1000;
        const durSec = durMs / 1000;

        // 750Hz sine oscillator with smooth attack/release to prevent pops
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(750, startSec);

        gain.gain.setValueAtTime(0.0001, startSec);
        gain.gain.exponentialRampToValueAtTime(0.24, startSec + 0.006);
        gain.gain.setValueAtTime(0.24, startSec + Math.max(0.01, durSec - 0.008));
        gain.gain.exponentialRampToValueAtTime(0.0001, startSec + durSec);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startSec);
        osc.stop(startSec + durSec + 0.02);

        timersRef.current.push(window.setTimeout(() => setToneActive(true), elapsedMs));
        timersRef.current.push(window.setTimeout(() => setToneActive(false), elapsedMs + durMs));

        elapsedMs += durMs + SYM_GAP_MS;
      }

      elapsedMs += CHAR_GAP_MS - SYM_GAP_MS;
    });

    timersRef.current.push(
      window.setTimeout(() => {
        setIsTransmitting(false);
        setActiveCharIdx(-1);
        setToneActive(false);
        onLog('MORSE TX COMPLETE [END OF MESSAGE].', 'info');
      }, elapsedMs + 40)
    );
  };

  const handleToggleRfChannel = (target: 'atc' | 'marine') => {
    if (rfChannel === target) {
      stopRfChannel();
      onLog(`RF MONITOR MUTED (${target === 'atc' ? '118.1 MHz' : '156.8 MHz'}).`, 'info');
      return;
    }

    stopRfChannel();
    const ctx = ensureAudioCtx();
    if (!ctx) {
      onLog('WEB AUDIO API UNAVAILABLE.', 'warn');
      return;
    }

    // Create looping white noise buffer shaped via bandpass filter for authentic VHF static
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = target === 'atc' ? 1280 : 840;
    filter.Q.value = target === 'atc' ? 2.6 : 1.9;

    const gain = ctx.createGain();
    gain.gain.value = target === 'atc' ? 0.045 : 0.055;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    // Subtle periodic squelch burst to mimic VHF receiver traffic breaks
    const squelchTimer = window.setInterval(() => {
      const now = ctx.currentTime;
      const base = target === 'atc' ? 0.04 : 0.05;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(base, now);
      gain.gain.linearRampToValueAtTime(base * 2.4, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(base, now + 0.28);
    }, 3400);

    rfNodesRef.current = { source, filter, gain, squelchTimer };
    setRfChannel(target);
    onLog(
      target === 'atc'
        ? 'RX LOCKED: 118.1 MHz CHENNAI ATC TOWER (VHF AM SIM).'
        : 'RX LOCKED: 156.8 MHz BAY OF BENGAL MARINE CH-16 (VHF FM SIM).',
      'accent'
    );
  };

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b"
        style={{ borderColor: SUBTLE_DIVIDER }}
      >
        <span
          className="text-xs font-bold uppercase tracking-[0.14em]"
          style={{ color: TITLE_HEX, textShadow: TITLE_SHADOW }}
        >
          📻 Morse Code 750Hz CW &amp; RF Static Synthesizer
        </span>
        <span className="text-[10px] uppercase opacity-80" style={{ color: DATA_HEX, textShadow: DATA_SHADOW }}>
          {toneActive ? 'TX CARRIER ACTIVE' : rfChannel ? 'RX SQUELCH OPEN' : 'STANDBY'}
        </span>
      </div>

      {/* Synchronized Live Waveform Bar */}
      <div
        className="h-14 flex items-end justify-between gap-1 px-2 py-2 border-b"
        style={{ borderColor: SUBTLE_DIVIDER }}
        aria-label="Live audio waveform visualizer"
      >
        {waveBars.map((pct, idx) => (
          <div
            key={idx}
            className="flex-1 transition-all duration-75"
            style={{
              height: `${pct}%`,
              backgroundColor: toneActive ? TITLE_HEX : DATA_HEX,
              opacity: toneActive || rfChannel ? 0.92 : 0.35,
              boxShadow: toneActive
                ? '0 0 8px rgba(255, 30, 30, 0.7)'
                : rfChannel
                  ? '0 0 6px rgba(0, 255, 65, 0.55)'
                  : 'none',
            }}
          />
        ))}
      </div>

      {/* Morse Code Input & Transmit */}
      <div className="space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={phrase}
            maxLength={80}
            onChange={(e) => setPhrase(e.target.value)}
            placeholder="Type phrase (e.g. HELLO SACHU)"
            className="flex-1 bg-transparent px-1 py-1.5 text-xs uppercase border-b focus:outline-none placeholder:text-white/40"
            style={{ color: DATA_HEX, textShadow: DATA_SHADOW, borderColor: SUBTLE_DIVIDER }}
          />
          <button
            type="button"
            onClick={handleTransmitMorse}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] border-b cursor-pointer shrink-0 hover:opacity-80"
            style={{
              color: TITLE_HEX,
              textShadow: TITLE_SHADOW,
              borderColor: TITLE_HEX,
              backgroundColor: 'rgba(255, 30, 30, 0.14)',
            }}
          >
            {isTransmitting ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isTransmitting ? 'Stop TX' : '▶ Transmit Morse'}
          </button>
        </div>

        {/* Highlighted Morse Output */}
        <div className="flex flex-wrap gap-x-2 gap-y-1 text-xs leading-relaxed">
          {morseTokens.map((tok, idx) => {
            const isActive = idx === activeCharIdx;
            return (
              <span
                key={`${tok.char}-${idx}`}
                className="transition-colors"
                style={{
                  color: isActive ? TITLE_HEX : DATA_HEX,
                  textShadow: isActive ? TITLE_SHADOW : DATA_SHADOW,
                  fontWeight: isActive ? 700 : 400,
                }}
              >
                {tok.char === ' ' ? (
                  <span className="opacity-50">/</span>
                ) : (
                  <>
                    <span className="opacity-65 text-[10px] mr-0.5">{tok.char}</span>
                    {tok.code}
                  </>
                )}
              </span>
            );
          })}
          {!morseString && (
            <span className="text-[11px] opacity-65">Type letters or digits to generate 750Hz CW Morse code.</span>
          )}
        </div>
      </div>

      {/* Realistic RF Frequency Monitor Buttons */}
      <div className="pt-2 border-t space-y-2" style={{ borderColor: SUBTLE_DIVIDER }}>
        <div
          className="text-[10px] font-bold uppercase tracking-[0.16em]"
          style={{ color: TITLE_HEX, textShadow: TITLE_SHADOW }}
        >
          VHF Radio Static Monitors (Synthesized Squelch)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => handleToggleRfChannel('atc')}
            className="flex items-center justify-between gap-2 px-2.5 py-2 border-b text-left cursor-pointer hover:bg-black/30 transition-colors"
            style={{
              borderColor: rfChannel === 'atc' ? TITLE_HEX : SUBTLE_DIVIDER,
              backgroundColor: rfChannel === 'atc' ? 'rgba(255, 30, 30, 0.14)' : 'transparent',
            }}
          >
            <div>
              <div
                className="text-xs font-bold tracking-[0.1em]"
                style={{ color: TITLE_HEX, textShadow: TITLE_SHADOW }}
              >
                118.1 MHz Chennai ATC Tower
              </div>
              <div className="text-[10px]" style={{ color: DATA_HEX, textShadow: DATA_SHADOW }}>
                VHF AM · MAA RWY 07/25 Approach Static
              </div>
            </div>
            {rfChannel === 'atc' ? (
              <Volume2 className="w-4 h-4 shrink-0" style={{ color: DATA_HEX }} />
            ) : (
              <Radio className="w-4 h-4 shrink-0 opacity-75" style={{ color: TITLE_HEX }} />
            )}
          </button>

          <button
            type="button"
            onClick={() => handleToggleRfChannel('marine')}
            className="flex items-center justify-between gap-2 px-2.5 py-2 border-b text-left cursor-pointer hover:bg-black/30 transition-colors"
            style={{
              borderColor: rfChannel === 'marine' ? TITLE_HEX : SUBTLE_DIVIDER,
              backgroundColor: rfChannel === 'marine' ? 'rgba(255, 30, 30, 0.14)' : 'transparent',
            }}
          >
            <div>
              <div
                className="text-xs font-bold tracking-[0.1em]"
                style={{ color: TITLE_HEX, textShadow: TITLE_SHADOW }}
              >
                156.8 MHz Bay of Bengal Marine Ch-16
              </div>
              <div className="text-[10px]" style={{ color: DATA_HEX, textShadow: DATA_SHADOW }}>
                VHF FM · International Distress &amp; Calling
              </div>
            </div>
            {rfChannel === 'marine' ? (
              <Volume2 className="w-4 h-4 shrink-0" style={{ color: DATA_HEX }} />
            ) : (
              <Radio className="w-4 h-4 shrink-0 opacity-75" style={{ color: TITLE_HEX }} />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
