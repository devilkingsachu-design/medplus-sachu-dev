import React, { useEffect, useRef, useState } from 'react';
import { Lock, X } from 'lucide-react';
import { type SecretProtocol, verifyOwnerMasterPin } from '../utils/ownerAccessLock';

interface OwnerPinModalProps {
  protocol: SecretProtocol;
  onUnlock: (protocol: SecretProtocol) => void;
  onCancel: () => void;
}

export function OwnerPinModal({ protocol, onUnlock, onCancel }: OwnerPinModalProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyOwnerMasterPin(pin)) {
      setError(null);
      onUnlock(protocol);
      return;
    }
    setPin('');
    setError('Access Denied: Restricted Owner Protocol');
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/85 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Owner Verification"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-xs bg-[#09090b] border border-[#27272a] rounded-xl p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 text-[#fafafa] text-sm font-medium tracking-tight">
            <Lock className="w-4 h-4 text-[#f59e0b]" />
            <span>Owner Verification</span>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-zinc-500 hover:text-[#fafafa] transition-colors cursor-pointer"
            aria-label="Cancel verification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-zinc-400 mb-4 leading-relaxed">
          Enter the 4-digit owner master PIN to unlock the restricted workspace.
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            ref={inputRef}
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={pin}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
              setPin(digits);
              if (error) setError(null);
            }}
            placeholder="••••"
            className="w-full bg-[#111114] border border-[#27272a] focus:border-[#f59e0b] rounded-lg px-3 py-2.5 text-center text-lg tracking-[0.55em] text-[#fafafa] placeholder:text-zinc-600 focus:outline-none font-mono"
            aria-label="4-digit owner master PIN"
          />

          {error && (
            <p className="text-[11px] text-red-400 text-center font-medium">{error}</p>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 px-3 py-2 rounded-lg border border-[#27272a] text-xs font-medium text-zinc-400 hover:text-[#fafafa] hover:border-zinc-600 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pin.length < 4}
              className="flex-1 px-3 py-2 rounded-lg bg-[#f59e0b] text-[#09090b] text-xs font-semibold hover:bg-[#fbbf24] disabled:opacity-40 transition-colors cursor-pointer"
            >
              Unlock
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
