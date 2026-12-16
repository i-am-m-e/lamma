/**
 * The parts of signing in that happen on the phone. The password itself never leaves it: the phone
 * turns it into a slow PBKDF2 "password key", and only that is sent (see the sign-in design).
 */
import { cryptoInt } from '../sync/code';

export const ROUNDS = 600_000;
const SALT = 'lamma:v1:';
const USERNAME = /^[a-z0-9._-]{3,20}$/;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** About 20 of the most common passwords of 8 or more characters, in lower case. */
const COMMON = new Set([
  'password', 'password1', 'password123', '12345678', '123456789', '1234567890', '87654321', '11111111',
  '00000000', 'qwertyuiop', 'qwerty123', '1q2w3e4r', '1qaz2wsx', 'abc12345', 'iloveyou', 'sunshine',
  'princess', 'football', 'baseball', 'welcome1', 'letmein1', 'asdfghjkl',
]);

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

export type PasswordProblem = 'short' | 'long' | 'common' | 'username';

export function passwordProblem(username: string, password: string): PasswordProblem | null {
  const text = tidy(password);
  const length = [...text].length;
  if (length < 8) return 'short';
  if (length > 128) return 'long';
  const lower = text.toLowerCase();
  if (lower === username.trim().toLowerCase()) return 'username';
  if (COMMON.has(lower)) return 'common';
  return null;
}

/** A 160-bit authenticator secret, as the 32 base32 letters authenticator apps take. */
export function newTotpSecret(rand: (n: number) => number = cryptoInt): string {
  return Array.from({ length: 32 }, () => BASE32[rand(32)]).join('');
}

export function otpauthUrl(username: string, secret: string): string {
  return `otpauth://totp/Lamma:${encodeURIComponent(username)}?secret=${secret}&issuer=Lamma`;
}
