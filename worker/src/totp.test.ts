import { describe, expect, test } from 'vitest';
import { checkTotp, totpAt } from './totp';

// The RFC 6238 test secret ("12345678901234567890"), as base32.
const SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const NOW = 1234567890;
const STEP = Math.floor(NOW / 30);

describe('authenticator codes', () => {
  test.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1234567890, '005924'],
    [2000000000, '279037'],
  ])('match RFC 6238 at T = %i', async (t, code) => {
    expect(await totpAt(SECRET, Math.floor(t / 30))).toBe(code);
  });

  test('one step either side of now is accepted, and says which step', async () => {
    for (const d of [-1, 0, 1]) expect(await checkTotp(SECRET, await totpAt(SECRET, STEP + d), NOW, null)).toBe(STEP + d);
  });

  test('two steps away is refused', async () => {
    for (const d of [-2, 2]) expect(await checkTotp(SECRET, await totpAt(SECRET, STEP + d), NOW, null)).toBeNull();
  });

  test('a step already used, or an older one, is refused', async () => {
    expect(await checkTotp(SECRET, await totpAt(SECRET, STEP), NOW, STEP)).toBeNull();
    expect(await checkTotp(SECRET, await totpAt(SECRET, STEP - 1), NOW, STEP)).toBeNull();
    expect(await checkTotp(SECRET, await totpAt(SECRET, STEP + 1), NOW, STEP)).toBe(STEP + 1);
  });

  test('a code typed with a space works; anything but 6 digits does not', async () => {
    expect(await checkTotp(SECRET, '005 924', NOW, null)).toBe(STEP);
    expect(await checkTotp(SECRET, '05924', NOW, null)).toBeNull();
    expect(await checkTotp(SECRET, 'abcdef', NOW, null)).toBeNull();
    expect(await checkTotp(SECRET, '', NOW, null)).toBeNull();
  });

  test('the secret may be in lower case or have spaces', async () => {
    expect(await totpAt('gezd gnbv gy3t qojq gezd gnbv gy3t qojq', STEP)).toBe('005924');
  });
});
