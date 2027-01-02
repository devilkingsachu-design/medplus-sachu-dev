import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Smartphone,
  Zap,
} from 'lucide-react';
import {
  buildSupportUpiParams,
  DEVELOPER_UPI_ID,
  PAYEE_NAME,
  submitUpiSupportPayment,
  UPI_SUBSCRIPTION_PLANS,
  UpiSubscriptionPlanId,
} from '../services/upiSupportService';

interface UpiSupportCardProps {
  userId?: string;
  studentName: string;
  studentEmail: string;
  className?: string;
}

const PLAN_ORDER: UpiSubscriptionPlanId[] = ['monthly', 'yearly'];

function formatExpiryDate(ms: number): string {
  return new Date(ms).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function UpiSupportCard({
  userId,
  studentName,
  studentEmail,
  className = '',
}: UpiSupportCardProps) {
  const [selectedPlanId, setSelectedPlanId] = useState<UpiSubscriptionPlanId>('monthly');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const [utr, setUtr] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitNotice, setSubmitNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const activePlan = UPI_SUBSCRIPTION_PLANS[selectedPlanId];
  const upiParams = buildSupportUpiParams(activePlan.id);
  const upiDeepLink = `upi://pay?${upiParams}`;
  const upiIntentLink = `intent://pay?${upiParams}#Intent;scheme=upi;end`;
  const gpayDeepLink = `tez://upi/pay?${upiParams}`;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(upiDeepLink, {
      width: 220,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [upiDeepLink]);

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(DEVELOPER_UPI_ID);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures on restricted contexts
    }
  };

  const handlePayGenericUpi = () => {
    const isAndroid =
      typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);
    if (isAndroid) {
      window.location.href = upiDeepLink;
      window.setTimeout(() => {
        if (!document.hidden) {
          window.location.href = upiIntentLink;
        }
      }, 650);
      return;
    }
    window.location.href = upiDeepLink;
  };

  const handleOpenGpay = () => {
    window.location.href = gpayDeepLink;
    window.setTimeout(() => {
      if (!document.hidden) {
        window.location.href = upiDeepLink;
      }
    }, 650);
  };

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitNotice(null);
    setSubmitting(true);
    try {
      const result = await submitUpiSupportPayment({
        userId,
        studentName,
        studentEmail,
        plan: activePlan.id,
        utr,
      });
      setUtr('');
      const planText =
        result.plan === 'yearly'
          ? 'Annual Subscription (₹299 · 365 Days)'
          : 'Monthly Subscription (₹39 · 30 Days)';
      setSubmitNotice({
        type: 'success',
        text: `Pro Activated! ${planText} is now active until ${formatExpiryDate(result.expiresAtMs)}.${
          result.logWarning ? ` (${result.logWarning})` : ''
        }`,
      });
    } catch (err) {
      setSubmitNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not activate Pro right now.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label="MedPlus Pro UPI Subscription Plans"
      className={`bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 ${className}`}
    >
      {/* Card Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-4 border-b border-slate-100">
        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 font-display tracking-tight flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0" />
            <span>MedPlus Pro Subscription</span>
          </h2>
          <p className="text-xs sm:text-[13px] text-slate-600">
            Pay directly to <span className="font-semibold text-slate-900">{PAYEE_NAME}</span> via GPay, PhonePe, Paytm, or BHIM. Enter your 12-digit UTR for instant activation.
          </p>
        </div>

        {/* Visible UPI ID Pill + 1-Tap Copy */}
        <div className="inline-flex items-center gap-2 self-start px-3 py-1.5 rounded-full bg-slate-50 border border-slate-200">
          <span className="text-xs font-mono font-semibold text-slate-800 select-all">
            {DEVELOPER_UPI_ID}
          </span>
          <button
            type="button"
            onClick={() => void handleCopyUpi()}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-teal-400 text-[11px] font-semibold text-teal-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-3 h-3 text-emerald-600" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>Copy UPI ID</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Split: Plan Selection & Launchers + Scannable QR Code */}
      <div className="grid grid-cols-1 md:grid-cols-[1fr_200px] gap-5 items-center">
        <div className="space-y-4">
          {/* Strictly Two Clean Plans: Monthly (₹39) & Annual (₹299) */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-600">
              Choose Subscription Plan
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PLAN_ORDER.map((planId) => {
                const plan = UPI_SUBSCRIPTION_PLANS[planId];
                const isSelected = selectedPlanId === plan.id;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => setSelectedPlanId(plan.id)}
                    className={`w-full text-left p-4 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-teal-50/60 border-teal-700 ring-2 ring-teal-700/15'
                        : 'bg-slate-50/70 border-slate-200 hover:border-teal-300 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-slate-900 font-display">
                          {plan.label}
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {plan.days} Days Access
                        </div>
                        {plan.highlight && (
                          <div className="text-[11px] font-semibold text-teal-700 mt-1">
                            {plan.highlight}
                          </div>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xl font-bold text-teal-800 font-mono tabular-nums">
                          ₹{plan.amount}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 1-Tap UPI Launchers */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={handlePayGenericUpi}
              className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
            >
              <Zap className="w-4 h-4 shrink-0" />
              <span>Pay ₹{activePlan.amount} via GPay / PhonePe / Paytm</span>
            </button>

            <button
              type="button"
              onClick={handleOpenGpay}
              className="min-h-[46px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              <span>Open GPay</span>
            </button>
          </div>

          <div className="text-[11.5px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              Pre-fills {DEVELOPER_UPI_ID} &amp; ₹{activePlan.amount} ({activePlan.days}d)
            </span>
            <a
              href={upiIntentLink}
              className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:text-teal-900 underline underline-offset-2"
            >
              <span>Android UPI intent</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {/* Dynamic Local QR Code */}
        <div className="flex flex-col items-center justify-center p-3 rounded-2xl bg-slate-50 border border-slate-200 gap-2 mx-auto w-[188px]">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`UPI QR code to pay ₹${activePlan.amount} to ${DEVELOPER_UPI_ID}`}
              className="qr-white-surface w-40 h-40 rounded-lg bg-white border border-slate-200 object-contain"
            />
          ) : (
            <div className="w-40 h-40 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-xs text-slate-400">
              Generating QR...
            </div>
          )}
          <div className="text-[11px] font-medium text-slate-600 text-center tabular-nums">
            Scan to pay <span className="font-bold text-slate-900">₹{activePlan.amount}</span> · {activePlan.days}d
          </div>
        </div>
      </div>

      {/* UTR Transaction Submission with Instant Pro Activation */}
      <form
        onSubmit={(e) => void handleSubmitUtr(e)}
        className="pt-4 border-t border-slate-100 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-700">
            Already Paid? Enter 12-Digit UTR
          </div>
          <span className="text-[11px] font-medium text-emerald-700">
            Activates {activePlan.shortLabel} Pro ({activePlan.days} days) instantly
          </span>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            inputMode="numeric"
            maxLength={12}
            value={utr}
            onChange={(e) => setUtr(e.target.value.replace(/\D/g, '').slice(0, 12))}
            placeholder="e.g. 412345678901"
            aria-label="12-digit UPI UTR transaction number"
            className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 text-sm font-mono text-slate-900 placeholder:text-slate-400 outline-none"
          />
          <button
            type="submit"
            disabled={submitting || utr.length !== 12}
            className="min-h-[42px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-45 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Activate Pro Instantly</span>
          </button>
        </div>

        {submitNotice && (
          <div
            role="status"
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium border ${
              submitNotice.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {submitNotice.type === 'success' && (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{submitNotice.text}</span>
          </div>
        )}
      </form>
    </section>
  );
}
