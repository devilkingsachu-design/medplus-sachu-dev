import {
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ADMIN_EMAILS,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isAdminEmail,
  OperationType,
} from '../firebase';

export { ADMIN_EMAILS, isAdminEmail };

export function isAdminUser(
  profile?: Pick<UserProfile, 'role' | 'email'> | null
): boolean {
  if (!profile) return false;
  return profile.role === 'admin' || isAdminEmail(profile.email);
}

export const MBBS_YEARS = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  'Final Year',
  'Intern',
] as const;

export type MbbsYear = (typeof MBBS_YEARS)[number];

export const STUDY_SUBJECTS = [
  'Anatomy',
  'Physiology',
  'Biochemistry',
  'Pathology',
  'Pharmacology',
  'Microbiology',
  'Forensic Medicine',
  'Community Medicine',
  'Medicine',
  'Surgery',
  'OBG',
  'Pediatrics',
] as const;

export type StudySubject = (typeof STUDY_SUBJECTS)[number];

export type SubscriptionPlanId = 'monthly' | 'yearly';

export const UPI_ID = 'sachunathansugumar@okaxis';

export const SUBSCRIPTION_PLANS: Record<
  SubscriptionPlanId,
  {
    id: SubscriptionPlanId;
    name: string;
    amount: number;
    days: 30 | 365;
    priceLabel: string;
    durationLabel: string;
    highlight?: string;
  }
> = {
  monthly: {
    id: 'monthly',
    name: 'Monthly Subscription',
    amount: 39,
    days: 30,
    priceLabel: '₹39 / month',
    durationLabel: '30 days access',
  },
  yearly: {
    id: 'yearly',
    name: 'Annual Subscription',
    amount: 299,
    days: 365,
    priceLabel: '₹299 / year',
    durationLabel: '365 days access',
    highlight: 'Best Value · Save 36%',
  },
};

export type GrantType = 'paid' | 'admin_free';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  photoURL: string;
  role: 'student' | 'admin' | string;
  mbbsYear: MbbsYear;
  totalStudySeconds: number;
  totalActiveSeconds: number;
  lastVisitedAtMs: number;
  isOnline: boolean;
  plan?: 'free_trial' | 'monthly' | 'yearly' | 'free' | string;
  subscriptionType?: 'monthly' | 'yearly' | string | null;
  subscriptionPlan: 'free_trial' | 'monthly' | 'yearly' | 'free' | string;
  subscriptionStatus: 'active' | 'expired' | 'revoked' | string;
  isSubscribed?: boolean;
  grantType?: GrantType | string;
  showWelcomeReceipt?: boolean;
  grantedAtMs?: number;
  trialEndsAtMs: number;
  subscriptionEndsAtMs: number;
  createdAtMs: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StudySessionRecord {
  id: string;
  userId: string;
  userName: string;
  subject: string;
  durationSeconds: number;
  date: string;
  createdAtMs: number;
}

export interface PaymentRequestRecord {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  plan: SubscriptionPlanId;
  amount: number;
  utrNumber: string;
  status: 'pending' | 'approved' | 'rejected' | string;
  createdAtMs: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatTimerHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

export function formatDurationHuman(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}h ${mins}m`;
  }
  if (mins > 0) {
    return `${mins}m ${secs}s`;
  }
  return `${secs}s`;
}

export function formatTotalHours(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  return (safe / 3600).toFixed(2);
}

export function formatDateDDMMYYYY(ms: number): string {
  if (!ms || !Number.isFinite(ms)) return '—';
  const d = new Date(ms);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function formatDateDDMMMYYYY(ms: number): string {
  if (!ms || !Number.isFinite(ms) || ms <= 0) return 'Legacy';
  const d = new Date(ms);
  const day = String(d.getDate()).padStart(2, '0');
  const month = SHORT_MONTHS[d.getMonth()] ?? 'Jan';
  const year = d.getFullYear();
  return `${day} ${month} ${year}`;
}

export function formatActiveDurationHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${hrs}h ${mins}m ${secs}s`;
}

export function formatLastSeenRelative(
  lastVisitedAtMs: number,
  nowMs: number = Date.now()
): string {
  if (!lastVisitedAtMs || !Number.isFinite(lastVisitedAtMs) || lastVisitedAtMs <= 0) {
    return 'Last seen: Never';
  }
  const diffSec = Math.max(0, Math.floor((nowMs - lastVisitedAtMs) / 1000));
  if (diffSec < 60) return 'Last seen: Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Last seen: ${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `Last seen: ${diffHrs}h ago`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays < 30) return `Last seen: ${diffDays}d ago`;
  return `Last seen: ${formatDateDDMMYYYY(lastVisitedAtMs)}`;
}

export function resolveEffectivePlan(
  profile: Pick<UserProfile, 'plan' | 'subscriptionType' | 'subscriptionPlan'>
): string {
  const candidate =
    (typeof profile.plan === 'string' && profile.plan.trim()) ||
    (typeof profile.subscriptionType === 'string' && profile.subscriptionType.trim()) ||
    (typeof profile.subscriptionPlan === 'string' && profile.subscriptionPlan.trim()) ||
    'free_trial';
  return candidate.trim().toLowerCase();
}

export function hasActiveAccess(profile: UserProfile, nowMs: number = Date.now()): boolean {
  if (isAdminUser(profile)) return true;
  const effectivePlan = resolveEffectivePlan(profile);
  if (
    effectivePlan === 'free' ||
    profile.subscriptionStatus === 'expired' ||
    profile.subscriptionStatus === 'revoked' ||
    profile.isSubscribed === false
  ) {
    return false;
  }
  return profile.subscriptionEndsAtMs > nowMs;
}

export function getDaysRemaining(endsAtMs: number, nowMs: number = Date.now()): number {
  if (!endsAtMs || endsAtMs <= nowMs) return 0;
  return Math.max(1, Math.ceil((endsAtMs - nowMs) / DAY_MS));
}

export function getSubscriptionBadgeLabel(
  profile: UserProfile,
  nowMs: number = Date.now()
): string {
  if (isAdminUser(profile)) {
    return 'Admin · Lifetime';
  }
  if (!hasActiveAccess(profile, nowMs)) {
    return 'Plan Expired';
  }
  const effectivePlan = resolveEffectivePlan(profile);
  if (effectivePlan === 'free_trial') {
    const days = getDaysRemaining(profile.subscriptionEndsAtMs, nowMs);
    return `Free Trial: ${days} ${days === 1 ? 'day' : 'days'} left`;
  }
  if (effectivePlan === 'monthly') {
    return `Monthly Pro until ${formatDateDDMMYYYY(profile.subscriptionEndsAtMs)}`;
  }
  if (effectivePlan === 'yearly') {
    return `Yearly Pro until ${formatDateDDMMYYYY(profile.subscriptionEndsAtMs)}`;
  }
  return `Pro Active until ${formatDateDDMMYYYY(profile.subscriptionEndsAtMs)}`;
}

export function buildUpiDeepLink(plan: SubscriptionPlanId): string {
  const amount = SUBSCRIPTION_PLANS[plan].amount;
  return `upi://pay?pa=${UPI_ID}&pn=MedPlus%20Sachu&am=${amount}&cu=INR`;
}

function normalizeMbbsYear(value: unknown): MbbsYear {
  if (typeof value === 'string' && (MBBS_YEARS as readonly string[]).includes(value)) {
    return value as MbbsYear;
  }
  return '1st Year';
}

function toMillis(ts: unknown): number {
  if (ts instanceof Timestamp) {
    return ts.toMillis();
  }
  if (typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
    return ts;
  }
  if (typeof ts === 'string' && ts.trim()) {
    const parsed = Date.parse(ts);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }
  if (
    ts &&
    typeof ts === 'object' &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (
    ts &&
    typeof ts === 'object' &&
    'seconds' in ts &&
    typeof (ts as { seconds: unknown }).seconds === 'number'
  ) {
    return (ts as { seconds: number }).seconds * 1000;
  }
  return 0;
}

function mapDocToUserProfile(uid: string, data: Record<string, unknown>): UserProfile {
  const createdMs = toMillis(data.createdAt) || toMillis(data.joinedAt);
  const trialEndsMs = toMillis(data.trialEndsAt);
  const subEndsMs = toMillis(data.subscriptionEndsAt) || toMillis(data.subscriptionEndDate);

  const rawPlanCandidate =
    typeof data.plan === 'string' && data.plan.trim()
      ? data.plan.trim().toLowerCase()
      : typeof data.subscriptionType === 'string' && data.subscriptionType.trim()
        ? data.subscriptionType.trim().toLowerCase()
        : typeof data.subscriptionPlan === 'string' && data.subscriptionPlan.trim()
          ? data.subscriptionPlan.trim().toLowerCase()
          : 'free_trial';

  const rawPlan =
    rawPlanCandidate === 'monthly' ||
    rawPlanCandidate === 'yearly' ||
    rawPlanCandidate === 'free' ||
    rawPlanCandidate === 'free_trial'
      ? rawPlanCandidate
      : rawPlanCandidate;

  const rawSubscriptionType =
    typeof data.subscriptionType === 'string' && data.subscriptionType.trim()
      ? data.subscriptionType.trim().toLowerCase()
      : rawPlan === 'monthly' || rawPlan === 'yearly'
        ? rawPlan
        : null;

  const rawStatus =
    typeof data.subscriptionStatus === 'string' && data.subscriptionStatus.trim()
      ? data.subscriptionStatus
      : 'active';

  const isExplicitlyFreeOrRevoked =
    rawPlan === 'free' ||
    rawStatus === 'expired' ||
    rawStatus === 'revoked' ||
    data.isSubscribed === false ||
    data.subscriptionEndsAt === null;

  const effectiveEndsAtMs = isExplicitlyFreeOrRevoked
    ? subEndsMs > Date.now() && rawStatus === 'active' && rawPlan !== 'free'
      ? subEndsMs
      : 0
    : subEndsMs || trialEndsMs || (createdMs ? createdMs + 30 * DAY_MS : 0);

  const resolvedEmail = typeof data.email === 'string' ? data.email : '';
  const rawRole = typeof data.role === 'string' && data.role.trim() ? data.role : 'student';
  const resolvedRole = rawRole === 'admin' || isAdminEmail(resolvedEmail) ? 'admin' : rawRole;

  return {
    uid,
    name: typeof data.name === 'string' && data.name.trim() ? data.name : 'MBBS Student',
    email: resolvedEmail,
    photoURL: typeof data.photoURL === 'string' ? data.photoURL : '',
    role: resolvedRole,
    mbbsYear: normalizeMbbsYear(data.mbbsYear),
    totalStudySeconds:
      typeof data.totalStudySeconds === 'number' && Number.isFinite(data.totalStudySeconds)
        ? Math.max(0, data.totalStudySeconds)
        : 0,
    totalActiveSeconds:
      typeof data.totalActiveSeconds === 'number' && Number.isFinite(data.totalActiveSeconds)
        ? Math.max(0, Math.floor(data.totalActiveSeconds))
        : 0,
    lastVisitedAtMs: toMillis(data.lastVisitedAt) || createdMs,
    isOnline: data.isOnline === true,
    plan: rawPlan,
    subscriptionType: rawSubscriptionType,
    subscriptionPlan: rawPlan,
    subscriptionStatus: rawStatus,
    isSubscribed: typeof data.isSubscribed === 'boolean' ? data.isSubscribed : undefined,
    grantType:
      typeof data.grantType === 'string' && data.grantType.trim()
        ? data.grantType
        : rawPlan === 'yearly' || rawPlan === 'monthly'
          ? 'paid'
          : undefined,
    showWelcomeReceipt: data.showWelcomeReceipt === true,
    grantedAtMs: toMillis(data.grantedAt),
    trialEndsAtMs: isExplicitlyFreeOrRevoked
      ? 0
      : trialEndsMs || (createdMs ? createdMs + 30 * DAY_MS : 0),
    subscriptionEndsAtMs: effectiveEndsAtMs,
    createdAtMs: createdMs,
    createdAt: ((data.createdAt ?? data.joinedAt) as Timestamp | null) ?? null,
    updatedAt: (data.updatedAt as Timestamp | null) ?? null,
  };
}

export async function signInWithGoogle(): Promise<User | null> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err: unknown) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function checkGoogleRedirectResult(): Promise<{
  user: User | null;
  error: string | null;
}> {
  try {
    const result = await getRedirectResult(auth);
    return { user: result?.user ?? null, error: null };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : String(err || 'Google redirect sign-in failed.');
    return { user: null, error: message };
  }
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserProfile(firebaseUser: User): Promise<UserProfile> {
  const userRef = doc(db, 'users', firebaseUser.uid);
  const docPath = `users/${firebaseUser.uid}`;

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }

  if (!snap.exists()) {
    const fallbackName =
      firebaseUser.displayName?.trim() ||
      firebaseUser.email?.split('@')[0] ||
      'MBBS Student';
    const nowMs = Date.now();
    const trialEndsMs = nowMs + 30 * DAY_MS;
    const trialEndsTs = Timestamp.fromMillis(trialEndsMs);

    const resolvedRole = isAdminEmail(firebaseUser.email) ? 'admin' : 'student';
    const initialDoc = {
      name: fallbackName,
      email: firebaseUser.email ?? '',
      photoURL: firebaseUser.photoURL ?? '',
      role: resolvedRole,
      mbbsYear: '1st Year' as MbbsYear,
      totalStudySeconds: 0,
      totalActiveSeconds: 0,
      lastVisitedAt: serverTimestamp(),
      isOnline: true,
      subscriptionPlan: 'free_trial',
      plan: 'free_trial',
      subscriptionStatus: 'active',
      trialEndsAt: trialEndsTs,
      subscriptionEndsAt: trialEndsTs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(userRef, initialDoc);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }

    return {
      uid: firebaseUser.uid,
      name: initialDoc.name,
      email: initialDoc.email,
      photoURL: initialDoc.photoURL,
      role: initialDoc.role,
      mbbsYear: initialDoc.mbbsYear,
      totalStudySeconds: 0,
      totalActiveSeconds: 0,
      lastVisitedAtMs: nowMs,
      isOnline: true,
      plan: 'free_trial',
      subscriptionType: null,
      subscriptionPlan: 'free_trial',
      subscriptionStatus: 'active',
      trialEndsAtMs: trialEndsMs,
      subscriptionEndsAtMs: trialEndsMs,
      createdAtMs: nowMs,
      createdAt: Timestamp.fromMillis(nowMs),
    };
  }

  const data = snap.data() as Record<string, unknown>;
  const existingCreatedMs = toMillis(data.createdAt) || toMillis(data.joinedAt);
  const missingCreatedAt = data.createdAt == null && data.joinedAt == null;

  // Backfill trial fields cleanly ONLY for legacy student docs that have never had subscription fields set
  const hasAnySubField =
    data.subscriptionEndsAt !== undefined ||
    data.subscriptionPlan !== undefined ||
    data.plan !== undefined ||
    data.isSubscribed !== undefined;

  const patch: Record<string, unknown> = {};
  const backfilledData: Record<string, unknown> = { ...data };

  if (missingCreatedAt) {
    const nowTs = Timestamp.now();
    patch.createdAt = serverTimestamp();
    backfilledData.createdAt = nowTs;
  }

  const userEmail = firebaseUser.email || (typeof data.email === 'string' ? data.email : '');
  const shouldBeAdmin = isAdminEmail(userEmail);

  if (shouldBeAdmin && data.role !== 'admin') {
    patch.role = 'admin';
    backfilledData.role = 'admin';
  }

  if (!hasAnySubField && data.role !== 'admin' && !shouldBeAdmin) {
    const baseCreatedMs = existingCreatedMs || Date.now();
    const trialEndsMs = baseCreatedMs + 30 * DAY_MS;
    const trialEndsTs = Timestamp.fromMillis(trialEndsMs);
    const trialStatus = trialEndsMs > Date.now() ? 'active' : 'expired';
    patch.subscriptionPlan = 'free_trial';
    patch.subscriptionStatus = trialStatus;
    patch.trialEndsAt = trialEndsTs;
    patch.subscriptionEndsAt = trialEndsTs;
    backfilledData.subscriptionPlan = 'free_trial';
    backfilledData.subscriptionStatus = trialStatus;
    backfilledData.trialEndsAt = trialEndsTs;
    backfilledData.subscriptionEndsAt = trialEndsTs;
  }

  if (Object.keys(patch).length > 0) {
    patch.updatedAt = serverTimestamp();
    try {
      await updateDoc(userRef, patch);
      return mapDocToUserProfile(firebaseUser.uid, backfilledData);
    } catch {
      // Fall through to mapped doc if backfill fails
    }
  }

  return mapDocToUserProfile(firebaseUser.uid, data);
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const userRef = doc(db, 'users', uid);
  return onSnapshot(
    userRef,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapDocToUserProfile(snap.id, snap.data() as Record<string, unknown>));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `users/${uid}`);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function updateUserMbbsYear(uid: string, mbbsYear: MbbsYear): Promise<void> {
  const userRef = doc(db, 'users', uid);
  try {
    await updateDoc(userRef, {
      mbbsYear,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function flushUserActiveUsage(
  uid: string,
  elapsedSeconds: number,
  isOnline?: boolean
): Promise<void> {
  if (!uid) return;
  const cleanSeconds = Math.max(0, Math.floor(elapsedSeconds));
  const userRef = doc(db, 'users', uid);
  const patch: Record<string, unknown> = {
    lastVisitedAt: serverTimestamp(),
  };
  if (typeof isOnline === 'boolean') {
    patch.isOnline = isOnline;
  }
  if (cleanSeconds > 0) {
    patch.totalActiveSeconds = increment(cleanSeconds);
  }
  try {
    await updateDoc(userRef, patch);
  } catch {
    // Ignore transient offline/unload interruptions during background active-time flushes
  }
}

export function sendOfflinePresenceKeepalive(uid: string, idToken: string | null): void {
  if (!uid || !idToken || typeof fetch !== 'function') return;
  const url = `https://firestore.googleapis.com/v1/projects/medplus-sachu/databases/(default)/documents/users/${encodeURIComponent(
    uid
  )}?updateMask.fieldPaths=isOnline&updateMask.fieldPaths=lastVisitedAt`;
  try {
    void fetch(url, {
      method: 'PATCH',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        fields: {
          isOnline: { booleanValue: false },
          lastVisitedAt: { timestampValue: new Date().toISOString() },
        },
      }),
    }).catch(() => {
      // Ignore keepalive network abort on offline device
    });
  } catch {
    // Ignore synchronous unload errors
  }
}

export async function saveStudySession(params: {
  userId: string;
  userName: string;
  subject: StudySubject;
  durationSeconds: number;
}): Promise<void> {
  const cleanDuration = Math.floor(params.durationSeconds);
  if (cleanDuration < 10) {
    throw new Error('Study sessions must be at least 10 seconds before saving.');
  }

  const batch = writeBatch(db);
  const sessionRef = doc(collection(db, 'study_sessions'));
  const userRef = doc(db, 'users', params.userId);
  const dateKey = getLocalDateKey();

  batch.set(sessionRef, {
    userId: params.userId,
    userName: params.userName,
    subject: params.subject,
    durationSeconds: cleanDuration,
    date: dateKey,
    createdAt: serverTimestamp(),
  });

  batch.update(userRef, {
    totalStudySeconds: increment(cleanDuration),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'study_sessions');
  }
}

export function subscribeUserStudySessions(
  uid: string,
  onData: (sessions: StudySessionRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'study_sessions'),
    where('userId', '==', uid),
    limit(250)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const records: StudySessionRecord[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          userId: typeof data.userId === 'string' ? data.userId : uid,
          userName: typeof data.userName === 'string' ? data.userName : 'Student',
          subject: typeof data.subject === 'string' ? data.subject : 'Anatomy',
          durationSeconds:
            typeof data.durationSeconds === 'number' ? data.durationSeconds : 0,
          date: typeof data.date === 'string' ? data.date : '',
          createdAtMs: toMillis(data.createdAt),
        };
      });
      records.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'study_sessions');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function submitPaymentRequest(params: {
  userId: string;
  userName: string;
  userEmail: string;
  plan: SubscriptionPlanId;
  utrNumber: string;
}): Promise<number> {
  const cleanUtr = params.utrNumber.replace(/\s+/g, '');
  if (!/^\d{12}$/.test(cleanUtr)) {
    throw new Error('Please enter a valid 12-digit UPI Transaction / UTR ID.');
  }

  const planDetails = SUBSCRIPTION_PLANS[params.plan];
  const userRef = doc(db, 'users', params.userId);
  let updatedEndsMs = Date.now() + planDetails.days * DAY_MS;

  try {
    const userSnap = await getDoc(userRef);
    const existingEndsMs = userSnap.exists()
      ? toMillis(userSnap.data().subscriptionEndsAt)
      : 0;
    updatedEndsMs = Math.max(Date.now(), existingEndsMs) + planDetails.days * DAY_MS;

    await setDoc(
      userRef,
      {
        plan: params.plan,
        subscriptionType: params.plan,
        isSubscribed: true,
        subscriptionEndDate: Timestamp.fromMillis(updatedEndsMs),
        subscriptionPlan: params.plan,
        subscriptionStatus: 'active',
        subscriptionEndsAt: Timestamp.fromMillis(updatedEndsMs),
        grantType: 'paid' as GrantType,
        showWelcomeReceipt: true,
        lastPaymentUtr: cleanUtr,
        lastPaymentAmount: planDetails.amount,
        grantedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${params.userId}`);
  }

  try {
    await addDoc(collection(db, 'payment_requests'), {
      userId: params.userId,
      userName: params.userName,
      userEmail: params.userEmail,
      plan: params.plan,
      amount: planDetails.amount,
      days: planDetails.days,
      utrNumber: cleanUtr,
      status: 'approved',
      autoActivated: true,
      createdAt: serverTimestamp(),
      reviewedAt: serverTimestamp(),
    });
  } catch {
    // Keep instant activation successful even if payment_requests logging hits rules
  }

  try {
    await addDoc(collection(db, 'upi_payments'), {
      userId: params.userId,
      studentName: params.userName,
      studentEmail: params.userEmail,
      plan: params.plan,
      days: planDetails.days,
      amount: planDetails.amount,
      utr: cleanUtr,
      upiId: UPI_ID,
      status: 'auto_activated',
      createdAt: serverTimestamp(),
    });
  } catch {
    // Do not block student access if upi_payments collection rules aren't published yet
  }

  return updatedEndsMs;
}

function mapDocToPaymentRequest(
  id: string,
  data: Record<string, unknown>
): PaymentRequestRecord {
  const plan: SubscriptionPlanId = data.plan === 'yearly' ? 'yearly' : 'monthly';
  return {
    id,
    userId: typeof data.userId === 'string' ? data.userId : '',
    userName: typeof data.userName === 'string' ? data.userName : 'Student',
    userEmail: typeof data.userEmail === 'string' ? data.userEmail : '',
    plan,
    amount:
      typeof data.amount === 'number'
        ? data.amount
        : SUBSCRIPTION_PLANS[plan].amount,
    utrNumber: typeof data.utrNumber === 'string' ? data.utrNumber : '',
    status: typeof data.status === 'string' ? data.status : 'pending',
    createdAtMs: toMillis(data.createdAt),
  };
}

export function subscribeUserPaymentRequests(
  uid: string,
  onData: (requests: PaymentRequestRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'payment_requests'),
    where('userId', '==', uid),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const records = snapshot.docs.map((d) =>
        mapDocToPaymentRequest(d.id, d.data() as Record<string, unknown>)
      );
      records.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'payment_requests');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function approvePaymentRequest(
  request: PaymentRequestRecord
): Promise<number> {
  const userRef = doc(db, 'users', request.userId);
  const requestRef = doc(db, 'payment_requests', request.id);
  const daysToAdd = request.plan === 'yearly' ? 365 : 30;

  try {
    const newExpiryMs = await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      const nowMs = Date.now();
      let currentEndsMs = 0;

      if (userSnap.exists()) {
        currentEndsMs = toMillis(userSnap.data().subscriptionEndsAt);
      }

      const baseMs = Math.max(nowMs, currentEndsMs);
      const updatedEndsMs = baseMs + daysToAdd * DAY_MS;

      tx.update(userRef, {
        plan: request.plan,
        subscriptionType: request.plan,
        isSubscribed: true,
        subscriptionEndDate: Timestamp.fromMillis(updatedEndsMs),
        subscriptionPlan: request.plan,
        subscriptionStatus: 'active',
        subscriptionEndsAt: Timestamp.fromMillis(updatedEndsMs),
        grantType: 'paid' as GrantType,
        showWelcomeReceipt: true,
        grantedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(requestRef, {
        status: 'approved',
        reviewedAt: serverTimestamp(),
      });

      return updatedEndsMs;
    });

    return newExpiryMs;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `payment_requests/${request.id}`);
  }
}

export async function rejectPaymentRequest(requestId: string): Promise<void> {
  const requestRef = doc(db, 'payment_requests', requestId);
  try {
    await updateDoc(requestRef, {
      status: 'rejected',
      reviewedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `payment_requests/${requestId}`);
  }
}

export async function grantUserSubscriptionPlan(
  uid: string,
  plan: SubscriptionPlanId,
  grantType: GrantType = 'paid'
): Promise<number> {
  const userRef = doc(db, 'users', uid);
  const planId: SubscriptionPlanId = plan === 'monthly' ? 'monthly' : 'yearly';
  const days: 30 | 365 = planId === 'monthly' ? 30 : 365;

  try {
    const nowMs = Date.now();
    const updatedEndsMs = nowMs + days * DAY_MS;

    await updateDoc(userRef, {
      plan: planId,
      subscriptionType: planId,
      isSubscribed: true,
      subscriptionEndDate: Timestamp.fromMillis(updatedEndsMs),
      subscriptionPlan: planId,
      subscriptionStatus: 'active',
      subscriptionEndsAt: Timestamp.fromMillis(updatedEndsMs),
      grantType,
      showWelcomeReceipt: true,
      grantedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return updatedEndsMs;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function dismissWelcomeReceipt(uid: string): Promise<void> {
  const userRef = doc(db, 'users', uid);
  try {
    await updateDoc(userRef, {
      showWelcomeReceipt: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function revokeUserSubscription(uid: string): Promise<void> {
  const userRef = doc(db, 'users', uid);
  try {
    await updateDoc(userRef, {
      plan: 'free',
      subscriptionType: null,
      isSubscribed: false,
      subscriptionEndDate: null,
      subscriptionPlan: 'free',
      subscriptionStatus: 'expired',
      subscriptionEndsAt: null,
      trialEndsAt: null,
      grantType: null,
      showWelcomeReceipt: false,
      grantedAt: null,
      activeTier: null,
      paidTier: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function fetchAdminDashboardData(): Promise<{
  users: UserProfile[];
  sessions: StudySessionRecord[];
  paymentRequests: PaymentRequestRecord[];
}> {
  let usersSnap;
  try {
    const usersQuery = query(collection(db, 'users'), limit(500));
    usersSnap = await getDocs(usersQuery);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }

  let sessionsSnap;
  try {
    const sessionsQuery = query(
      collection(db, 'study_sessions'),
      orderBy('createdAt', 'desc'),
      limit(200)
    );
    sessionsSnap = await getDocs(sessionsQuery);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'study_sessions');
  }

  let paymentsSnap;
  try {
    const paymentsQuery = query(
      collection(db, 'payment_requests'),
      orderBy('createdAt', 'desc'),
      limit(200)
    );
    paymentsSnap = await getDocs(paymentsQuery);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payment_requests');
  }

  const users: UserProfile[] = usersSnap.docs.map((d) =>
    mapDocToUserProfile(d.id, d.data() as Record<string, unknown>)
  );

  const sessions: StudySessionRecord[] = sessionsSnap.docs.map((d) => {
    const data = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      userId: typeof data.userId === 'string' ? data.userId : '',
      userName: typeof data.userName === 'string' ? data.userName : 'Student',
      subject: typeof data.subject === 'string' ? data.subject : 'Anatomy',
      durationSeconds:
        typeof data.durationSeconds === 'number' ? data.durationSeconds : 0,
      date: typeof data.date === 'string' ? data.date : '',
      createdAtMs: toMillis(data.createdAt),
    };
  });

  const paymentRequests: PaymentRequestRecord[] = paymentsSnap.docs.map((d) =>
    mapDocToPaymentRequest(d.id, d.data() as Record<string, unknown>)
  );

  return { users, sessions, paymentRequests };
}

export function subscribeAdminUsers(
  onData: (users: UserProfile[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const usersQuery = query(collection(db, 'users'), limit(500));

  return onSnapshot(
    usersQuery,
    (snapshot) => {
      const list = snapshot.docs.map((d) =>
        mapDocToUserProfile(d.id, d.data() as Record<string, unknown>)
      );
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'users');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeAdminSessions(
  onData: (sessions: StudySessionRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const sessionsQuery = query(
    collection(db, 'study_sessions'),
    orderBy('createdAt', 'desc'),
    limit(200)
  );

  return onSnapshot(
    sessionsQuery,
    (snapshot) => {
      const list: StudySessionRecord[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          userId: typeof data.userId === 'string' ? data.userId : '',
          userName: typeof data.userName === 'string' ? data.userName : 'Student',
          subject: typeof data.subject === 'string' ? data.subject : 'Anatomy',
          durationSeconds:
            typeof data.durationSeconds === 'number' ? data.durationSeconds : 0,
          date: typeof data.date === 'string' ? data.date : '',
          createdAtMs: toMillis(data.createdAt),
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'study_sessions');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeAdminPaymentRequests(
  onData: (requests: PaymentRequestRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const paymentsQuery = query(
    collection(db, 'payment_requests'),
    orderBy('createdAt', 'desc'),
    limit(200)
  );

  return onSnapshot(
    paymentsQuery,
    (snapshot) => {
      const list = snapshot.docs.map((d) =>
        mapDocToPaymentRequest(d.id, d.data() as Record<string, unknown>)
      );
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'payment_requests');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}
