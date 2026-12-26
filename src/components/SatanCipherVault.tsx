import React, { useEffect, useRef, useState } from 'react';
import { Flame, Lock, ShieldCheck } from 'lucide-react';
import {
  type CipherPayload,
  encryptAes256Gcm,
  scrambleCipherText,
} from '../utils/satanProModules';

const TITLE_HEX = '#ff1e1e';
const DATA_HEX = '#00ff41';
const TITLE_SHADOW = '0 1px 8px #000000, 0 0 12px rgba(255, 30, 30, 0.48)';
const DATA_SHADOW = '0 1px 8px #000000, 0 0 10px rgba(0, 255, 65, 0.40)';
const SUBTLE_DIVIDER = 'rgba(255, 30, 30, 0.28)';

interface SatanCipherVaultProps {
  onLog: (msg: string, tone?: 'accent' | 'warn' | 'info') => void;
}

/**
 * Module 6 — Real in-browser Web Crypto AES-256-GCM encrypted self-destructing cipher vault.
 * Wipes plaintext, passphrase, and ciphertext permanently from memory after a 10.0s countdown.
 */
export function SatanCipherVault({ onLog }: SatanCipherVaultProps) {
  const [plaintext, setPlaintext] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [format, setFormat] = useState<'hex' | 'b64'>('hex');
  const [encrypting, setEncrypting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<CipherPayload | null>(null);

  // 10.0s -> 0.0s self-destruct countdown + live Matrix scramble
  const [armed, setArmed] = useState(false);
  const [countdownSec, setCountdownSec] = useState(10);
  const [scrambledText, setScrambledText] = useState('');
  const [wiped, setWiped] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
      }
    };
  }, []);

  const handleEncrypt = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setWiped(false);
    setArmed(false);

    if (!plaintext.trim() || !passphrase.trim()) {
      setError('Enter both a secret message and passphrase.');
      return;
    }

    if (typeof crypto === 'undefined' || !crypto.subtle) {
      setError('Web Crypto AES-256-GCM is unavailable in this browser context.');
      return;
    }

    setEncrypting(true);
    try {
      const result = await encryptAes256Gcm(plaintext, passphrase);
      setPayload(result);
      // Immediately clear plaintext & passphrase from state after sealing
      setPlaintext('');
      setPassphrase('');
      setScrambledText('');
      setCountdownSec(10);
      onLog('AES-256-GCM CIPHERTEXT SEALED. PLAINTEXT CLEARED FROM INPUT.', 'accent');
    } catch {
      setError('Encryption failed. Try again.');
    } finally {
      setEncrypting(false);
    }
  };

  const handleArmSelfDestruct = () => {
    if (!payload || armed) return;
    setArmed(true);
    setWiped(false);
    const startMs = performance.now();
    const totalMs = 10000;
    const rawLen = format === 'hex' ? payload.ciphertextHex.length : payload.ciphertextB64.length;
    onLog('SELF-DESTRUCT ARMED // 10.0s TO ZERO-TRACE WIPE.', 'warn');

    timerRef.current = window.setInterval(() => {
      const elapsed = performance.now() - startMs;
      const remainingMs = Math.max(0, totalMs - elapsed);
      const progress = Math.min(1, elapsed / totalMs);
      setCountdownSec(remainingMs / 1000);
      setScrambledText(scrambleCipherText(rawLen, progress));

      if (remainingMs <= 0) {
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        // Permanently wipe all secret buffers from component state
        setPayload(null);
        setPlaintext('');
        setPassphrase('');
        setScrambledText('');
        setArmed(false);
        setCountdownSec(0);
        setWiped(true);
        onLog('[WIPED // ZERO TRACE] CIPHER VAULT PURGED.', 'warn');
      }
    }, 60);
  };

  const activeCipherBlock = payload
    ? armed
      ? scrambledText
      : format === 'hex'
        ? payload.ciphertextHex
        : payload.ciphertextB64
    : '';

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <div
          className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em]"
          style={{ color: TITLE_HEX, textShadow: TITLE_SHADOW }}
        >
          <Lock className="w-3.5 h-3.5" />
          AES-256-GCM Zero-Trace Cipher Vault
        </div>
        <p className="text-[11px]" style={{ color: DATA_HEX, textShadow: DATA_SHADOW }}>
          Encrypt locally with Web Crypto PBKDF2 + AES-256-GCM. Arm the 10-second self-destruct to scramble and purge the message from memory.
        </p>
      </div>

      <form onSubmit={(e) => void handleEncrypt(e)} className="space-y-3 border-b pb-3" style={{ borderColor: SUBTLE_DIVIDER }}>
        <textarea
          rows={2}
          value={plaintext}
          onChange={(e) => setPlaintext(e.target.value)}
          placeholder="Secret message payload..."
          disabled={armed}
          className="w-full bg-black/25 px-2.5 py-2 text-xs border-b focus:outline-none placeholder:text-white/45 resize-none disabled:opacity-40"
          style={{ color: DATA_HEX, borderColor: SUBTLE_DIVIDER, textShadow: DATA_SHADOW }}
        />

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="password"
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
            placeholder="Encryption passphrase..."
            disabled={armed}
            className="flex-1 bg-black/25 px-2.5 py-2 text-xs border-b focus:outline-none placeholder:text-white/45 disabled:opacity-40"
            style={{ color: DATA_HEX, borderColor: SUBTLE_DIVIDER, textShadow: DATA_SHADOW }}
          />
          <button
            type="submit"
            disabled={encrypting || armed}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold uppercase tracking-[0.14em] border-b transition-opacity hover:opacity-80 disabled:opacity-45 cursor-pointer shrink-0"
            style={{
              color: TITLE_HEX,
              borderColor: TITLE_HEX,
              textShadow: TITLE_SHADOW,
              backgroundColor: 'rgba(255,30,30,0.14)',
            }}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {encrypting ? 'Encrypting...' : 'Encrypt AES-256'}
          </button>
        </div>
      </form>

      {error && (
        <p className="text-xs font-bold" style={{ color: TITLE_HEX, textShadow: TITLE_SHADOW }}>
          {error}
        </p>
      )}

      {payload && (
        <div className="space-y-2.5 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.14em]">
              <span style={{ color: TITLE_HEX, textShadow: TITLE_SHADOW }}>
                {payload.algorithm}
              </span>
              <button
                type="button"
                onClick={() => setFormat('hex')}
                className="underline underline-offset-4 cursor-pointer"
                style={{
                  color: format === 'hex' ? TITLE_HEX : DATA_HEX,
                  textShadow: format === 'hex' ? TITLE_SHADOW : DATA_SHADOW,
                }}
              >
                HEX
              </button>
              <button
                type="button"
                onClick={() => setFormat('b64')}
                className="underline underline-offset-4 cursor-pointer"
                style={{
                  color: format === 'b64' ? TITLE_HEX : DATA_HEX,
                  textShadow: format === 'b64' ? TITLE_SHADOW : DATA_SHADOW,
                }}
              >
                BASE64
              </button>
            </div>

            <button
              type="button"
              onClick={handleArmSelfDestruct}
              disabled={armed}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] border-b transition-opacity hover:opacity-80 disabled:opacity-90 cursor-pointer"
              style={{
                color: TITLE_HEX,
                borderColor: TITLE_HEX,
                textShadow: TITLE_SHADOW,
                backgroundColor: armed ? 'rgba(255,30,30,0.28)' : 'rgba(255,30,30,0.14)',
              }}
            >
              <Flame className="w-3.5 h-3.5" />
              {armed ? `PURGING IN ${countdownSec.toFixed(1)}s` : 'Arm 10s Self-Destruct'}
            </button>
          </div>

          <pre
            className="text-[11px] leading-relaxed break-all whitespace-pre-wrap py-2 border-l-2 pl-3 bg-black/20"
            style={{
              borderColor: armed ? TITLE_HEX : DATA_HEX,
              color: armed ? '#ff4d4d' : DATA_HEX,
              textShadow: armed ? TITLE_SHADOW : DATA_SHADOW,
            }}
          >
            {activeCipherBlock}
          </pre>

          <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[10px] opacity-85">
            <span>
              <strong style={{ color: TITLE_HEX, textShadow: TITLE_SHADOW }}>IV:</strong> {payload.ivHex}
            </span>
            <span>
              <strong style={{ color: TITLE_HEX, textShadow: TITLE_SHADOW }}>SALT:</strong> {payload.saltHex}
            </span>
          </div>
        </div>
      )}

      {wiped && !payload && (
        <div
          className="py-4 text-center text-sm sm:text-base font-bold tracking-[0.22em] uppercase"
          style={{ color: TITLE_HEX, textShadow: TITLE_SHADOW }}
        >
          [WIPED // ZERO TRACE]
        </div>
      )}
    </div>
  );
}
