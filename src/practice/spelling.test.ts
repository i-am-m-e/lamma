import { describe, expect, test } from 'vitest';
import { content } from '../content';
import { lookupGloss } from '../content/load';
import { mulberry32 } from './rng';
import type { Q } from './questions';
import { bare, buildSpelling, LETTER_PAIRS, plainEnglish, scoreSpelling, textStyle, type SpellQ, type SpellScores } from './spelling';

const seeds = Array.from({ length: 60 }, (_, i) => i + 1);
const rounds = (kind: 'letters' | 'vowels' | 'messages', scores: SpellScores = {}) =>
  seeds.map((s) => buildSpelling(kind, content, scores, mulberry32(s)));
const all = (kind: 'letters' | 'vowels' | 'messages') => rounds(kind).flat();
const count = <T>(items: T[], ok: (t: T) => boolean) => items.filter(ok).length;

test('messages are spelled the way people text: no accents, no hamza on the alef, ه for ة', () => {
  expect(bare('إزيَّك؟')).toBe('إزيك؟');
  expect(textStyle('أشوفَك بكرة.')).toBe('اشوفك بكره');
  expect(textStyle('إنتَ فين؟')).toBe('انت فين؟');
  // Sentences go on their own lines, so losing the full stop doesn't run them together.
  expect(textStyle('الحمد لله. يلا، تصبحي على خير!')).toBe('الحمد لله\nيلا تصبحي على خير!');
});

test('plainEnglish drops who it is said to, which the plain spelling does not show', () => {
  expect(plainEnglish('Careful! (to a girl)')).toBe('Careful!');
  expect(plainEnglish('Thank you (the reply, to a woman)')).toBe('Thank you');
  expect(plainEnglish('How old are you?')).toBe('How old are you?');
});

describe('every round', () => {
  test.each(['letters', 'vowels', 'messages'] as const)('%s: 10 questions, each a different clip, one right option', (kind) => {
    for (const qs of rounds(kind)) {
      expect(qs).toHaveLength(10);
      expect(new Set(qs.map((q) => q.clip)).size).toBe(10);
      for (const q of qs) {
        expect(new Set(q.options).size).toBe(q.options.length);
        expect(q.options[q.answer]).toBeTruthy();
      }
    }
  });
});

describe('which letter?', () => {
  test('the missing letter is the right option, and the other is its sound-alike', () => {
    for (const q of all('letters')) {
      const letter = [...q.word!][q.gap!];
      expect(q.options[q.answer]).toBe(letter);
      expect(LETTER_PAIRS.some((p) => p.letters.includes(letter) && [...q.options].sort().join() === [...p.letters].sort().join())).toBe(true);
      expect(bare(q.shown.ar)).toContain(q.word!);
    }
  });

  test('a ه at the end of a word is never asked: it is not said', () => {
    expect(all('letters').some((q) => [...q.word!][q.gap!] === 'ه' && q.gap === [...q.word!].length - 1)).toBe(false);
  });

  test('both letters of a pair are asked about as often, though one is much rarer', () => {
    const qs = all('letters');
    for (const { letters: [a, b] } of LETTER_PAIRS) {
      const na = count(qs, (q) => q.options[q.answer] === a);
      const nb = count(qs, (q) => q.options[q.answer] === b);
      expect(na).toBeGreaterThan(20);
      expect(Math.min(na, nb) / Math.max(na, nb)).toBeGreaterThan(0.7);
    }
  });

  test('a pair she keeps missing comes up more', () => {
    const tricky: SpellScores = { 'letter-t': { n: 10, miss: 1 }, 'letter-s': { n: 10, miss: 0 } };
    const qs = rounds('letters', tricky).flat();
    expect(count(qs, (q) => q.skill === 'letter-t')).toBeGreaterThan(1.5 * count(qs, (q) => q.skill === 'letter-s'));
  });
});

describe('long or short?', () => {
  test('two spellings one letter apart, about half with the long vowel written', () => {
    const qs = all('vowels');
    for (const q of qs) {
      expect(q.options).toHaveLength(2);
      expect(Math.abs([...q.options[0]].length - [...q.options[1]].length)).toBe(1);
      expect(q.options[q.answer]).toBe(q.word);
    }
    const long = count(qs, (q) => q.word!.length === Math.max(...q.options.map((o) => o.length)));
    expect(long / qs.length).toBeGreaterThan(0.4);
    expect(long / qs.length).toBeLessThan(0.6);
  });
});

describe('family messages', () => {
  test('half are read for meaning, half are how you say it to someone', () => {
    for (const qs of rounds('messages')) {
      expect(count(qs, (q) => q.task === 'read')).toBe(5);
      expect(count(qs, (q) => q.task === 'who')).toBe(5);
    }
  });

  test('a message shows no accents and no hamza on an alef', () => {
    for (const q of all('messages')) expect(q.text).not.toMatch(/[\u064b-\u0652أإآة]/);
  });

  test('read: someone in the family wrote it, with four meanings of about the same length', () => {
    for (const q of all('messages').filter((x) => x.task === 'read')) {
      expect(q.who).not.toBe('me');
      expect(q.options).toHaveLength(4);
      expect(q.options[q.answer]).toBe(plainEnglish(q.shown.en));
    }
  });

  test('who: the answer fits the person it is sent to, and a child gets the child lines', () => {
    for (const q of all('messages').filter((x) => x.task === 'who')) {
      const person = content.cast[q.who!];
      const p = Object.values(content.phrases).find((x) => `p/${x.id}` === q.clip)!;
      expect(p.to).toBe(person.gender);
      expect(q.options[q.answer]).toBe(p.tr);
      expect(/(girl|boy)\)/.test(p.en)).toBe(!!person.child);
      expect(q.why).toContain(person.name);
    }
  });
});

test('scores: a miss raises that skill, a right answer lowers it, and nothing else changes', () => {
  const qs = [
    { clip: 'p/a', skill: 'letter-s' },
    { clip: 'p/b', skill: 'letter-t' },
    { clip: 'p/c' },
  ] as SpellQ[];
  const before: SpellScores = { 'letter-t': { n: 4, miss: 0.5 }, 'long-w': { n: 2, miss: 1 } };
  const after = scoreSpelling(before, qs, { 'p/a': false, 'p/b': true, 'p/c': false });
  expect(after['letter-s'].n).toBe(1);
  expect(after['letter-s'].miss).toBeGreaterThan(0.5);
  expect(after['letter-t'].n).toBe(5);
  expect(after['letter-t'].miss).toBeLessThan(0.5);
  expect(after['long-w']).toEqual({ n: 2, miss: 1 });
  expect(Object.keys(after)).toHaveLength(3);
  expect(before['letter-t']).toEqual({ n: 4, miss: 0.5 });
});

describe('content/spelling.yaml', () => {
  const recorded = new Set(Object.values(content.phrases).flatMap((p) => bare(p.ar).replace(/[؟?،,.!]/g, '').split(/\s+/)));

  test('every word is in a recorded phrase and has a meaning; its wrong spelling is one of ا و ي away and not a word here', () => {
    expect(content.spelling.length).toBeGreaterThan(50);
    for (const w of content.spelling) {
      expect(recorded.has(w.right), w.right).toBe(true);
      expect(lookupGloss(content, w.right), w.right).toBeTruthy();
      expect(w.letter, `${w.right} / ${w.wrong}`).toMatch(/^[اوي]$/);
      expect(recorded.has(w.wrong), w.wrong).toBe(false);
      expect(lookupGloss(content, w.wrong), w.wrong).toBeUndefined();
    }
  });
});

test('a spelling question is a practice question', () => {
  const q: Q = buildSpelling('letters', content, {}, mulberry32(1))[0];
  expect(q.kind).toBe('spell');
});
