import {
  addDoc,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { isPermissionDeniedError } from './developerChatService';

export const DEVELOPER_UPI_ID = 'sachunathansugumar@okaxis';
export const PAYEE_NAME = 'Sachu Nathan';

export type UpiSubscriptionPlanId = 'monthly' | 'yearly';
export type UpiSubscriptionAmount = 39 | 299;

export const UPI_SUBSCRIPTION_PLANS: Record<
  UpiSubscriptionPlanId,
  {
    id: UpiSubscriptionPlanId;
    label: string;
    shortLabel: string;
    amount: UpiSubscriptionAmount;
    days: 30 | 365;
    note: string;
    highlight?: string;
  }
> = {
  monthly: {
    id: 'monthly',
    label: 'Monthly Subscription',
    shortLabel: 'Monthly',
    amount: 39,
    days: 30,
    note: 'MedPlus Pro Monthly',
  },
  yearly: {
    id: 'yearly',
    label: 'Annual Subscription',
    shortLabel: 'Annual',
    amount: 299,
    days: 365,
    note: 'MedPlus Pro Annual',
    highlight: 'Best Value · Save 36%',
  },
};

export interface UpiPaymentLogRecord {
  id: string;
  userId?: string;
  studentName: string;
  studentEmail: string;
  plan: UpiSubscriptionPlanId;
  days: number;
  amount: number;
  utr: string;
  upiId: string;
  status: string;
  createdAtMs: number;
}

export interface SubmitUpiActivationResult {
  plan: UpiSubscriptionPlanId;
  amount: UpiSubscriptionAmount;
  days: 30 | 365;
  expiresAtMs: number;
  paymentLogged: boolean;
  logWarning?: string;
}

const COLLECTION_NAME = 'upi_payments';
const DAY_MS = 24 * 60 * 60 * 1000;

function formatUpiError(error: unknown, fallback: string): Error {
  if (isPermissionDeniedError(error)) {
    return new Error(
      'UPI payment log is waiting for Firestore Security Rules to allow the "upi_payments" collection in Firebase Console.'
    );
  }
  return error instanceof Error ? error : new Error(fallback);
}

export function resolveSubscriptionPlanByAmount(amount: number): UpiSubscriptionPlanId {
  return amount === 299 ? 'yearly' : 'monthly';
}

export function buildSupportUpiParams(planOrAmount: UpiSubscriptionPlanId | UpiSubscriptionAmount): string {
  const planId: UpiSubscriptionPlanId =
    planOrAmount === 'yearly' || planOrAmount === 299 ? 'yearly' : 'monthly';
  const plan = UPI_SUBSCRIPTION_PLANS[planId];
  return `pa=${DEVELOPER_UPI_ID}&pn=${encodeURIComponent(PAYEE_NAME)}&am=${plan.amount}&cu=INR&tn=${encodeURIComponent(plan.note)}`;
}

function toMillis(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'number' && Number.isFinite(ts) && ts > 0) return ts;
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

export async function submitUpiSupportPayment(params: {
  userId?: string;
  studentName: string;
  studentEmail: string;
  plan: UpiSubscriptionPlanId;
  utr: string;
}): Promise<SubmitUpiActivationResult> {
  const cleanUtr = params.utr.replace(/\s+/g, '');
  if (!/^\d{12}$/.test(cleanUtr)) {
    throw new Error('Please enter a valid 12-digit UTR / Transaction ID.');
  }

  const plan = UPI_SUBSCRIPTION_PLANS[params.plan];
  const uid = params.userId?.trim() || auth.currentUser?.uid || '';
  const cleanName =
    params.studentName.trim() || params.studentEmail.split('@')[0] || 'MBBS Student';
  const cleanEmail = params.studentEmail.trim();

  // 1. Immediately activate the student's Firestore Pro subscription (30d for ₹39 / 365d for ₹299)
  let expiresAtMs = Date.now() + plan.days * DAY_MS;
  if (uid) {
    const userRef = doc(db, 'users', uid);
    try {
      const snap = await getDoc(userRef);
      const existingEndsMs = snap.exists() ? toMillis(snap.data().subscriptionEndsAt) : 0;
      expiresAtMs = Math.max(Date.now(), existingEndsMs) + plan.days * DAY_MS;

      await setDoc(
        userRef,
        {
          plan: plan.id,
          subscriptionType: plan.id,
          isSubscribed: true,
          subscriptionPlan: plan.id,
          subscriptionStatus: 'active',
          subscriptionEndsAt: Timestamp.fromMillis(expiresAtMs),
          subscriptionEndDate: Timestamp.fromMillis(expiresAtMs),
          grantType: 'paid',
          showWelcomeReceipt: true,
          lastPaymentUtr: cleanUtr,
          lastPaymentAmount: plan.amount,
          grantedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (error) {
      throw formatUpiError(
        error,
        'Could not activate Pro access right now. Please try again.'
      );
    }
  }

  // 2. Log payment record in upi_payments for Admin Dashboard inspection / revoke anytime
  let paymentLogged = false;
  let logWarning: string | undefined;
  try {
    await addDoc(collection(db, COLLECTION_NAME), {
      userId: uid,
      studentName: cleanName,
      studentEmail: cleanEmail,
      plan: plan.id,
      days: plan.days,
      amount: plan.amount,
      utr: cleanUtr,
      upiId: DEVELOPER_UPI_ID,
      status: uid ? 'auto_activated' : 'logged',
      createdAt: serverTimestamp(),
    });
    paymentLogged = true;
  } catch (error) {
    logWarning = isPermissionDeniedError(error)
      ? 'Pro access activated! Admin payment log awaits Firestore Security Rules for "upi_payments".'
      : undefined;
  }

  return {
    plan: plan.id,
    amount: plan.amount,
    days: plan.days,
    expiresAtMs,
    paymentLogged,
    logWarning,
  };
}

export function subscribeUpiSupportPayments(
  onData: (payments: UpiPaymentLogRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, COLLECTION_NAME), limit(300));

  return onSnapshot(
    q,
    (snapshot) => {
      const records: UpiPaymentLogRecord[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const amount =
          typeof data.amount === 'number' && Number.isFinite(data.amount) ? data.amount : 39;
        const plan: UpiSubscriptionPlanId =
          data.plan === 'yearly' || amount === 299 ? 'yearly' : 'monthly';
        const days =
          typeof data.days === 'number' && Number.isFinite(data.days)
            ? data.days
            : plan === 'yearly'
              ? 365
              : 30;
        return {
          id: d.id,
          userId: typeof data.userId === 'string' ? data.userId : undefined,
          studentName:
            typeof data.studentName === 'string' && data.studentName.trim()
              ? data.studentName.trim()
              : 'MBBS Student',
          studentEmail: typeof data.studentEmail === 'string' ? data.studentEmail : '',
          plan,
          days,
          amount,
          utr: typeof data.utr === 'string' ? data.utr : '',
          upiId:
            typeof data.upiId === 'string' && data.upiId.trim()
              ? data.upiId
              : DEVELOPER_UPI_ID,
          status:
            typeof data.status === 'string' && data.status.trim()
              ? data.status
              : 'auto_activated',
          createdAtMs: toMillis(data.createdAt) || Date.now(),
        };
      });
      records.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(records);
    },
    (error) => {
      onData([]);
      onError?.(formatUpiError(error, 'Unable to load UPI payments right now.'));
    }
  );
}
