/**
 * The parts of signing in that happen on the phone. The password itself never leaves it: the phone
 * turns it into a slow PBKDF2 "password key", and only that is sent (see the sign-in design).
 */
import { cryptoInt } from '../sync/code';

export const ROUNDS = 600_000;
const SALT = 'lamma:v1:';
const USERNAME = /^[a-z0-9._-]{3,20}$/;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** Common passwords, in lower case. A number or symbol stuck on either end doesn't make one better. */
const COMMON = new Set([
  'password', 'passw0rd', 'p@ssword', 'p@ssw0rd', 'pass', 'qwerty', 'qwertyuiop', 'asdf', 'asdfgh', 'asdfghjkl', 'zxcvbn', 'zxcvbnm',
  'abc', 'abcd', 'abcde', 'abcdef', 'q1w2e3r4', 'q1w2e3r', 'q2w3e4r', 'qaz2wsx', 'iloveyou', 'sunshine', 'princess', 'football', 'baseball', 'welcome', 'letmein',
  'admin', 'monkey', 'dragon', 'master', 'hello', 'test', 'lamma', 'habibi',
]);
/** Numbers in a row, up or down. */
const RUNS = '01234567890 09876543210';

export function base64url(bytes: Uint8Array): string {
  let text = '';
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The same password typed on different keyboards should match, so it is NFKC-normalized first. */
const tidy = (password: string) => password.normalize('NFKC');

export async function passwordKey(username: string, password: string, rounds = ROUNDS): Promise<string> {
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', enc.encode(tidy(password)), 'PBKDF2', false, ['deriveBits']);
  const salt = enc.encode(SALT + username.toLowerCase());
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, base, 256);
  return base64url(new Uint8Array(bits));
}

/** The username as it is stored (lower case), or null when it isn't one. */
export function checkUsername(text: string): string | null {
  const name = text.trim().toLowerCase();
  return USERNAME.test(name) ? name : null;
}

export type PasswordProblem = 'short' | 'long' | 'common' | 'username' | 'number' | 'mix';

function isCommon(lower: string): boolean {
  if (COMMON.has(lower.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''))) return true;
  if (/\p{L}/u.test(lower)) return false;
  const digits = lower.replace(/\D/g, '');
  return digits.length > 2 && (RUNS.includes(digits) || /^(\d)\1*$/.test(digits));
}

/**
 * The first thing wrong with a new password, or null. It needs 6 characters, a number, and a capital
 * letter or a symbol. Checked on the phone only: the store never sees the password. Passwords already
 * in use are not checked again when signing in.
 */
export function passwordProblem(username: string, password: string): PasswordProblem | null {
  const text = tidy(password);
  const length = [...text].length;
  if (length > 128) return 'long';
  const lower = text.toLowerCase();
  if (length < 6) return 'short';
  if (lower === username.trim().toLowerCase()) return 'username';
  if (isCommon(lower)) return 'common';
  if (!/\p{Nd}/u.test(text)) return 'number';
  if (!/\p{Lu}|[\p{P}\p{S}]/u.test(text)) return 'mix';
  return null;
}

/** A 160-bit authenticator secret, as the 32 base32 letters authenticator apps take. */
export function newTotpSecret(rand: (n: number) => number = cryptoInt): string {
  return Array.from({ length: 32 }, () => BASE32[rand(32)]).join('');
}

export function otpauthUrl(username: string, secret: string): string {
  return `otpauth://totp/Lamma:${encodeURIComponent(username)}?secret=${secret}&issuer=Lamma`;
}
