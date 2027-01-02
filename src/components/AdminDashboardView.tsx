import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Gift,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  DeveloperChatThreadSummary,
  FIRESTORE_CHAT_RULES_SNIPPET,
  subscribeAllDeveloperChats,
} from '../services/developerChatService';
import {
  DEVELOPER_UPI_ID,
  subscribeUpiSupportPayments,
  UpiPaymentLogRecord,
} from '../services/upiSupportService';
import { AdminStudentChatInbox } from './AdminStudentChatInbox';
import {
  approvePaymentRequest,
  fetchAdminDashboardData,
  formatActiveDurationHMS,
  formatDateDDMMMYYYY,
  formatDateDDMMYYYY,
  formatDurationHuman,
  formatLastSeenRelative,
  formatTotalHours,
  getDaysRemaining,
  getLocalDateKey,
  GrantType,
  grantUserSubscriptionPlan,
  hasActiveAccess,
  isAdminUser,
  PaymentRequestRecord,
  rejectPaymentRequest,
  resolveEffectivePlan,
  revokeUserSubscription,
  STUDY_SUBJECTS,
  StudySessionRecord,
  subscribeAdminPaymentRequests,
  subscribeAdminSessions,
  subscribeAdminUsers,
  SubscriptionPlanId,
  UserProfile,
} from '../services/studyFirebaseService';

interface AdminDashboardViewProps {
  userProfile: UserProfile;
}

export function AdminDashboardView({ userProfile }: AdminDashboardViewProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [sessions, setSessions] = useState<StudySessionRecord[]>([]);
  const [paymentRequests, setPaymentRequests] = useState<PaymentRequestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [busyPaymentId, setBusyPaymentId] = useState<string | null>(null);
  const [busyUserGrantId, setBusyUserGrantId] = useState<string | null>(null);
  const [confirmRevokeUser, setConfirmRevokeUser] = useState<UserProfile | null>(null);
  const [userSortMode, setUserSortMode] = useState<'newest' | 'oldest' | 'study' | 'active'>('newest');
  const [userSearchQuery, setUserSearchQuery] = useState<string>('');
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [adminTab, setAdminTab] = useState<'overview' | 'chat' | 'payments'>('overview');
  const [chatThreads, setChatThreads] = useState<DeveloperChatThreadSummary[]>([]);
  const [chatLoading, setChatLoading] = useState<boolean>(true);
  const [chatError, setChatError] = useState<string | null>(null);
  const [upiPayments, setUpiPayments] = useState<UpiPaymentLogRecord[]>([]);
  const [upiLoading, setUpiLoading] = useState<boolean>(true);
  const [upiError, setUpiError] = useState<string | null>(null);
  const [copiedRules, setCopiedRules] = useState<boolean>(false);

  // Tracks each user's last server-reported active seconds, isOnline, & lastVisitedAtMs alongside local clock time
  // so online users smoothly increment +1s per second without drift or backward jumps on 20s Firestore heartbeats.
  const activeSyncMapRef = useRef<
    Record<
      string,
      { serverSeconds: number; lastVisitedAtMs: number; isOnline: boolean; syncedAtLocalMs: number }
    >
  >({});

  const syncUserClockAnchors = useCallback((incomingUsers: UserProfile[]) => {
    const syncTime = Date.now();
    const map = activeSyncMapRef.current;
    for (const u of incomingUsers) {
      const prev = map[u.uid];
      if (
        !prev ||
        prev.serverSeconds !== u.totalActiveSeconds ||
        prev.lastVisitedAtMs !== u.lastVisitedAtMs ||
        prev.isOnline !== u.isOnline
      ) {
        map[u.uid] = {
          serverSeconds: u.totalActiveSeconds,
          lastVisitedAtMs: u.lastVisitedAtMs,
          isOnline: u.isOnline,
          syncedAtLocalMs: syncTime,
        };
      }
    }
  }, []);

  const isAdmin = isAdminUser(userProfile);

  const loadData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminDashboardData();
      syncUserClockAnchors(data.users);
      setUsers(data.users);
      setSessions(data.sessions);
      setPaymentRequests(data.paymentRequests);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load admin analytics from Firestore.'
      );
    } finally {
      setLoading(false);
    }
  }, [isAdmin, syncUserClockAnchors]);

  // Real-time Firestore onSnapshot listeners for users, study sessions, and payment requests
  useEffect(() => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);

    let usersLoaded = false;
    let sessionsLoaded = false;
    let paymentsLoaded = false;
    const maybeClearLoading = () => {
      if (usersLoaded && sessionsLoaded && paymentsLoaded) {
        setLoading(false);
      }
    };

    const unsubUsers = subscribeAdminUsers(
      (liveUsers) => {
        syncUserClockAnchors(liveUsers);
        setUsers(liveUsers);
        usersLoaded = true;
        maybeClearLoading();
      },
      (err) => {
        setError(err.message);
        usersLoaded = true;
        maybeClearLoading();
      }
    );

    const unsubSessions = subscribeAdminSessions(
      (liveSessions) => {
        setSessions(liveSessions);
        sessionsLoaded = true;
        maybeClearLoading();
      },
      (err) => {
        setError((prev) => prev || err.message);
        sessionsLoaded = true;
        maybeClearLoading();
      }
    );

    const unsubPayments = subscribeAdminPaymentRequests(
      (livePayments) => {
        setPaymentRequests(livePayments);
        paymentsLoaded = true;
        maybeClearLoading();
      },
      (err) => {
        setError((prev) => prev || err.message);
        paymentsLoaded = true;
        maybeClearLoading();
      }
    );

    return () => {
      unsubUsers();
      unsubSessions();
      unsubPayments();
    };
  }, [isAdmin, syncUserClockAnchors]);

  // Real-time Firestore listener for all two-way student developer chats
  useEffect(() => {
    if (!isAdmin) return;
    setChatLoading(true);
    setChatError(null);
    const unsubChats = subscribeAllDeveloperChats(
      (list) => {
        setChatThreads(list);
        setChatLoading(false);
      },
      (err) => {
        setChatError(err.message);
        setChatLoading(false);
      }
    );
    return () => unsubChats();
  }, [isAdmin]);

  // Real-time Firestore listener for student-submitted UPI support payments (upi_payments)
  useEffect(() => {
    if (!isAdmin) return;
    setUpiLoading(true);
    setUpiError(null);
    const unsubUpi = subscribeUpiSupportPayments(
      (list) => {
        setUpiPayments(list);
        setUpiLoading(false);
      },
      (err) => {
        setUpiError(err.message);
        setUpiLoading(false);
      }
    );
    return () => unsubUpi();
  }, [isAdmin]);

  const totalUnreadChats = useMemo(
    () => chatThreads.reduce((sum, t) => sum + t.unreadForAdmin, 0),
    [chatThreads]
  );

  const totalUpiLoggedAmount = useMemo(
    () => upiPayments.reduce((sum, p) => sum + (p.amount || 0), 0),
    [upiPayments]
  );

  // 1-second UI ticker for live "Online now" badge window and smooth Xh Ym Zs active counter
  useEffect(() => {
    if (!isAdmin) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isAdmin]);

  const todayKey = getLocalDateKey();

  const stats = useMemo(() => {
    const totalStudents = users.length;
    const totalCombinedSeconds = users.reduce(
      (sum, u) => sum + (u.totalStudySeconds || 0),
      0
    );
    const todaySessions = sessions.filter((s) => s.date === todayKey);
    const activeStudentsToday = new Set(todaySessions.map((s) => s.userId)).size;
    return {
      totalStudents,
      totalCombinedSeconds,
      activeSessionsToday: todaySessions.length,
      activeStudentsToday,
    };
  }, [users, sessions, todayKey]);

  const pendingPayments = useMemo(
    () => paymentRequests.filter((r) => r.status === 'pending'),
    [paymentRequests]
  );

  const filteredSessions = useMemo(() => {
    if (subjectFilter === 'ALL') return sessions;
    return sessions.filter((s) => s.subject === subjectFilter);
  }, [sessions, subjectFilter]);

  const isUserOnline = useCallback(
    (u: UserProfile): boolean =>
      u.isOnline === true &&
      u.lastVisitedAtMs > 0 &&
      nowMs - u.lastVisitedAtMs <= 35_000,
    [nowMs]
  );

  const onlineUsersCount = useMemo(
    () =>
      users.filter(
        (u) =>
          u.isOnline === true &&
          u.lastVisitedAtMs > 0 &&
          nowMs - u.lastVisitedAtMs <= 35_000
      ).length,
    [users, nowMs]
  );

  const getDisplayedActiveSeconds = (u: UserProfile): number => {
    if (!isUserOnline(u)) {
      return u.totalActiveSeconds || 0;
    }
    const anchor = activeSyncMapRef.current[u.uid];
    const baseSeconds = anchor ? anchor.serverSeconds : u.totalActiveSeconds || 0;
    const syncedAt = anchor ? anchor.syncedAtLocalMs : nowMs;
    const elapsedSec = Math.max(0, Math.min(35, Math.floor((nowMs - syncedAt) / 1000)));
    return baseSeconds + elapsedSec;
  };

  const sortedUsers = useMemo(() => {
    const q = userSearchQuery.trim().toLowerCase();
    const list = q
      ? users.filter(
          (u) =>
            u.name.toLowerCase().includes(q) ||
            u.email.toLowerCase().includes(q) ||
            u.mbbsYear.toLowerCase().includes(q)
        )
      : [...users];

    if (userSortMode === 'newest') {
      list.sort(
        (a, b) =>
          (b.createdAtMs || 0) - (a.createdAtMs || 0) ||
          (b.lastVisitedAtMs || 0) - (a.lastVisitedAtMs || 0)
      );
    } else if (userSortMode === 'oldest') {
      list.sort(
        (a, b) =>
          (a.createdAtMs || 0) - (b.createdAtMs || 0) ||
          (a.lastVisitedAtMs || 0) - (b.lastVisitedAtMs || 0)
      );
    } else if (userSortMode === 'active') {
      list.sort(
        (a, b) =>
          (b.totalActiveSeconds || 0) - (a.totalActiveSeconds || 0) ||
          (b.lastVisitedAtMs || 0) - (a.lastVisitedAtMs || 0)
      );
    } else {
      list.sort(
        (a, b) =>
          (b.totalStudySeconds || 0) - (a.totalStudySeconds || 0) ||
          (b.totalActiveSeconds || 0) - (a.totalActiveSeconds || 0)
      );
    }
    return list;
  }, [users, userSortMode, userSearchQuery]);

  // Strict client-side defense-in-depth gate
  if (!isAdmin) {
    return null;
  }

  const handleApprovePayment = async (req: PaymentRequestRecord) => {
    setBusyPaymentId(req.id);
    setActionNotice(null);
    try {
      const newExpiryMs = await approvePaymentRequest(req);
      setPaymentRequests((prev) =>
        prev.map((item) =>
          item.id === req.id ? { ...item, status: 'approved' } : item
        )
      );
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === req.userId
            ? {
                ...u,
                plan: req.plan,
                subscriptionType: req.plan,
                subscriptionPlan: req.plan,
                subscriptionStatus: 'active',
                isSubscribed: true,
                grantType: 'paid',
                showWelcomeReceipt: true,
                grantedAtMs: Date.now(),
                subscriptionEndsAtMs: newExpiryMs,
              }
            : u
        )
      );
      setActionNotice({
        type: 'success',
        text: `Approved ${req.plan === 'yearly' ? '₹299 Yearly' : '₹39 Monthly'} for ${req.userName} (active until ${formatDateDDMMYYYY(newExpiryMs)}).`,
      });
    } catch (err) {
      setActionNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to approve payment request.',
      });
    } finally {
      setBusyPaymentId(null);
    }
  };

  const handleRejectPayment = async (req: PaymentRequestRecord) => {
    setBusyPaymentId(req.id);
    setActionNotice(null);
    try {
      await rejectPaymentRequest(req.id);
      setPaymentRequests((prev) =>
        prev.map((item) =>
          item.id === req.id ? { ...item, status: 'rejected' } : item
        )
      );
      setActionNotice({
        type: 'success',
        text: `Marked payment request (UTR ${req.utrNumber}) from ${req.userName} as rejected.`,
      });
    } catch (err) {
      setActionNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to reject payment request.',
      });
    } finally {
      setBusyPaymentId(null);
    }
  };

  const handleManualGrant = async (
    student: UserProfile,
    plan: SubscriptionPlanId,
    grantType: GrantType = 'paid'
  ) => {
    setBusyUserGrantId(student.uid);
    setActionNotice(null);
    try {
      const newExpiryMs = await grantUserSubscriptionPlan(student.uid, plan, grantType);
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === student.uid
            ? {
                ...u,
                plan,
                subscriptionType: plan,
                subscriptionPlan: plan,
                subscriptionStatus: 'active',
                isSubscribed: true,
                grantType,
                showWelcomeReceipt: true,
                grantedAtMs: Date.now(),
                subscriptionEndsAtMs: newExpiryMs,
              }
            : u
        )
      );
      const grantSummary =
        plan === 'yearly'
          ? grantType === 'admin_free'
            ? 'Free Yearly Access (₹0 · 365 Days)'
            : 'Paid Yearly (₹299 · 365 Days)'
          : grantType === 'admin_free'
            ? 'Free Monthly Access (₹0 · 30 Days)'
            : 'Paid Monthly (₹39 · 30 Days)';
      setActionNotice({
        type: 'success',
        text: `Granted ${grantSummary} to ${student.name} (active until ${formatDateDDMMYYYY(newExpiryMs)}). Celebration receipt queued.`,
      });
    } catch (err) {
      setActionNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to extend student subscription.',
      });
    } finally {
      setBusyUserGrantId(null);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!confirmRevokeUser) return;
    const student = confirmRevokeUser;
    setBusyUserGrantId(student.uid);
    setActionNotice(null);
    try {
      await revokeUserSubscription(student.uid);
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === student.uid
            ? {
                ...u,
                plan: 'free',
                subscriptionType: null,
                subscriptionPlan: 'free',
                subscriptionStatus: 'expired',
                isSubscribed: false,
                grantType: undefined,
                showWelcomeReceipt: false,
                grantedAtMs: 0,
                trialEndsAtMs: 0,
                subscriptionEndsAtMs: 0,
              }
            : u
        )
      );
      setConfirmRevokeUser(null);
      setActionNotice({
        type: 'success',
        text: `Revoked active plan for ${student.name} (${student.email || student.uid}). Account reset to Free / Expired.`,
      });
    } catch (err) {
      setActionNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to revoke student subscription.',
      });
    } finally {
      setBusyUserGrantId(null);
    }
  };

  const formatUserPlanText = (u: UserProfile) => {
    if (u.role === 'admin') {
      return 'Admin · Lifetime';
    }
    const effectivePlan = resolveEffectivePlan(u);
    if (!hasActiveAccess(u)) {
      return effectivePlan === 'free' ? 'Free (Revoked)' : 'Expired';
    }
    const days = getDaysRemaining(u.subscriptionEndsAtMs);
    const planLabel =
      effectivePlan === 'yearly'
        ? u.grantType === 'admin_free'
          ? 'Yearly (Admin ₹0)'
          : 'Yearly (Paid ₹299)'
        : effectivePlan === 'monthly'
          ? u.grantType === 'admin_free'
            ? 'Monthly (Admin ₹0)'
            : 'Monthly (Paid ₹39)'
          : 'Free Trial';
    return `${planLabel} · ${days}d left`;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Admin Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700">
            <ShieldCheck className="w-4 h-4" />
            <span>Administrator Console</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 font-display tracking-tight">
            Admin Dashboard
          </h1>
          <p className="text-sm text-slate-600">
            Live student study activity, cumulative hours leaderboard, and UPI subscription approvals across MedPlus Sachu.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-900 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Refreshing...' : 'Refresh Data'}</span>
        </button>
      </div>

      {/* Admin View Tabs: Overview & Approvals | Student Chat | Payments */}
      <div
        role="tablist"
        aria-label="Admin Dashboard sections"
        className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl"
      >
        <button
          type="button"
          role="tab"
          aria-selected={adminTab === 'overview'}
          onClick={() => setAdminTab('overview')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            adminTab === 'overview'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Overview &amp; Approvals
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={adminTab === 'chat'}
          onClick={() => setAdminTab('chat')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            adminTab === 'chat'
              ? 'bg-teal-700 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Student Chat</span>
          {totalUnreadChats > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                adminTab === 'chat'
                  ? 'bg-white text-teal-800'
                  : 'bg-emerald-600 text-white'
              }`}
            >
              {totalUnreadChats}
            </span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={adminTab === 'payments'}
          onClick={() => setAdminTab('payments')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            adminTab === 'payments'
              ? 'bg-teal-700 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5" />
          <span>Payments</span>
          {upiPayments.length > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                adminTab === 'payments'
                  ? 'bg-white text-teal-800'
                  : 'bg-slate-900 text-white'
              }`}
            >
              {upiPayments.length}
            </span>
          )}
        </button>
      </div>

      {adminTab === 'chat' && (
        <AdminStudentChatInbox
          threads={chatThreads}
          loading={chatLoading}
          error={chatError}
        />
      )}

      {adminTab === 'payments' && (
        <section
          aria-label="UPI Support Payments Log"
          className="space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
              <div className="text-xs font-medium text-slate-500">
                Total UTR Submissions
              </div>
              <div className="text-3xl font-bold text-slate-900 font-mono tabular-nums">
                {upiLoading ? '—' : upiPayments.length}
              </div>
              <div className="text-xs text-slate-500">
                Direct payments logged to {DEVELOPER_UPI_ID}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
              <div className="text-xs font-medium text-slate-500">
                Total Logged Support Amount
              </div>
              <div className="text-3xl font-bold text-teal-700 font-mono tabular-nums">
                {upiLoading ? '—' : `₹${totalUpiLoggedAmount.toLocaleString('en-IN')}`}
              </div>
              <div className="text-xs text-slate-500">
                Verify UTR numbers in your GPay / PhonePe statement
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 font-display">
                UPI Support Payments (upi_payments)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live list of student-submitted 12-digit UTR references for {DEVELOPER_UPI_ID}
              </p>
            </div>

            {upiError && (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold break-words">{upiError}</p>
                  {upiError.includes('Firestore Security Rules') && (
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(FIRESTORE_CHAT_RULES_SNIPPET).then(() => {
                          setCopiedRules(true);
                          window.setTimeout(() => setCopiedRules(false), 1800);
                        });
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100 cursor-pointer"
                    >
                      {copiedRules ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedRules ? 'Copied Rules' : 'Copy Firestore Rules'}</span>
                    </button>
                  )}
                </div>
                {upiError.includes('Firestore Security Rules') && (
                  <pre className="p-2.5 rounded-lg bg-white/90 border border-amber-200 text-[11px] leading-relaxed text-slate-800 overflow-x-auto whitespace-pre-wrap">
                    {FIRESTORE_CHAT_RULES_SNIPPET}
                  </pre>
                )}
              </div>
            )}

            {upiLoading ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : upiPayments.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                No UPI support UTR submissions logged yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-2.5 pr-4">Student</th>
                      <th className="py-2.5 pr-4">Email</th>
                      <th className="py-2.5 pr-4">Plan</th>
                      <th className="py-2.5 pr-4">Amount</th>
                      <th className="py-2.5 pr-4">UTR Number</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 text-right">Submitted</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {upiPayments.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="py-3 pr-4 font-semibold text-slate-900 whitespace-nowrap">
                          {p.studentName}
                        </td>
                        <td className="py-3 pr-4 text-xs text-slate-600">
                          {p.studentEmail || '—'}
                        </td>
                        <td className="py-3 pr-4 text-xs font-semibold text-slate-800 whitespace-nowrap">
                          {p.plan === 'yearly' ? 'Annual · 365d' : 'Monthly · 30d'}
                        </td>
                        <td className="py-3 pr-4 font-mono font-bold text-teal-700 tabular-nums whitespace-nowrap">
                          ₹{p.amount}
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs text-slate-900 tabular-nums whitespace-nowrap">
                          {p.utr}
                        </td>
                        <td className="py-3 pr-4 text-xs font-semibold text-emerald-700 whitespace-nowrap">
                          {p.status === 'auto_activated' ? 'Auto-Activated' : 'Logged'}
                        </td>
                        <td className="py-3 text-right text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
                          {p.createdAtMs > 0
                            ? `${formatDateDDMMYYYY(p.createdAtMs)} ${new Date(
                                p.createdAtMs
                              ).toLocaleTimeString('en-IN', {
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: true,
                              })}`
                            : 'Just now'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {adminTab === 'overview' && (
        <div className="space-y-8">
      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 break-words">
          {error}
        </div>
      )}

      {actionNotice && (
        <div
          role="status"
          className={`flex items-center gap-2 p-4 rounded-xl text-xs font-medium border ${
            actionNotice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {actionNotice.type === 'success' && (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{actionNotice.text}</span>
        </div>
      )}

      {/* 3 Summary Stat Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <div className="text-xs font-medium text-slate-500">
            Total Registered Students
          </div>
          <div className="text-3xl font-bold text-slate-900 font-mono tabular-nums">
            {loading ? '—' : stats.totalStudents}
          </div>
          <div className="text-xs text-slate-500">
            Verified Google accounts in MedPlus Sachu
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <div className="text-xs font-medium text-slate-500">
            Total Combined Study Hours
          </div>
          <div className="text-3xl font-bold text-teal-700 font-mono tabular-nums">
            {loading ? '—' : `${formatTotalHours(stats.totalCombinedSeconds)} hrs`}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {loading ? 'Calculating...' : `${formatDurationHuman(stats.totalCombinedSeconds)} total across all cohorts`}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <div className="text-xs font-medium text-slate-500">
            Active Sessions Today
          </div>
          <div className="text-3xl font-bold text-slate-900 font-mono tabular-nums">
            {loading ? '—' : stats.activeSessionsToday}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {loading
              ? 'Loading...'
              : `${stats.activeStudentsToday} student${stats.activeStudentsToday === 1 ? '' : 's'} active on ${todayKey}`}
          </div>
        </div>
      </div>

      {/* Subscriptions & Payment Approvals */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900 font-display">
              Subscriptions &amp; Payment Approvals
            </h2>
            <p className="text-xs text-slate-500">
              Verify student UPI UTR submissions and grant Monthly (₹39 / 30d) or Yearly (₹299 / 365d) Pro access
            </p>
          </div>
          <span className="text-xs font-semibold text-amber-800 font-mono tabular-nums">
            {pendingPayments.length} pending approval{pendingPayments.length === 1 ? '' : 's'}
          </span>
        </div>

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2].map((i) => (
              <div key={i} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : pendingPayments.length === 0 ? (
          <p className="text-sm text-slate-500 py-5">
            No pending UPI payment verification requests right now.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-4">Student</th>
                  <th className="py-2.5 pr-4">Email</th>
                  <th className="py-2.5 pr-4">Selected Plan</th>
                  <th className="py-2.5 pr-4">UTR Number</th>
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {pendingPayments.map((req) => {
                  const isBusy = busyPaymentId === req.id;
                  return (
                    <tr key={req.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 font-semibold text-slate-900">
                        {req.userName}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600">
                        {req.userEmail || '—'}
                      </td>
                      <td className="py-3 pr-4 text-xs font-semibold text-slate-900 tabular-nums">
                        {req.plan === 'yearly'
                          ? 'Yearly · ₹299 (365d)'
                          : 'Monthly · ₹39 (30d)'}
                      </td>
                      <td className="py-3 pr-4 text-xs font-mono tabular-nums text-slate-800">
                        {req.utrNumber}
                      </td>
                      <td className="py-3 pr-4 text-xs font-mono tabular-nums text-slate-500">
                        {req.createdAtMs > 0
                          ? formatDateDDMMYYYY(req.createdAtMs)
                          : 'Just now'}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleApprovePayment(req)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{isBusy ? 'Saving...' : 'Approve'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRejectPayment(req)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Student Leaderboard & Subscription Control Table */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 font-display">
              Student Leaderboard
            </h2>
            <p className="text-xs text-slate-500">
              {userSortMode === 'newest'
                ? 'Sorted by newest joined accounts first with active app time, plan status, and quick Pro controls'
                : userSortMode === 'oldest'
                  ? 'Sorted by oldest joined accounts first with active app time, plan status, and quick Pro controls'
                  : userSortMode === 'active'
                    ? 'Ranked by most active app time with live last-seen status and plan controls'
                    : 'Ranked by total logged study hours descending with active app time, plan status, and quick Pro controls'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={userSearchQuery}
                onChange={(e) => setUserSearchQuery(e.target.value)}
                placeholder="Search student or email..."
                aria-label="Search students by name or email"
                className="pl-8 pr-3 py-1.5 w-48 sm:w-56 text-xs text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700 focus:bg-white"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <label
                htmlFor="admin-user-sort"
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 whitespace-nowrap"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
                <span className="hidden sm:inline">Sort</span>
              </label>
              <select
                id="admin-user-sort"
                value={userSortMode}
                onChange={(e) =>
                  setUserSortMode(
                    e.target.value as 'newest' | 'oldest' | 'study' | 'active'
                  )
                }
                aria-label="Sort student list"
                className="px-2.5 py-1.5 text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              >
                <option value="newest">Joined: Newest First</option>
                <option value="oldest">Joined: Oldest First</option>
                <option value="study">Most Study Hours</option>
                <option value="active">Most Active Time</option>
              </select>
            </div>

            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {onlineUsersCount > 0 && (
                <span className="text-emerald-700 font-semibold mr-2">
                  {onlineUsersCount} online ·
                </span>
              )}
              {sortedUsers.length} account{sortedUsers.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : sortedUsers.length === 0 ? (
          <p className="text-sm text-slate-500 py-6">
            {userSearchQuery.trim()
              ? `No student accounts matching "${userSearchQuery.trim()}".`
              : 'No registered student profiles found yet.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-4 w-12">Rank</th>
                  <th className="py-2.5 pr-4">Profile &amp; Active Time</th>
                  <th className="py-2.5 pr-4">MBBS Year</th>
                  <th className="py-2.5 pr-4">Plan &amp; Remaining</th>
                  <th className="py-2.5 pr-4 text-right">Total Study Hours</th>
                  <th className="py-2.5 text-right">Grant Access</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {sortedUsers.map((u, idx) => {
                  const isBusyUser = busyUserGrantId === u.uid;
                  const active = hasActiveAccess(u, nowMs);
                  const onlineNow = isUserOnline(u);
                  const liveActiveSeconds = getDisplayedActiveSeconds(u);
                  return (
                    <tr key={u.uid} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 text-xs font-mono tabular-nums text-slate-500 align-top">
                        #{idx + 1}
                      </td>
                      <td className="py-3 pr-4 align-top">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900">
                            {u.name}
                          </span>
                          {u.role === 'admin' && (
                            <span className="text-xs font-medium text-teal-700">
                              · Admin
                            </span>
                          )}
                          <span
                            title="Total active app usage time"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-mono font-semibold tabular-nums whitespace-nowrap"
                          >
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>{formatActiveDurationHMS(liveActiveSeconds)}</span>
                          </span>
                          {onlineNow && (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold whitespace-nowrap">
                              <span
                                aria-hidden="true"
                                className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.9)] animate-pulse"
                              />
                              <span>Online now</span>
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                          <span>{u.email || '—'}</span>
                          <span>·</span>
                          <span
                            className={`tabular-nums ${
                              onlineNow ? 'text-emerald-700 font-medium' : 'text-slate-600'
                            }`}
                          >
                            {onlineNow ? 'Active in app' : formatLastSeenRelative(u.lastVisitedAtMs, nowMs)}
                          </span>
                          <span
                            title={
                              u.createdAtMs > 0
                                ? `Joined on ${formatDateDDMMMYYYY(u.createdAtMs)}`
                                : 'Legacy account without a join timestamp'
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-medium tabular-nums whitespace-nowrap"
                          >
                            <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>
                              Joined:{' '}
                              {u.createdAtMs > 0 ? formatDateDDMMMYYYY(u.createdAtMs) : 'Legacy'}
                            </span>
                          </span>
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-700 align-top">
                        {u.mbbsYear}
                      </td>
                      <td
                        className={`py-3 pr-4 text-xs font-semibold tabular-nums whitespace-nowrap align-top ${
                          u.role === 'admin'
                            ? 'text-teal-700'
                            : active
                              ? 'text-slate-800'
                              : 'text-rose-700'
                        }`}
                      >
                        {formatUserPlanText(u)}
                      </td>
                      <td className="py-3 pr-4 text-right text-xs font-semibold text-slate-900 font-mono tabular-nums align-top">
                        {formatTotalHours(u.totalStudySeconds)} hrs
                      </td>
                      <td className="py-3 text-right align-top">
                        {u.role === 'admin' ? (
                          <span className="text-xs text-slate-400">Unlimited</span>
                        ) : (
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5 max-w-md">
                            <button
                              type="button"
                              disabled={isBusyUser}
                              onClick={() => void handleManualGrant(u, 'monthly', 'paid')}
                              title="Grant Paid Monthly ₹39 (30 Days · ₹33.05 + ₹5.95 GST receipt)"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors whitespace-nowrap disabled:opacity-60"
                            >
                              <CreditCard className="w-3 h-3 shrink-0" />
                              <span>Paid Monthly (₹39)</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusyUser}
                              onClick={() => void handleManualGrant(u, 'monthly', 'admin_free')}
                              title="Grant Free Monthly Access ₹0 (30 Days · ₹0 complimentary receipt)"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-md transition-colors whitespace-nowrap disabled:opacity-60"
                            >
                              <Gift className="w-3 h-3 shrink-0" />
                              <span>Free Monthly Access (₹0)</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusyUser}
                              onClick={() => void handleManualGrant(u, 'yearly', 'paid')}
                              title="Grant Paid Yearly ₹299 (365 Days · ₹253.39 + ₹45.61 GST receipt)"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md transition-colors whitespace-nowrap disabled:opacity-60"
                            >
                              <CreditCard className="w-3 h-3 shrink-0" />
                              <span>Paid Yearly (₹299)</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusyUser}
                              onClick={() => void handleManualGrant(u, 'yearly', 'admin_free')}
                              title="Grant Free Yearly Access ₹0 (365 Days · ₹0 complimentary receipt)"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-md transition-colors whitespace-nowrap disabled:opacity-60"
                            >
                              <Gift className="w-3 h-3 shrink-0" />
                              <span>Free Yearly Access (₹0)</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusyUser}
                              onClick={() => setConfirmRevokeUser(u)}
                              className="px-2.5 py-1 text-[11px] font-semibold text-white bg-rose-600 hover:bg-rose-700 border border-rose-700 rounded-md transition-colors whitespace-nowrap disabled:opacity-60"
                            >
                              Revoke Plan
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recent Study Sessions Table with Subject Filter */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 font-display">
              Recent Study Sessions
            </h2>
            <p className="text-xs text-slate-500">
              Latest logged study blocks across all MBBS subjects
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="admin-subject-filter"
              className="text-xs font-medium text-slate-600 whitespace-nowrap"
            >
              Filter Subject
            </label>
            <select
              id="admin-subject-filter"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
            >
              <option value="ALL">All Subjects</option>
              {STUDY_SUBJECTS.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filteredSessions.length === 0 ? (
          <p className="text-sm text-slate-500 py-6">
            {subjectFilter === 'ALL'
              ? 'No study sessions have been logged yet.'
              : `No study sessions logged for ${subjectFilter} yet.`}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-4">Student</th>
                  <th className="py-2.5 pr-4">Subject</th>
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4">Logged At</th>
                  <th className="py-2.5 text-right">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredSessions.map((session) => (
                  <tr key={session.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-4 font-medium text-slate-900">
                      {session.userName}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-700">
                      {session.subject}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-600 font-mono tabular-nums">
                      {session.date || '—'}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-500 font-mono tabular-nums">
                      {session.createdAtMs > 0
                        ? new Date(session.createdAtMs).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '—'}
                    </td>
                    <td className="py-2.5 text-right text-xs font-semibold text-slate-900 font-mono tabular-nums">
                      {formatDurationHuman(session.durationSeconds)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Confirmation Modal for Revoking Subscription */}
      {confirmRevokeUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="revoke-plan-dialog-title"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-rose-50 text-rose-600 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <h3
                  id="revoke-plan-dialog-title"
                  className="text-base font-bold text-slate-900 font-display"
                >
                  Revoke / Remove Subscription Plan?
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  This will immediately reset{' '}
                  <span className="font-semibold text-slate-900">
                    {confirmRevokeUser.name}
                  </span>{' '}
                  ({confirmRevokeUser.email || confirmRevokeUser.uid}) to{' '}
                  <span className="font-semibold text-rose-700">Free / Expired</span> and lock paid access until a new plan is granted.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={busyUserGrantId === confirmRevokeUser.uid}
                onClick={() => setConfirmRevokeUser(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyUserGrantId === confirmRevokeUser.uid}
                onClick={() => void handleConfirmRevoke()}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors disabled:opacity-60"
              >
                {busyUserGrantId === confirmRevokeUser.uid
                  ? 'Revoking...'
                  : 'Confirm Revoke'}
              </button>
            </div>
          </div>
        </div>
      )}
        </div>
      )}
    </div>
  );
}
