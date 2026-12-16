import { createHash, createHmac } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import {
  hashPassword, hashRecoveryCode, newRecoveryCode, newSalt, newToken, normalizeRecoveryCode, sameBytes, seal, tokenHash, unseal,
} from './secrets';

const KEY = Buffer.alloc(32, 7).toString('base64');
const OTHER_KEY = Buffer.alloc(32, 8).toString('base64');

describe('recovery codes', () => {
  test('are 16 characters in four groups, without look-alike letters', () => {
    let i = 0;
    expect(newRecoveryCode((n) => i++ % n)).toBe('0123-4567-89AB-CDEF');
    const code = newRecoveryCode();
    expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){3}$/);
    expect(code).not.toBe(newRecoveryCode());
  });

  test('typed any way, they come back as 16 capitals', () => {
    expect(normalizeRecoveryCode('k7pq 3mxd-9tra wh2c')).toBe('K7PQ3MXD9TRAWH2C');
    expect(normalizeRecoveryCode(' K7PQ-3MXD-9TRA-WH2C ')).toBe('K7PQ3MXD9TRAWH2C');
  });

  test('O, I and L are read as 0, 1 and 1', () => {
    expect(normalizeRecoveryCode('K7PQ-3MXD-9TRA-WHOI')).toBe('K7PQ3MXD9TRAWH01');
    expect(normalizeRecoveryCode('K7PQ-3MXD-9TRA-WHOL')).toBe('K7PQ3MXD9TRAWH01');
  });

  test('the wrong length or other letters are not a code', () => {
    expect(normalizeRecoveryCode('K7PQ-3MXD-9TRA-WH2')).toBeNull();
    expect(normalizeRecoveryCode('K7PQ-3MXD-9TRA-WH2CC')).toBeNull();
    expect(normalizeRecoveryCode('K7PQ-3MXD-9TRA-WH2U')).toBeNull();
  });

  test('are kept as a salted SHA-256', async () => {
    const salt = newSalt();
    expect(await hashRecoveryCode('k7pq 3mxd 9tra wh2c', salt)).toBe(
      createHash('sha256').update(`${salt}.K7PQ3MXD9TRAWH2C`).digest('base64url'),
    );
  });
});

describe('password hashes', () => {
  test('are HMAC-SHA256 under the pepper, over the salt and the password key', async () => {
    expect(await hashPassword('the-key', 'the-salt', 'the-pepper')).toBe(
      createHmac('sha256', 'the-pepper').update('the-salt.the-key').digest('base64url'),
    );
  });

  test('change with the salt and with the pepper', async () => {
    const h = await hashPassword('the-key', 'the-salt', 'the-pepper');
    expect(await hashPassword('the-key', 'other-salt', 'the-pepper')).not.toBe(h);
    expect(await hashPassword('the-key', 'the-salt', 'other-pepper')).not.toBe(h);
  });

  test('salts are 16 random bytes', () => {
    expect(newSalt()).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(newSalt()).not.toBe(newSalt());
  });

  test('comparison checks every character', () => {
    expect(sameBytes('abc', 'abc')).toBe(true);
    expect(sameBytes('abc', 'abd')).toBe(false);
    expect(sameBytes('abc', 'abcd')).toBe(false);
  });
});

describe('sessions', () => {
  test('tokens are 32 random bytes, kept only as their SHA-256', async () => {
    const token = newToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(token).not.toBe(newToken());
    expect(await tokenHash(token)).toBe(createHash('sha256').update(token).digest('base64url'));
  });
});

describe('sealed authenticator secrets', () => {
  test('come back out with the same key', async () => {
    const box = await seal('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', KEY);
    expect(box).not.toContain('GEZDGNBV');
    expect(await unseal(box, KEY)).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  });

  test('are different each time', async () => {
    expect(await seal('GEZDGNBV', KEY)).not.toBe(await seal('GEZDGNBV', KEY));
  });

  test('a changed box or the wrong key throws', async () => {
    const box = await seal('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', KEY);
    const last = box.at(-1) === 'A' ? 'B' : 'A';
    await expect(unseal(box.slice(0, -1) + last, KEY)).rejects.toThrow();
    await expect(unseal(box, OTHER_KEY)).rejects.toThrow();
  });
});
