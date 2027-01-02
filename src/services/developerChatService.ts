import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  Unsubscribe,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from '../firebase';

export const FIRESTORE_CHAT_RULES_SNIPPET = `// Paste inside match /databases/{database}/documents { ... } in Firebase Console → Firestore → Rules
function isMedPlusAdmin() {
  return request.auth != null && (
    request.auth.token.email.lower() in [
      'devilkingsachu@gmail.com',
      'shafana0507@gmail.com',
      'jasikhibnjafar@gmail.com'
    ]
  );
}

match /developer_chats/{msgId} {
  allow read: if request.auth != null && (
    isMedPlusAdmin() ||
    resource.data.threadEmail == request.auth.token.email.lower()
  );
  allow create: if request.auth != null && (
    isMedPlusAdmin() ||
    (request.resource.data.senderRole == 'student' &&
     request.resource.data.threadEmail == request.auth.token.email.lower())
  );
  allow update: if request.auth != null && (
    isMedPlusAdmin() ||
    (resource.data.threadEmail == request.auth.token.email.lower() &&
     request.resource.data.diff(resource.data).affectedKeys().hasOnly(['seenByStudent']))
  );
}

match /upi_payments/{payId} {
  allow create: if request.auth != null;
  allow read: if isMedPlusAdmin();
}`;

export function isPermissionDeniedError(error: unknown): boolean {
  if (!error) return false;
  if (typeof error === 'object' && 'code' in error && (error as { code?: unknown }).code === 'permission-denied') {
    return true;
  }
  const msg = error instanceof Error ? error.message : String(error);
  return msg.toLowerCase().includes('missing or insufficient permissions') || msg.toLowerCase().includes('permission-denied');
}

function formatChatError(error: unknown, fallback: string): Error {
  if (isPermissionDeniedError(error)) {
    return new Error(
      'Developer chat is waiting for Firestore Security Rules to allow the "developer_chats" collection in Firebase Console.'
    );
  }
  return error instanceof Error ? error : new Error(fallback);
}

export interface DeveloperChatMessage {
  id: string;
  threadEmail: string;
  studentName: string;
  studentEmail: string;
  senderRole: 'student' | 'admin';
  senderName: string;
  message: string;
  createdAtMs: number;
  seenByStudent: boolean;
  seenByAdmin: boolean;
}

export interface DeveloperChatThreadSummary {
  threadEmail: string;
  studentName: string;
  studentEmail: string;
  latestMessage: string;
  latestSenderRole: 'student' | 'admin';
  latestAtMs: number;
  unreadForAdmin: number;
  messages: DeveloperChatMessage[];
}

const COLLECTION_NAME = 'developer_chats';

export function normalizeThreadEmail(email?: string | null): string {
  return (email || '').trim().toLowerCase();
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
  return Date.now();
}

function mapDocToChatMessage(id: string, data: Record<string, unknown>): DeveloperChatMessage {
  const studentEmail = typeof data.studentEmail === 'string' ? data.studentEmail : '';
  const threadEmail =
    typeof data.threadEmail === 'string' && data.threadEmail.trim()
      ? normalizeThreadEmail(data.threadEmail)
      : normalizeThreadEmail(studentEmail);
  const senderRole: 'student' | 'admin' = data.senderRole === 'admin' ? 'admin' : 'student';
  const studentName =
    typeof data.studentName === 'string' && data.studentName.trim()
      ? data.studentName.trim()
      : studentEmail.split('@')[0] || 'MBBS Student';

  return {
    id,
    threadEmail,
    studentName,
    studentEmail: studentEmail || threadEmail,
    senderRole,
    senderName:
      typeof data.senderName === 'string' && data.senderName.trim()
        ? data.senderName.trim()
        : senderRole === 'admin'
          ? 'Developer (Sachu)'
          : studentName,
    message: typeof data.message === 'string' ? data.message : '',
    createdAtMs: toMillis(data.createdAt),
    seenByStudent: data.seenByStudent !== false,
    seenByAdmin: senderRole === 'admin' ? true : data.seenByAdmin === true,
  };
}

export function formatChatTimestamp(ms: number): string {
  if (!ms || !Number.isFinite(ms)) return '';
  const d = new Date(ms);
  const now = new Date();
  const isToday =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();
  const timeStr = d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  if (isToday) return timeStr;
  const dateStr = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  return `${dateStr} · ${timeStr}`;
}

export function subscribeStudentDeveloperChat(
  studentEmail: string,
  onData: (messages: DeveloperChatMessage[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const threadEmail = normalizeThreadEmail(auth.currentUser?.email || studentEmail);
  if (!threadEmail) {
    onData([]);
    return () => undefined;
  }

  const q = query(
    collection(db, COLLECTION_NAME),
    where('threadEmail', '==', threadEmail),
    limit(200)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) =>
        mapDocToChatMessage(d.id, d.data() as Record<string, unknown>)
      );
      list.sort((a, b) => a.createdAtMs - b.createdAtMs);
      onData(list);
    },
    (error) => {
      onData([]);
      onError?.(formatChatError(error, 'Unable to load developer chat messages.'));
    }
  );
}

export function subscribeAllDeveloperChats(
  onData: (threads: DeveloperChatThreadSummary[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, COLLECTION_NAME), limit(500));

  return onSnapshot(
    q,
    (snapshot) => {
      const grouped = new Map<string, DeveloperChatMessage[]>();
      for (const d of snapshot.docs) {
        const msg = mapDocToChatMessage(d.id, d.data() as Record<string, unknown>);
        if (!msg.threadEmail) continue;
        const arr = grouped.get(msg.threadEmail);
        if (arr) {
          arr.push(msg);
        } else {
          grouped.set(msg.threadEmail, [msg]);
        }
      }

      const summaries: DeveloperChatThreadSummary[] = [];
      for (const [threadEmail, msgs] of grouped.entries()) {
        msgs.sort((a, b) => a.createdAtMs - b.createdAtMs);
        const latest = msgs[msgs.length - 1];
        const latestStudentMsg = [...msgs].reverse().find((m) => m.senderRole === 'student');
        const unreadForAdmin = msgs.filter(
          (m) => m.senderRole === 'student' && !m.seenByAdmin
        ).length;

        summaries.push({
          threadEmail,
          studentName: latestStudentMsg?.studentName || latest.studentName || threadEmail,
          studentEmail: latestStudentMsg?.studentEmail || latest.studentEmail || threadEmail,
          latestMessage: latest.message,
          latestSenderRole: latest.senderRole,
          latestAtMs: latest.createdAtMs,
          unreadForAdmin,
          messages: msgs,
        });
      }

      summaries.sort((a, b) => b.latestAtMs - a.latestAtMs);
      onData(summaries);
    },
    (error) => {
      onData([]);
      onError?.(formatChatError(error, 'Unable to load student chat threads.'));
    }
  );
}

export async function sendStudentChatMessage(params: {
  studentName: string;
  studentEmail: string;
  message: string;
}): Promise<void> {
  const cleanMsg = params.message.trim();
  const threadEmail = normalizeThreadEmail(auth.currentUser?.email || params.studentEmail);
  if (!cleanMsg || !threadEmail) return;

  const cleanName = params.studentName.trim() || threadEmail.split('@')[0] || 'MBBS Student';

  try {
    await addDoc(collection(db, COLLECTION_NAME), {
      threadEmail,
      studentName: cleanName,
      studentEmail: (auth.currentUser?.email || params.studentEmail).trim(),
      senderRole: 'student',
      senderName: cleanName,
      message: cleanMsg,
      createdAt: serverTimestamp(),
      seenByStudent: true,
      seenByAdmin: false,
    });
  } catch (error) {
    throw formatChatError(error, 'Could not send message. Please try again.');
  }
}

export async function sendAdminChatReply(params: {
  threadEmail: string;
  studentName: string;
  studentEmail: string;
  message: string;
  senderName?: string;
}): Promise<void> {
  const cleanMsg = params.message.trim();
  const threadEmail = normalizeThreadEmail(params.threadEmail);
  if (!cleanMsg || !threadEmail) return;

  try {
    await addDoc(collection(db, COLLECTION_NAME), {
      threadEmail,
      studentName: params.studentName.trim() || threadEmail,
      studentEmail: params.studentEmail.trim() || threadEmail,
      senderRole: 'admin',
      senderName: params.senderName?.trim() || 'Developer (Sachu)',
      message: cleanMsg,
      createdAt: serverTimestamp(),
      seenByStudent: false,
      seenByAdmin: true,
    });
  } catch (error) {
    throw formatChatError(error, 'Could not send reply. Please try again.');
  }
}

export async function markThreadRepliesSeenByStudent(
  messages: DeveloperChatMessage[]
): Promise<void> {
  const unread = messages.filter((m) => m.senderRole === 'admin' && !m.seenByStudent);
  if (unread.length === 0) return;

  const batch = writeBatch(db);
  for (const m of unread) {
    batch.update(doc(db, COLLECTION_NAME, m.id), { seenByStudent: true });
  }
  try {
    await batch.commit();
  } catch {
    // Ignore transient offline/rule failures cleanly
  }
}

export async function markThreadMessagesSeenByAdmin(
  messages: DeveloperChatMessage[]
): Promise<void> {
  const unread = messages.filter((m) => m.senderRole === 'student' && !m.seenByAdmin);
  if (unread.length === 0) return;

  const batch = writeBatch(db);
  for (const m of unread) {
    batch.update(doc(db, COLLECTION_NAME, m.id), { seenByAdmin: true });
  }
  try {
    await batch.commit();
  } catch {
    // Ignore transient offline/rule failures cleanly
  }
}
