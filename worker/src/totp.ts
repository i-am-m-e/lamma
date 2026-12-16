/** Authenticator codes: RFC 6238 TOTP with SHA-1, 6 digits and 30-second steps, as the apps use. */
import { sameBytes } from './secrets';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32(text: string): Uint8Array<ArrayBuffer> {
  const out: number[] = [];
  let value = 0;
  let bits = 0;
  for (const c of text.toUpperCase().replace(/[\s=]+/g, '')) {
    const i = BASE32.indexOf(c);
    if (i < 0) throw new Error('Not a base32 secret.');
    value = ((value << 5) | i) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Uint8Array.from(out);
}

const hmacKey = (secret: string) =>
  crypto.subtle.importKey('raw', base32(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);

async function codeAt(key: CryptoKey, step: number): Promise<string> {
  const counter = new DataView(new ArrayBuffer(8));
  counter.setUint32(0, Math.floor(step / 0x1_0000_0000));
  counter.setUint32(4, step >>> 0);
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, counter.buffer));
  const o = h[19] & 0x0f;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, '0');
}

export async function totpAt(secret: string, step: number): Promise<string> {
  return codeAt(await hmacKey(secret), step);
}

/**
 * The step the code belongs to, if it is one step either side of now or now itself and later than
 * the last step used (so a code is never accepted twice); otherwise null.
 */
export async function checkTotp(secret: string, code: string, nowS: number, lastStep: number | null): Promise<number | null> {
  const typed = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(typed)) return null;
  const key = await hmacKey(secret);
  const now = Math.floor(nowS / 30);
  for (const step of [now - 1, now, now + 1]) {
    if (lastStep !== null && step <= lastStep) continue;
    if (sameBytes(await codeAt(key, step), typed)) return step;
  }
  return null;
}
