import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  LogOut,
  Receipt,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  buildUpiDeepLink,
  formatDateDDMMYYYY,
  getSubscriptionBadgeLabel,
  hasActiveAccess,
  PaymentRequestRecord,
  resolveEffectivePlan,
  SUBSCRIPTION_PLANS,
  submitPaymentRequest,
  SubscriptionPlanId,
  UPI_ID,
  UserProfile,
} from '../services/studyFirebaseService';
import { extractStudentFirstName } from '../utils/userNameParser';

function getMaskedUpiId(upiId: string): string {
  const [localPart = '', domainPart = ''] = upiId.split('@');
  if (localPart.length <= 7 || !domainPart) return upiId;
  const visibleStart = localPart.slice(0, 5);
  const visibleEnd = localPart.slice(-2);
  const maskedMiddle = '*'.repeat(localPart.length - 7);
  return `${visibleStart}${maskedMiddle}${visibleEnd}@${domainPart}`;
}

interface SubscriptionUpgradeViewProps {
  userProfile: UserProfile;
  paymentRequests: PaymentRequestRecord[];
  isExpiredGate: boolean;
  onBackToApp?: () => void;
  onViewReceipt?: () => void;
  onSignOut: () => Promise<void>;
}

export function SubscriptionUpgradeView({
  userProfile,
  paymentRequests,
  isExpiredGate,
  onBackToApp,
  onViewReceipt,
  onSignOut,
}: SubscriptionUpgradeViewProps) {
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlanId>('yearly');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [utrInput, setUtrInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const upiDeepLink = buildUpiDeepLink(selectedPlan);
  const maskedUpiId = getMaskedUpiId(UPI_ID);
  const planInfo = SUBSCRIPTION_PLANS[selectedPlan];
  const activeAccess = hasActiveAccess(userProfile);
  const effectivePlan = resolveEffectivePlan(userProfile);
  const statusLabel = getSubscriptionBadgeLabel(userProfile);

  const pendingRequest = paymentRequests.find((req) => req.status === 'pending') ?? null;

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(upiDeepLink, {
      width: 224,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) {
          setQrDataUrl(url);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrDataUrl('');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [upiDeepLink]);

  const handleUtrChange = (val: string) => {
    // Keep digits cleanly up to 12 characters
    const digitsOnly = val.replace(/\D/g, '').slice(0, 12);
    setUtrInput(digitsOnly);
    if (submitMessage?.type === 'error') {
      setSubmitMessage(null);
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (!/^\d{12}$/.test(utrInput)) {
      setSubmitMessage({
        type: 'error',
        text: 'Please enter a valid 12-digit UPI Transaction / UTR ID.',
      });
      return;
    }

    setSubmitting(true);
    setSubmitMessage(null);
    try {
      const newExpiryMs = await submitPaymentRequest({
        userId: userProfile.uid,
        userName: userProfile.name,
        userEmail: userProfile.email,
        plan: selectedPlan,
        utrNumber: utrInput,
      });
      setUtrInput('');
      setSubmitMessage({
        type: 'success',
        text: `Pro Activated! Your ${
          selectedPlan === 'yearly' ? 'Annual (₹299 · 365 Days)' : 'Monthly (₹39 · 30 Days)'
        } access is active until ${formatDateDDMMYYYY(newExpiryMs)}.`,
      });
    } catch (err) {
      setSubmitMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to submit payment request right now.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {!isExpiredGate && onBackToApp && (
            <button
              type="button"
              onClick={onBackToApp}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to App</span>
            </button>
          )}
          <span className="text-base sm:text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap truncate">
            MedPlus Sachu
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden sm:inline text-xs text-slate-600 truncate max-w-[180px]">
            {userProfile.email}
          </span>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
        {/* Hero Status Banner */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span
              className={`text-xs font-semibold ${
                activeAccess ? 'text-teal-700' : 'text-rose-700'
              }`}
            >
              {statusLabel}
            </span>
            <span className="text-xs text-slate-500" title={userProfile.name}>
              Hi, {extractStudentFirstName(userProfile.name, userProfile.email)} · {userProfile.mbbsYear}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 font-display tracking-tight text-balance">
            {isExpiredGate
              ? 'Upgrade to MedPlus Sachu Pro'
              : 'MedPlus Sachu Pro Plans'}
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">
            {isExpiredGate
              ? 'Your 30-day free trial or subscription period has ended. Complete a quick UPI payment below to immediately restore full access to all 19 MBBS subjects, 3D Anatomy Atlas, OSCE stations, Medical AI, and cloud study tracking.'
              : 'Extend your access anytime via instant UPI payment. New days are added directly onto your remaining active balance.'}
          </p>

          {activeAccess &&
            (effectivePlan === 'yearly' || effectivePlan === 'monthly') &&
            onViewReceipt && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onViewReceipt}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 transition-colors"
                >
                  <Receipt className="w-3.5 h-3.5" />
                  <span>
                    View {effectivePlan === 'monthly' ? 'Monthly' : 'Yearly'} Billing Receipt
                  </span>
                </button>
              </div>
            )}
        </div>

        {/* Verification Pending Card */}
        {pendingRequest && (
          <section
            aria-label="Verification Pending"
            className="bg-amber-50 border border-amber-300 rounded-2xl p-5 sm:p-6 space-y-2"
          >
            <div className="flex items-center gap-2 text-amber-900 font-bold text-base font-display">
              <Clock className="w-5 h-5 text-amber-700 shrink-0" />
              <span>Verification Pending</span>
            </div>
            <p className="text-sm text-amber-900 leading-relaxed">
              We have received your UPI payment verification request for the{' '}
              <span className="font-semibold">
                {pendingRequest.plan === 'yearly' ? 'Annual Plan (₹299)' : 'Monthly Plan (₹39)'}
              </span>{' '}
              with UTR{' '}
              <span className="font-mono font-semibold tabular-nums">
                {pendingRequest.utrNumber}
              </span>
              . Your record is logged for admin inspection.
            </p>
            <p className="text-xs text-amber-800">
              Submitted{' '}
              {pendingRequest.createdAtMs > 0
                ? formatDateDDMMYYYY(pendingRequest.createdAtMs)
                : 'just now'}
            </p>
          </section>
        )}

        {/* Plan Selector + UPI Payment & UTR Submission */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Select Plan */}
          <section className="lg:col-span-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900 font-display">
              1. Select a Plan
            </h2>

            <div className="space-y-3">
              {/* Monthly Plan */}
              <button
                type="button"
                onClick={() => setSelectedPlan('monthly')}
                className={`w-full text-left p-5 rounded-xl border transition-colors ${
                  selectedPlan === 'monthly'
                    ? 'bg-white border-teal-700 ring-2 ring-teal-700/15'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-base font-bold text-slate-900 font-display">
                      {SUBSCRIPTION_PLANS.monthly.name}
                    </div>
                    <div className="text-xs text-slate-600 mt-1">
                      {SUBSCRIPTION_PLANS.monthly.durationLabel}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xl font-bold text-slate-900 font-mono tabular-nums">
                      ₹39
                    </div>
                    <div className="text-xs text-slate-500">per month</div>
                  </div>
                </div>
              </button>

              {/* Annual Plan */}
              <button
                type="button"
                onClick={() => setSelectedPlan('yearly')}
                className={`w-full text-left p-5 rounded-xl border transition-colors ${
                  selectedPlan === 'yearly'
                    ? 'bg-white border-teal-700 ring-2 ring-teal-700/15'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-teal-700 mb-1">
                      Best Value · Save 36%!
                    </div>
                    <div className="text-base font-bold text-slate-900 font-display">
                      {SUBSCRIPTION_PLANS.yearly.name}
                    </div>
                    <div className="text-xs text-slate-600 mt-1">
                      365 days access — full academic year
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xl font-bold text-teal-700 font-mono tabular-nums">
                      ₹299
                    </div>
                    <div className="text-xs text-slate-500">per year</div>
                  </div>
                </div>
              </button>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 text-xs text-slate-600">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
                <span>Included in MedPlus Sachu Pro</span>
              </div>
              <p>
                Full access to all 19 MBBS subjects, interactive 3D Male &amp; Female Anatomy Atlas, Radiology &amp; Image Library, OSCE stations, Medical AI, and synced study tracking.
              </p>
            </div>
          </section>

          {/* Right: Dynamic UPI QR + UTR Submission */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-slate-900 font-display">
                  2. Pay ₹{planInfo.amount} via UPI
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Selected: {planInfo.name} ({planInfo.durationLabel})
                </p>
              </div>
              <div className="text-lg font-bold text-teal-700 font-mono tabular-nums">
                ₹{planInfo.amount} INR
              </div>
            </div>

            {/* QR Code + UPI ID + Mobile Deep Link */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
              <div className="sm:col-span-5 flex flex-col items-center justify-center p-4 bg-slate-50 border border-slate-200 rounded-xl">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`UPI QR Code to pay ₹${planInfo.amount} for MedPlus Sachu Pro`}
                    className="qr-white-surface w-44 h-44 rounded-lg bg-white p-1 border border-slate-200"
                  />
                ) : (
                  <div className="w-44 h-44 flex items-center justify-center text-xs text-slate-500 bg-white rounded-lg border border-slate-200">
                    Generating QR...
                  </div>
                )}
                <span className="text-[11px] font-medium text-slate-500 mt-2 text-center">
                  Scan with GPay, PhonePe, Paytm, or BHIM
                </span>
              </div>

              <div className="sm:col-span-7 space-y-4">
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-slate-600">
                    Official UPI ID
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <span className="font-mono text-xs sm:text-sm font-semibold text-slate-900 break-all">
                      {maskedUpiId}
                    </span>
                  </div>
                </div>

                <a
                  href={upiDeepLink}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 transition-colors whitespace-nowrap"
                >
                  <Smartphone className="w-4 h-4 shrink-0" />
                  <span>Pay via UPI App (₹{planInfo.amount})</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Opens your installed UPI app directly with amount ₹{planInfo.amount} prefilled. After paying, copy the 12-digit UTR / Transaction ID below.
                </p>
              </div>
            </div>

            {/* Step 3: UTR Submission Form */}
            <form
              onSubmit={handleSubmitPayment}
              className="pt-5 border-t border-slate-200 space-y-3"
            >
              <label
                htmlFor="utr-number-input"
                className="block text-sm font-bold text-slate-900 font-display"
              >
                3. Enter 12-Digit UPI Transaction / UTR ID
              </label>

              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  id="utr-number-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={12}
                  value={utrInput}
                  onChange={(e) => handleUtrChange(e.target.value)}
                  placeholder="Enter 12-digit UTR (e.g. 412345678901)"
                  className="flex-1 px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                >
                  {submitting ? 'Activating...' : 'Activate Pro Instantly'}
                </button>
              </div>

              {submitMessage && (
                <div
                  role="status"
                  className={`flex items-center gap-2 p-3 rounded-xl text-xs font-medium border ${
                    submitMessage.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {submitMessage.type === 'success' && (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  )}
                  <span>{submitMessage.text}</span>
                </div>
              )}
            </form>
          </section>
        </div>

        {/* Previous Payment Requests History (if any) */}
        {paymentRequests.length > 0 && (
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 font-display">
              Your Payment Verification History
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-2 pr-4">Plan</th>
                    <th className="py-2 pr-4">Amount</th>
                    <th className="py-2 pr-4">UTR Number</th>
                    <th className="py-2 pr-4">Date</th>
                    <th className="py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {paymentRequests.map((req) => (
                    <tr key={req.id}>
                      <td className="py-2.5 pr-4 font-medium text-slate-900">
                        {req.plan === 'yearly' ? 'Yearly Plan' : 'Monthly Plan'}
                      </td>
                      <td className="py-2.5 pr-4 font-mono tabular-nums text-xs text-slate-700">
                        ₹{req.amount}
                      </td>
                      <td className="py-2.5 pr-4 font-mono tabular-nums text-xs text-slate-700">
                        {req.utrNumber}
                      </td>
                      <td className="py-2.5 pr-4 font-mono tabular-nums text-xs text-slate-500">
                        {req.createdAtMs > 0
                          ? formatDateDDMMYYYY(req.createdAtMs)
                          : 'Just now'}
                      </td>
                      <td className="py-2.5 text-right text-xs font-semibold">
                        <span
                          className={
                            req.status === 'approved'
                              ? 'text-emerald-700'
                              : req.status === 'rejected'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                          }
                        >
                          {req.status === 'approved'
                            ? 'Approved'
                            : req.status === 'rejected'
                              ? 'Rejected'
                              : 'Pending'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
