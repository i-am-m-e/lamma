/**
 * Hashes, tokens, recovery codes and sealed secrets for accounts. Each is cheap: the slow part of the
 * password hash happens on the phone (PBKDF2, 600,000 rounds), so a request stays within 10 ms of CPU.
 */

/** Crockford's base32: no I, L, O or U, so a code copied by hand reads back the same. */
const RECOVERY = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const RECOVERY_CODE = /^[0-9A-HJKMNP-TV-Z]{16}$/;
const enc = new TextEncoder();

/** A random whole number from 0 to n − 1, every value equally likely. */
export function cryptoInt(n: number): number {
  const limit = Math.floor(0x1_0000_0000 / n) * n;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % n;
}

export function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(n));
}

export function toBase64url(bytes: Uint8Array): string {
  let text = '';
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Standard base64 or base64url, padded or not. */
export function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const std = text.trim().replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(std + '='.repeat((4 - (std.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function sha256(text: string): Promise<string> {
  return toBase64url(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text))));
}

export const newSalt = (): string => toBase64url(randomBytes(16));
export const newToken = (): string => toBase64url(randomBytes(32));
export const tokenHash = (token: string): Promise<string> => sha256(token);

/** A one-time recovery code: 16 characters (80 bits) in four groups, like K7PQ-3MXD-9TRA-WH2C. */
export function newRecoveryCode(rand: (n: number) => number = cryptoInt): string {
  const chars = Array.from({ length: 16 }, () => RECOVERY[rand(RECOVERY.length)]).join('');
  return chars.replace(/(.{4})(?!$)/g, '$1-');
}

/** What was typed, as the 16 characters that are hashed; null when it can't be a code. */
export function normalizeRecoveryCode(text: string): string | null {
  const code = text.toUpperCase().replace(/[\s-]+/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return RECOVERY_CODE.test(code) ? code : null;
}

/** A recovery code is random, so a salted SHA-256 is enough. */
export function hashRecoveryCode(code: string, salt: string): Promise<string> {
  return sha256(`${salt}.${normalizeRecoveryCode(code) ?? code}`);
}

/** HMAC-SHA256 under the pepper (a Worker secret) over the salt and the phone's password key. */
export async function hashPassword(key: string, salt: string, pepper: string): Promise<string> {
  const hmac = await crypto.subtle.importKey('raw', enc.encode(pepper), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return toBase64url(new Uint8Array(await crypto.subtle.sign('HMAC', hmac, enc.encode(`${salt}.${key}`))));
}

/** Compares every character, so the time taken says nothing about where two hashes differ. */
export function sameBytes(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function aesKey(keyB64: string): Promise<CryptoKey> {
  const raw = fromBase64(keyB64);
  if (raw.length !== 32) throw new Error('The sealing key must be 32 bytes.');
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/** AES-GCM with a random 12-byte IV, as base64url(IV + ciphertext + tag). */
export async function seal(secret: string, keyB64: string): Promise<string> {
  const iv = randomBytes(12);
  const box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(keyB64), enc.encode(secret)));
  const out = new Uint8Array(iv.length + box.length);
  out.set(iv);
  out.set(box, iv.length);
  return toBase64url(out);
}

/** Throws when the box was changed or the key is wrong. */
export async function unseal(sealed: string, keyB64: string): Promise<string> {
  const bytes = fromBase64(sealed);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, await aesKey(keyB64), bytes.slice(12));
  return new TextDecoder().decode(plain);
}
