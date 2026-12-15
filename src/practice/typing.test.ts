import { describe, expect, test } from 'vitest';
import { checkTyping, joins } from './typing';

const kinds = (typed: string, target: string) => checkTyping(typed, target).marks.map((m) => m.kind);

describe('checkTyping', () => {
  test('an exact copy is right, spaces included', () => {
    const r = checkTyping('عاملة إيه', 'عاملة إيه؟');
    expect(r).toMatchObject({ ok: true, exact: true, latin: false, fixes: [] });
    expect(kinds('عاملة إيه', 'عاملة إيه؟').every((k) => k === 'ok')).toBe(true);
  });

  test('vowel marks, punctuation and extra spaces never count', () => {
    expect(checkTyping('إزيك', 'إزيِّك؟').exact).toBe(true);
    expect(checkTyping('إزيِّك؟', 'إزيك').exact).toBe(true);
    expect(checkTyping('  يلا يا ولاد   الأكل جاهز ', 'يلا يا ولاد، الأكل جاهز!').exact).toBe(true);
  });

  test('a لا typed as one ligature, or أ typed as ا plus a hamza mark, is the same as the usual letters', () => {
    expect(checkTyping('\uFEFBبد', 'لابد').exact).toBe(true);
    expect(checkTyping('ا\u0654هلا', 'أهلا').exact).toBe(true);
  });

  test('spellings Egyptians write either way are right, but not exact', () => {
    for (const [typed, target] of [
      ['ازيك', 'إزيك؟'],
      ['عامله إيه', 'عاملة إيه'],
      ['علي', 'على'],
      ['اهلا', 'أهلا'],
    ]) {
      const r = checkTyping(typed, target);
      expect(r, `${typed} for ${target}`).toMatchObject({ ok: true, exact: false, fixes: [] });
    }
    expect(checkTyping('ازيك', 'إزيك').marks[0]).toEqual({ kind: 'near', typed: 'ا', want: 'إ' });
  });

  test('ة and ه are only interchangeable at the end of a word', () => {
    expect(checkTyping('عامله', 'عاملة').ok).toBe(true);
    expect(checkTyping('ةنا', 'هنا').ok).toBe(false);
  });

  test('a wrong letter is marked and named in the fix', () => {
    const r = checkTyping('الهمد لله', 'الحمد لله');
    expect(r.ok).toBe(false);
    expect(r.marks.filter((m) => m.kind !== 'ok')).toEqual([{ kind: 'wrong', typed: 'ه', want: 'ح' }]);
    expect(r.fixes).toEqual(['ح, not ه']);
  });

  test('a missing letter, an extra letter, and spaces', () => {
    expect(checkTyping('عاملة إه', 'عاملة إيه').fixes).toEqual(['add ي']);
    expect(checkTyping('عااملة', 'عاملة').fixes).toEqual(['drop ا']);
    expect(checkTyping('عاملةإيه', 'عاملة إيه').fixes).toEqual(['add a space']);
    expect(checkTyping('عام لة', 'عاملة').fixes).toEqual(['drop a space']);
  });

  test('marks run in reading order and cover every letter typed or wanted', () => {
    const r = checkTyping('الهمد لله', 'الحمد لله');
    expect(r.marks.map((m) => m.typed ?? m.want).join('')).toBe('الهمد لله');
  });

  test('Latin letters are flagged, never right', () => {
    expect(checkTyping('ezzayek', 'إزيك')).toMatchObject({ ok: false, latin: true });
  });

  test('nothing typed is not right', () => {
    expect(checkTyping('   ', 'إزيك').ok).toBe(false);
  });
});

describe('joins', () => {
  test('two letters connect unless the first never joins forward or the second is a hamza', () => {
    expect(joins('ب', 'ا')).toBe(true);
    expect(joins('ل', 'ة')).toBe(true);
    expect(joins('ا', 'ب')).toBe(false);
    expect(joins('د', 'ب')).toBe(false);
    expect(joins('ب', 'ء')).toBe(false);
    expect(joins('ب', ' ')).toBe(false);
  });
});
