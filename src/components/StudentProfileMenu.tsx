import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Clock,
  CreditCard,
  LogOut,
  Receipt,
  ShieldCheck,
} from 'lucide-react';
import {
  formatTotalHours,
  getSubscriptionBadgeLabel,
  isAdminUser,
  MBBS_YEARS,
  MbbsYear,
  resolveEffectivePlan,
  UserProfile,
} from '../services/studyFirebaseService';
import { extractStudentFirstName } from '../utils/userNameParser';

interface StudentProfileMenuProps {
  authLoading: boolean;
  userProfile: UserProfile | null;
  authError: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onUpdateMbbsYear: (year: MbbsYear) => Promise<void>;
  onOpenStudyTimer: () => void;
  onOpenUpgradePlans: () => void;
  onViewReceipt?: () => void;
}

function GoogleMarkIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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

function getInitials(name: string, email?: string): string {
  const cleanWords = name
    .trim()
    .split(/[\s._,/\\|()[\]-]+/)
    .filter((w) => w && !/\d/.test(w))
    .map((w) => w.replace(/[^a-zA-Z]/g, ''))
    .filter((w) => w.length >= 4);

  if (cleanWords.length >= 2) {
    return `${cleanWords[0][0]}${cleanWords[cleanWords.length - 1][0]}`.toUpperCase();
  }
  const first = extractStudentFirstName(name, email);
  return first.slice(0, 2).toUpperCase();
}

export function StudentProfileMenu({
  authLoading,
  userProfile,
  authError,
  onSignIn,
  onSignOut,
  onUpdateMbbsYear,
  onOpenStudyTimer,
  onOpenUpgradePlans,
  onViewReceipt,
}: StudentProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [savingYear, setSavingYear] = useState(false);
  const [yearSavedNotice, setYearSavedNotice] = useState(false);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setAvatarBroken(false);
  }, [userProfile?.photoURL]);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleSignInClick = async () => {
    if (signingIn) return;
    setSigningIn(true);
    try {
      await onSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  const handleYearChange = async (newYear: MbbsYear) => {
    setSavingYear(true);
    setYearSavedNotice(false);
    try {
      await onUpdateMbbsYear(newYear);
      setYearSavedNotice(true);
      setTimeout(() => setYearSavedNotice(false), 2200);
    } finally {
      setSavingYear(false);
    }
  };

  if (authLoading) {
    return (
      <div
        className="h-9 w-28 rounded-lg bg-slate-100 border border-slate-200 animate-pulse shrink-0"
        aria-label="Checking student session"
      />
    );
  }

  if (!userProfile) {
    return (
      <div className="relative flex items-center shrink-0">
        <button
          type="button"
          onClick={handleSignInClick}
          disabled={signingIn}
          title={authError || 'Sign in with Google'}
          className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          <GoogleMarkIcon />
          <span className="hidden sm:inline">
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </span>
          <span className="sm:hidden">{signingIn ? '...' : 'Sign in'}</span>
        </button>
      </div>
    );
  }

  const showAvatarImg = Boolean(userProfile.photoURL) && !avatarBroken;
  const effectivePlan = resolveEffectivePlan(userProfile);
  const subscriptionBadge = getSubscriptionBadgeLabel(userProfile);
  const isAdmin = isAdminUser(userProfile);
  const studentFirstName = extractStudentFirstName(userProfile.name, userProfile.email);

  return (
    <div className="relative flex items-center gap-2 shrink-0" ref={menuRef}>
      {/* Subscription Status Badge (Header) */}
      <span
        className={`hidden xl:inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold border whitespace-nowrap shrink-0 tabular-nums ${
          isAdmin
            ? 'bg-teal-50 text-teal-800 border-teal-200'
            : effectivePlan === 'free_trial'
              ? 'bg-amber-50 text-amber-800 border-amber-200'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
        }`}
      >
        {subscriptionBadge}
      </span>

      {/* Upgrade / Plans CTA for students */}
      {!isAdmin && (
        <button
          type="button"
          onClick={onOpenUpgradePlans}
          className="hidden sm:inline-flex items-center px-2.5 py-1.5 rounded-lg text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 transition-colors whitespace-nowrap shrink-0"
        >
          Upgrade / Plans
        </button>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        title={userProfile.name}
        className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
      >
        {showAvatarImg ? (
          <img
            src={userProfile.photoURL}
            alt={studentFirstName}
            referrerPolicy="no-referrer"
            onError={() => setAvatarBroken(true)}
            className="w-6 h-6 rounded-full object-cover border border-slate-200 shrink-0"
          />
        ) : (
          <span className="w-6 h-6 rounded-full bg-teal-700 text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
            {getInitials(userProfile.name, userProfile.email)}
          </span>
        )}
        <span className="hidden sm:inline text-xs font-semibold text-slate-900 max-w-[110px] truncate">
          Hi, {studentFirstName}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-2 w-76 max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-xl shadow-lg p-4 z-50 space-y-3.5"
        >
          <div className="flex items-center gap-3 pb-3 border-b border-slate-200">
            {showAvatarImg ? (
              <img
                src={userProfile.photoURL}
                alt={studentFirstName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarBroken(true)}
                className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <span className="w-10 h-10 rounded-full bg-teal-700 text-white text-sm font-semibold flex items-center justify-center shrink-0">
                {getInitials(userProfile.name, userProfile.email)}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 truncate">
                Hi, {studentFirstName}
              </p>
              {userProfile.name.trim() &&
                userProfile.name.trim().toLowerCase() !== studentFirstName.toLowerCase() && (
                  <p className="text-[11px] text-slate-500 truncate">{userProfile.name}</p>
                )}
              <p className="text-xs text-slate-500 truncate">{userProfile.email}</p>
              <div className="flex items-center gap-1.5 text-xs text-slate-600 mt-0.5">
                {isAdmin && (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                    <span className="font-semibold text-teal-700">Admin</span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <span className="tabular-nums">
                  {formatTotalHours(userProfile.totalStudySeconds)} hrs logged
                </span>
              </div>
            </div>
          </div>

          {/* Plan Status Summary inside Profile Menu */}
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 tabular-nums">
                {subscriptionBadge}
              </div>
              {!isAdmin && (effectivePlan === 'monthly' || effectivePlan === 'yearly') && (
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {effectivePlan === 'monthly' ? 'Monthly Plan (30 Days)' : 'Yearly Plan (365 Days)'}
                  {' · '}
                  {userProfile.grantType === 'admin_free' ? 'Admin Free (₹0)' : 'Paid'}
                </div>
              )}
            </div>
            {!isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenUpgradePlans();
                }}
                className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
              >
                Upgrade / Plans
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="header-mbbs-year"
                className="text-xs font-medium text-slate-700"
              >
                MBBS Year
              </label>
              {savingYear && <span className="text-xs text-slate-500">Saving...</span>}
              {!savingYear && yearSavedNotice && (
                <span className="text-xs font-medium text-teal-700">Updated</span>
              )}
            </div>
            <select
              id="header-mbbs-year"
              value={userProfile.mbbsYear}
              disabled={savingYear}
              onChange={(e) => void handleYearChange(e.target.value as MbbsYear)}
              className="w-full px-3 py-2 text-xs font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            >
              {MBBS_YEARS.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div className="pt-2 border-t border-slate-200 flex flex-col gap-1.5">
            {!isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenUpgradePlans();
                }}
                className="w-full inline-flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <CreditCard className="w-3.5 h-3.5 text-teal-700" />
                  Upgrade / Plans
                </span>
                <span className="text-slate-400">↗</span>
              </button>
            )}
            {(effectivePlan === 'yearly' || effectivePlan === 'monthly') &&
              onViewReceipt && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onViewReceipt();
                }}
                className="w-full inline-flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Receipt className="w-3.5 h-3.5 text-teal-700" />
                  {effectivePlan === 'monthly'
                    ? 'View Monthly Billing Receipt'
                    : 'View Yearly Billing Receipt'}
                </span>
                <span className="text-slate-400">↗</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenStudyTimer();
              }}
              className="w-full inline-flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-teal-700" />
                Open Study Timer
              </span>
              <span className="text-slate-400">↗</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                setOpen(false);
                await onSignOut();
              }}
              className="w-full inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
