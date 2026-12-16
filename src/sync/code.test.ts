import { describe, expect, test } from 'vitest';
import { WORDS, isCode, newCode, normalizeCode } from './code';

describe('progress codes', () => {
  test('512 different short words', () => {
    expect(WORDS).toHaveLength(512);
    expect(new Set(WORDS).size).toBe(512);
    for (const w of WORDS) expect(w).toMatch(/^[a-z]{3,6}$/);
  });

  test('three words and four digits, from the random numbers given', () => {
    const picks = [0, 1, 511, 4821];
    let i = 0;
    const code = newCode((n) => picks[i++] % n);
    expect(code).toBe(`${WORDS[0]}-${WORDS[1]}-${WORDS[511]}-4821`);
    expect(isCode(code)).toBe(true);
  });

  test('short numbers keep four digits, and every new code is valid', () => {
    const picks = [5, 6, 7, 42];
    let i = 0;
    expect(newCode((n) => picks[i++] % n)).toMatch(/-0042$/);
    for (let k = 0; k < 50; k++) expect(isCode(newCode())).toBe(true);
  });

  test('a typed code forgives capitals, spaces and stray dashes', () => {
    expect(normalizeCode('  Olive TRAM lantern 4821 ')).toBe('olive-tram-lantern-4821');
    expect(normalizeCode('olive--tram - lantern_4821')).toBe('olive-tram-lantern-4821');
    expect(isCode('olive-tram-lantern-482')).toBe(false);
    expect(isCode('olive-tram-4821')).toBe(false);
  });
});
