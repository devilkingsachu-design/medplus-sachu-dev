import { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Compass,
  Copy,
  Layers,
  Loader2,
  Timer,
} from 'lucide-react';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';

interface GoogleLoginGateProps {
  loading: boolean;
  errorMessage: string | null;
  onContinueWithGoogle: () => Promise<void>;
}

function GoogleGLogo() {
  return (
    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.74-2.48 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.04 21.17 7.19 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.03 14.04A7.18 7.18 0 0 1 4.65 12c0-.71.13-1.4.38-2.04V6.82H1.03A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.03 5.18l4-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.5-3.5C18.07 1.19 15.3 0 12 0 7.19 0 3.04 2.83 1.03 6.82l4 3.14c.98-2.94 3.73-5.21 6.97-5.21Z"
      />
    </svg>
  );
}

export function GoogleLoginGate({
  loading,
  errorMessage,
  onContinueWithGoogle,
}: GoogleLoginGateProps) {
  const [submitting, setSubmitting] = useState(false);
  const [domainCopied, setDomainCopied] = useState(false);
  const currentDomain = typeof window !== 'undefined' ? window.location.hostname : '';

  const handleCopyDomain = async () => {
    if (!currentDomain) return;
    try {
      await navigator.clipboard.writeText(currentDomain);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = currentDomain;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
      } finally {
        document.body.removeChild(textarea);
      }
    }
    setDomainCopied(true);
    window.setTimeout(() => setDomainCopied(false), 2000);
  };

  const handleClick = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onContinueWithGoogle();
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col items-center justify-center p-6">
        <div className="flex flex-col items-center gap-4 text-center">
          <Loader2 className="w-8 h-8 text-teal-700 animate-spin" aria-hidden="true" />
          <div className="space-y-1">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 font-display">
              MedPlus Sachu
            </h1>
            <p className="text-sm text-slate-600">
              Verifying your Google student session...
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-sm">
        {/* Left: Academic Platform Overview */}
        <div className="lg:col-span-7 bg-slate-900 text-white p-8 sm:p-10 flex flex-col justify-between space-y-8">
          <div className="space-y-4">
            <p className="text-xs font-medium text-teal-400">
              MBBS CBME Clinical Learning Platform
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight font-display leading-tight text-balance">
              MedPlus Sachu
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              Sign in with your Google account to unlock the complete Indian MBBS curriculum, interactive 3D anatomical dissection atlas, OSCE stations, Medical AI, and synced study tracking.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-6 border-t border-slate-800 text-xs text-slate-300">
            <div className="flex items-start gap-2.5">
              <Layers className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-white">Interactive 3D Atlas</div>
                <div className="text-slate-400 mt-0.5">
                  Multi-layer anatomy, vessels, nerves &amp; clinical correlations
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <BookOpen className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-white">19 MBBS Subjects</div>
                <div className="text-slate-400 mt-0.5">
                  Structured curriculum, image library &amp; PYQs
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Compass className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-white">OSCE &amp; Viva Hub</div>
                <div className="text-slate-400 mt-0.5">
                  Bedside stations, clinical skills &amp; self-assessment
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Timer className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-white">Cloud Study Tracker</div>
                <div className="text-slate-400 mt-0.5">
                  Subject-wise hours synced to your student profile
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Strict Google Sign-In Gate */}
        <div className="lg:col-span-5 p-8 sm:p-10 flex flex-col justify-center space-y-6">
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-slate-900 font-display tracking-tight">
              Student Sign In
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Access to MedPlus Sachu requires a verified Google account. Your MBBS year and study hours stay securely synced across desktop and mobile.
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs leading-relaxed break-words"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-2 min-w-0 flex-1">
                <div className="font-semibold text-rose-900">Authentication Error</div>
                <div className="font-mono text-[11px] break-all">{errorMessage}</div>
                {currentDomain && (
                  <div className="pt-2 border-t border-rose-200 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-rose-900">
                        Current Domain
                      </div>
                      <div className="font-mono text-[11px] text-rose-950 break-all">
                        {currentDomain}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyDomain()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-white hover:bg-rose-100 text-rose-900 border border-rose-300 transition-colors whitespace-nowrap shrink-0"
                    >
                      {domainCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Domain</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={handleClick}
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-3 px-5 py-3.5 rounded-xl text-sm font-semibold text-slate-900 bg-white hover:bg-slate-50 active:bg-slate-100 border border-slate-300 shadow-xs transition-colors whitespace-nowrap disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="w-5 h-5 text-teal-700 animate-spin shrink-0" />
                <span>Signing in with Google...</span>
              </>
            ) : (
              <>
                <GoogleGLogo />
                <span>Continue with Google</span>
              </>
            )}
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <p className="text-xs text-slate-500 leading-relaxed">
              Popups blocked on mobile browsers automatically switch to Google redirect sign-in.
            </p>
            <PWAInstallButton compact />
          </div>
        </div>
      </div>

      <footer className="w-full max-w-4xl mt-5 px-1 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
        <p className="leading-relaxed">
          MedPlus AI · For MBBS students only · Not affiliated with MedPlus Health Services Ltd.
        </p>
        <a
          href="/privacy.html"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-teal-700 hover:text-teal-800 underline underline-offset-4 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          Privacy Policy
        </a>
      </footer>

      <OfflineIndicator />
    </div>
  );
}
