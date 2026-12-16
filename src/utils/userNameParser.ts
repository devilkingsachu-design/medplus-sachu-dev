const IGNORED_NAME_TOKENS = new Set([
  'dr',
  'mr',
  'mrs',
  'ms',
  'miss',
  'sri',
  'shri',
  'smt',
  'prof',
  'kumari',
  'master',
  'rev',
  'student',
  'mbbs',
  'doctor',
  'user',
  'guest',
  'admin',
]);

function toTitleCase(word: string): string {
  if (!word) return '';
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

function findFirstValidNameToken(rawSource?: string): string | null {
  if (!rawSource) return null;
  const trimmed = rawSource.trim();
  if (!trimmed) return null;

  const tokens = trimmed.split(/[\s._,/\\|()[\]-]+/).filter(Boolean);

  for (const token of tokens) {
    // Reject any token containing digits / roll numbers (e.g., 24MB045, 1023, 2024A12, RA2411...)
    if (/\d/.test(token)) continue;

    // Extract pure alphabetic letters and require 4+ letters to skip 1, 2, and 3-letter initials
    const alphaOnly = token.replace(/[^a-zA-Z]/g, '');
    if (alphaOnly.length < 4) continue;

    if (IGNORED_NAME_TOKENS.has(alphaOnly.toLowerCase())) continue;

    return toTitleCase(alphaOnly);
  }

  return null;
}

/**
 * Extracts a clean, student-friendly first name from a Google display name (or email prefix fallback).
 * Strips roll numbers/digits, skips 1-3 letter initials and common prefixes, formats in Title Case,
 * and falls back cleanly to "Doctor" if no 4+ letter alphabetic name is found.
 */
export function extractStudentFirstName(fullName?: string, email?: string): string {
  const fromName = findFirstValidNameToken(fullName);
  if (fromName) return fromName;

  if (email) {
    const emailPrefix = email.split('@')[0];
    const fromEmail = findFirstValidNameToken(emailPrefix);
    if (fromEmail) return fromEmail;
  }

  return 'Doctor';
}
