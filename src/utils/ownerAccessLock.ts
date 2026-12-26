import { auth } from '../firebase';

export type SecretProtocol = 'satan' | 'syntax';
export type OwnerAccessResult = 'allowed' | 'needs_pin' | 'denied';

const OWNER_MASTER_PIN = '2006';
const OWNER_PRIMARY_EMAIL = 'devilkingsachu@gmail.com';
const PIN_SESSION_KEY = 'medplus_owner_protocol_unlocked';

export const ACCESS_DENIED_MESSAGE = 'Access Denied: Restricted Owner Protocol';

function matchesOwnerEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return (
    normalized === OWNER_PRIMARY_EMAIL ||
    normalized.includes('sachu') ||
    normalized.includes('devilking')
  );
}

/**
 * Checks whether the current user is allowed to open /satan or /syntax.
 * - Signed-in owner email -> 'allowed'
 * - Signed-in non-owner email (friend/student) -> 'denied' (cannot bypass with PIN)
 * - Not signed in with Google -> 'allowed' if PIN already verified this session, else 'needs_pin'
 */
export function checkOwnerProtocolAccess(studentEmail?: string): OwnerAccessResult {
  const firebaseEmail = auth.currentUser?.email?.trim() || '';
  const propEmail = studentEmail?.trim() || '';
  const activeEmail = firebaseEmail || propEmail;

  if (activeEmail) {
    return matchesOwnerEmail(activeEmail) ? 'allowed' : 'denied';
  }

  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(PIN_SESSION_KEY) === '1') {
      return 'allowed';
    }
  } catch {
    // ignore storage errors
  }

  return 'needs_pin';
}

export function verifyOwnerMasterPin(pinInput: string): boolean {
  const ok = pinInput.trim() === OWNER_MASTER_PIN;
  if (ok) {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(PIN_SESSION_KEY, '1');
      }
    } catch {
      // ignore storage errors
    }
  }
  return ok;
}
