import { pbkdf2Sync } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import { checkUsername, newTotpSecret, otpauthUrl, passwordKey, passwordProblem } from './keys';

const nodeKey = (salt: string, password: string, rounds: number) =>
  pbkdf2Sync(Buffer.from(password, 'utf8'), Buffer.from(salt, 'utf8'), rounds, 32, 'sha256').toString('base64url');

describe('the password key', () => {
  test('is PBKDF2-SHA256 over the password, salted with lamma:v1: and the username', async () => {
    expect(await passwordKey('dina_k', 'correct horse', 1000)).toBe(nodeKey('lamma:v1:dina_k', 'correct horse', 1000));
  });

  test('uses 600,000 rounds unless told otherwise', async () => {
    expect(await passwordKey('dina_k', 'correct horse')).toBe(nodeKey('lamma:v1:dina_k', 'correct horse', 600_000));
  });

  test('ignores the case of the username', async () => {
    expect(await passwordKey('Dina_K', 'correct horse', 1000)).toBe(await passwordKey('dina_k', 'correct horse', 1000));
  });

  test('gives the same key for a letter typed whole or as a letter plus an accent', async () => {
    const whole = 'café au lait';
    const parts = 'café au lait';
    expect(whole).not.toBe(parts);
    expect(await passwordKey('dina_k', whole, 1000)).toBe(await passwordKey('dina_k', parts, 1000));
  });

  test('is 32 bytes as base64url, with no padding', async () => {
    expect(await passwordKey('dina_k', 'correct horse', 1000)).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});

describe('usernames', () => {
  test('come back in lower case, without spaces at the ends', () => {
    expect(checkUsername('Dina_K')).toBe('dina_k');
    expect(checkUsername('  tata.1-2 ')).toBe('tata.1-2');
  });

  test('are 3 to 20 characters', () => {
    expect(checkUsername('abc')).toBe('abc');
    expect(checkUsername('a'.repeat(20))).toBe('a'.repeat(20));
    expect(checkUsername('ab')).toBeNull();
    expect(checkUsername('a'.repeat(21))).toBeNull();
  });

  test('allow only letters, digits, dots, underscores and dashes', () => {
    expect(checkUsername('dina k')).toBeNull();
    expect(checkUsername('dina@k')).toBeNull();
    expect(checkUsername('دينا')).toBeNull();
    expect(checkUsername('')).toBeNull();
  });
});

describe('password rules', () => {
  test('6 to 128 characters, counted after tidying', () => {
    expect(passwordProblem('dina_k', 'Sev7n')).toBe('short');
    expect(passwordProblem('dina_k', 'Seven7')).toBeNull();
    expect(passwordProblem('dina_k', 'X1' + 'x'.repeat(126))).toBeNull();
    expect(passwordProblem('dina_k', 'X1' + 'x'.repeat(127))).toBe('long');
    expect(passwordProblem('dina_k', '\u{1F600}'.repeat(5) + '1')).toBeNull();
  });

  test('at least one number', () => {
    expect(passwordProblem('dina_k', 'Tea with tata!')).toBe('number');
    expect(passwordProblem('dina_k', 'Tea with tata ٣')).toBeNull(); // Arabic numerals count
  });

  test('a capital letter or a symbol, or both', () => {
    expect(passwordProblem('dina_k', 'tea with tata 3')).toBe('mix'); // a space is not a symbol
    expect(passwordProblem('dina_k', 'Tea with tata 3')).toBeNull();
    expect(passwordProblem('dina_k', 'tea with tata 3!')).toBeNull();
    expect(passwordProblem('dina_k', 'شاي مع تاتا 3')).toBe('mix'); // Arabic has no capitals: a symbol does it
    expect(passwordProblem('dina_k', 'شايُ مع تاتا 3')).toBe('mix'); // a vowel mark is not a symbol
    expect(passwordProblem('dina_k', 'شاي مع تاتا 3!')).toBeNull();
  });

  test('not the username', () => {
    expect(passwordProblem('salma.2024', 'Salma.2024')).toBe('username');
  });

  test('not a common password, even with a number and a symbol stuck on', () => {
    for (const p of ['password', 'Password1', 'Password123!', 'P@ssw0rd1', '12345678', '123456!', '111111!', 'qwerty123', 'Qwerty1', 'Abc123', 'Welcome1!']) {
      expect(passwordProblem('dina_k', p), p).toBe('common');
    }
  });
});

describe('authenticator setup', () => {
  test('a secret is 32 base32 characters (160 bits)', () => {
    let i = 0;
    expect(newTotpSecret((n) => i++ % n)).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ234567');
    expect(newTotpSecret()).toMatch(/^[A-Z2-7]{32}$/);
    expect(newTotpSecret()).not.toBe(newTotpSecret());
  });

  test('the link an authenticator app reads', () => {
    expect(otpauthUrl('dina_k', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567')).toBe(
      'otpauth://totp/Lamma:dina_k?secret=ABCDEFGHIJKLMNOPQRSTUVWXYZ234567&issuer=Lamma',
    );
  });
});
