import { useMemo } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  CreditCard,
  Download,
  Gift,
  Receipt,
  Sparkles,
  X,
} from 'lucide-react';
import {
  formatDateDDMMYYYY,
  resolveEffectivePlan,
  UserProfile,
} from '../services/studyFirebaseService';
import { extractStudentFirstName } from '../utils/userNameParser';

interface YearlyReceiptModalProps {
  userProfile: UserProfile;
  dismissing?: boolean;
  onDismiss: () => void;
}

const CONFETTI_PIECES = Array.from({ length: 28 }, (_, i) => ({
  id: i,
  left: `${(i * 37) % 100}%`,
  delay: (i % 7) * 0.12,
  duration: 2.2 + (i % 5) * 0.35,
  rotate: (i % 2 === 0 ? 1 : -1) * (120 + (i % 4) * 60),
  color: ['#14b8a6', '#10b981', '#f59e0b', '#3b82f6', '#ec4899'][i % 5],
  size: i % 3 === 0 ? 'w-2.5 h-2.5' : 'w-2 h-3',
}));

export function YearlyReceiptModal({
  userProfile,
  dismissing = false,
  onDismiss,
}: YearlyReceiptModalProps) {
  const effectivePlan = resolveEffectivePlan(userProfile);
  const studentFirstName = extractStudentFirstName(userProfile.name, userProfile.email);
  const isMonthly = effectivePlan === 'monthly';
  const isAdminFree = userProfile.grantType === 'admin_free';
  const planDays = isMonthly ? 30 : 365;
  const planDurationMs = planDays * 24 * 60 * 60 * 1000;

  const activationMs = useMemo(() => {
    if (userProfile.grantedAtMs && userProfile.grantedAtMs > 0) {
      return userProfile.grantedAtMs;
    }
    if (userProfile.subscriptionEndsAtMs > 0) {
      return Math.max(Date.now() - 1000, userProfile.subscriptionEndsAtMs - planDurationMs);
    }
    return Date.now();
  }, [userProfile.grantedAtMs, userProfile.subscriptionEndsAtMs, planDurationMs]);

  const validUntilMs =
    userProfile.subscriptionEndsAtMs > 0
      ? userProfile.subscriptionEndsAtMs
      : activationMs + planDurationMs;

  const activationDateLabel = formatDateDDMMYYYY(activationMs);
  const validUntilDateLabel = formatDateDDMMYYYY(validUntilMs);

  const invoiceId = useMemo(() => {
    const suffix = String(activationMs).slice(-6);
    const uidPrefix = userProfile.uid.slice(0, 4).toUpperCase();
    return `MPS-${uidPrefix}-${suffix}`;
  }, [activationMs, userProfile.uid]);

  const billing = useMemo(() => {
    if (isMonthly) {
      if (isAdminFree) {
        return {
          heading: `Congratulations, ${studentFirstName}! You got Monthly Subscription Access by Admin`,
          badgeTitle: 'MedPlus Sachu Monthly Pro Unlocked',
          subtitle: 'Complimentary Monthly Access Granted by Admin',
          validityDuration: '30 Days',
          validLabel: 'Valid Until (30 Days)',
          basePrice: '₹0.00',
          gst: '₹0.00',
          total: '₹0.00',
          modeLabel: 'Complimentary Admin Grant · Monthly',
          receiptTitle: 'Monthly Subscription Access by Admin',
        };
      }
      return {
        heading: `Congratulations, ${studentFirstName}! You got Monthly Subscription`,
        badgeTitle: 'MedPlus Sachu Monthly Pro Unlocked',
        subtitle: 'Your 30-day MedPlus Sachu Pro billing receipt is ready below.',
        validityDuration: '30 Days',
        validLabel: 'Valid Until (30 Days)',
        basePrice: '₹24.58',
        gst: '₹4.42',
        total: '₹29.00',
        modeLabel: 'Paid Monthly Subscription',
        receiptTitle: 'Monthly Subscription Tax Receipt',
      };
    }

    if (isAdminFree) {
      return {
        heading: `Congratulations, ${studentFirstName}! You got Yearly Subscription Access by Admin`,
        badgeTitle: 'MedPlus Sachu Yearly Pro Unlocked',
        subtitle: 'Complimentary Yearly Access Granted by Admin',
        validityDuration: '365 Days',
        validLabel: 'Valid Until (365 Days)',
        basePrice: '₹0.00',
        gst: '₹0.00',
        total: '₹0.00',
        modeLabel: 'Complimentary Admin Grant · Yearly',
        receiptTitle: 'Yearly Subscription Access by Admin',
      };
    }

    return {
      heading: `Congratulations, ${studentFirstName}! You got Yearly Subscription`,
      badgeTitle: 'MedPlus Sachu Yearly Pro Unlocked',
      subtitle: 'Your 365-day MedPlus Sachu Pro billing receipt is ready below.',
      validityDuration: '365 Days',
      validLabel: 'Valid Until (365 Days)',
      basePrice: '₹168.64',
      gst: '₹30.36',
      total: '₹199.00',
      modeLabel: 'Paid Yearly Subscription',
      receiptTitle: 'Yearly Subscription Tax Receipt',
    };
  }, [isMonthly, isAdminFree, studentFirstName]);

  const handleDownloadReceipt = () => {
    const safeName = studentFirstName.replace(/[<>&"]/g, '');
    const safeEmail = userProfile.email.replace(/[<>&"]/g, '');

    const htmlDoc = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>MedPlus Sachu Receipt - ${invoiceId}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; padding: 32px; }
    .card { max-width: 560px; margin: 0 auto; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 16px; padding: 28px; }
    .brand { font-size: 13px; font-weight: 700; color: #0f766e; text-transform: uppercase; letter-spacing: 0.06em; }
    h1 { font-size: 22px; margin: 8px 0 4px; }
    .sub { font-size: 13px; color: #475569; margin-bottom: 20px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; padding: 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; margin-bottom: 18px; font-size: 13px; }
    .label { font-size: 11px; color: #64748b; display: block; margin-bottom: 2px; }
    .row { display: flex; justify-content: space-between; padding: 8px 0; font-size: 14px; border-bottom: 1px solid #f1f5f9; }
    .total { display: flex; justify-content: space-between; padding-top: 12px; font-size: 17px; font-weight: 700; color: #0f172a; }
    .foot { margin-top: 18px; font-size: 11px; color: #64748b; text-align: center; }
  </style>
</head>
<body>
  <div class="card">
    <div class="brand">MedPlus Sachu · Official Billing Receipt</div>
    <h1>${billing.receiptTitle}</h1>
    <div class="sub">${billing.subtitle}</div>
    <div class="grid">
      <div><span class="label">Student Name</span><strong>${safeName}</strong></div>
      <div><span class="label">Email</span><strong>${safeEmail || '—'}</strong></div>
      <div><span class="label">Invoice ID</span><strong>${invoiceId}</strong></div>
      <div><span class="label">Plan &amp; Validity</span><strong>${billing.modeLabel} (${billing.validityDuration})</strong></div>
      <div><span class="label">Activation Date</span><strong>${activationDateLabel}</strong></div>
      <div><span class="label">${billing.validLabel}</span><strong>${validUntilDateLabel}</strong></div>
    </div>
    <div class="row"><span>App Base Price</span><span>${billing.basePrice}</span></div>
    <div class="row"><span>GST (18%)</span><span>${billing.gst}</span></div>
    <div class="total"><span>Total Paid</span><span>${billing.total}</span></div>
    <div class="foot">Thank you for learning with MedPlus Sachu, ${safeName}.</div>
  </div>
</body>
</html>`;

    const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `MedPlus-Sachu-Receipt-${invoiceId}.html`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="yearly-receipt-heading"
      className="fixed inset-0 z-[9999] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      {/* Celebratory Confetti Layer */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        {CONFETTI_PIECES.map((piece) => (
          <motion.span
            key={piece.id}
            initial={{ y: '-10vh', opacity: 1, rotate: 0 }}
            animate={{
              y: '105vh',
              opacity: [1, 1, 0],
              rotate: piece.rotate,
            }}
            transition={{
              duration: piece.duration,
              delay: piece.delay,
              repeat: 1,
              ease: 'easeOut',
            }}
            style={{
              left: piece.left,
              backgroundColor: piece.color,
            }}
            className={`absolute top-0 rounded-xs ${piece.size}`}
          />
        ))}
      </div>

      {/* Modal Card */}
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 22 }}
        className="relative w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden my-auto"
      >
        {/* Top Accent Banner */}
        <div
          className={`relative px-6 pt-7 pb-6 text-center border-b ${
            isAdminFree
              ? 'bg-gradient-to-br from-indigo-950 via-slate-900 to-teal-950 border-indigo-900/50 text-white'
              : 'bg-gradient-to-br from-slate-950 via-teal-950 to-emerald-950 border-teal-900/50 text-white'
          }`}
        >
          <button
            type="button"
            disabled={dismissing}
            onClick={onDismiss}
            aria-label="Close celebration modal"
            className="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Glowing Animated Checkmark */}
          <div className="relative mx-auto w-16 h-16 flex items-center justify-center mb-3.5">
            <motion.div
              animate={{ scale: [1, 1.18, 1], opacity: [0.45, 0.2, 0.45] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
              className={`absolute inset-0 rounded-full blur-md ${
                isAdminFree ? 'bg-indigo-400' : 'bg-emerald-400'
              }`}
            />
            <motion.div
              initial={{ scale: 0, rotate: -45 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 18, delay: 0.1 }}
              className={`relative w-14 h-14 rounded-full flex items-center justify-center border-2 shadow-lg ${
                isAdminFree
                  ? 'bg-indigo-500/20 border-indigo-300 text-indigo-200'
                  : 'bg-emerald-500/20 border-emerald-300 text-emerald-200'
              }`}
            >
              <CheckCircle2 className="w-8 h-8" />
            </motion.div>
          </div>

          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-teal-300 mb-1.5">
            {isAdminFree ? (
              <Gift className="w-3.5 h-3.5" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>{billing.badgeTitle}</span>
          </div>

          <h2
            id="yearly-receipt-heading"
            className="text-xl sm:text-2xl font-bold font-display leading-snug text-balance"
          >
            {billing.heading}
          </h2>

          <p className="mt-1.5 text-xs sm:text-sm text-slate-300">
            {billing.subtitle}
          </p>
        </div>

        {/* Subscriber & Billing Body */}
        <div className="p-5 sm:p-6 space-y-5">
          {/* Subscriber Metadata Grid */}
          <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500">Student Name</div>
              <div className="font-semibold text-slate-900 truncate" title={userProfile.name}>
                {studentFirstName}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500">Email</div>
              <div className="font-medium text-slate-800 truncate">
                {userProfile.email || '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Plan Validity</div>
              <div className="font-mono font-semibold text-slate-900 tabular-nums">
                {billing.validityDuration}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Activation Date</div>
              <div className="font-mono font-semibold text-slate-900 tabular-nums">
                {activationDateLabel}
              </div>
            </div>
            <div className="col-span-2 pt-1 border-t border-slate-200/80 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">{billing.validLabel}</span>
              <span className="font-mono font-semibold text-teal-700 tabular-nums">
                {validUntilDateLabel}
              </span>
            </div>
          </div>

          {/* Billing Summary Card */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                {isAdminFree ? (
                  <Gift className="w-3.5 h-3.5 text-indigo-600" />
                ) : (
                  <CreditCard className="w-3.5 h-3.5 text-teal-700" />
                )}
                <span>Billing Summary</span>
              </div>
              <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                {invoiceId}
              </span>
            </div>

            <div className="p-4 space-y-2.5 text-sm">
              {isAdminFree && (
                <div className="text-xs font-semibold text-indigo-700 pb-1">
                  {billing.subtitle}
                </div>
              )}

              <div className="flex items-center justify-between text-slate-700">
                <span>App Base Price</span>
                <span className="font-mono font-medium tabular-nums">
                  {billing.basePrice}
                </span>
              </div>

              <div className="flex items-center justify-between text-slate-700">
                <span>GST (18%)</span>
                <span className="font-mono font-medium tabular-nums">
                  {billing.gst}
                </span>
              </div>

              <div className="pt-2.5 border-t border-slate-200 flex items-center justify-between text-base font-bold text-slate-900">
                <span>Total Paid</span>
                <span
                  className={`font-mono tabular-nums ${
                    isAdminFree ? 'text-indigo-700' : 'text-teal-700'
                  }`}
                >
                  {billing.total}
                </span>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleDownloadReceipt}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Receipt</span>
            </button>

            <button
              type="button"
              disabled={dismissing}
              onClick={onDismiss}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 transition-colors"
            >
              <Receipt className="w-4 h-4" />
              <span>{dismissing ? 'Opening App...' : 'Start Learning'}</span>
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
