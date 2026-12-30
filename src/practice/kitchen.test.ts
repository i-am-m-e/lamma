import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { content } from '../content';
import { buildContent } from '../content/load';
import type { Content } from '../content/types';
import { defaultProgress, type Progress } from '../domain/progress';
import { dishState, ITEMS, KITCHEN, kitchenClips, markMade, MOST, roundOf, surpriseNow, taste, type Item } from './kitchen';
import { mulberry32 } from './rng';

/** The live content with Unit 12 beside it, so the molokhia can be tested before that unit goes live. */
const file = (f: string) => readFileSync(`content/${f}`, 'utf8');
const units = Array.from({ length: 12 }, (_, i) => file(`units/u${i + 1}.yaml`));
const twelve: Content = buildContent(file('cast.yaml'), units, '', '', '', '', '', file('kitchen.yaml'));

const all = new Set(KITCHEN.flatMap((d) => kitchenClips(d.id)));
const finish = (upTo: number, c = twelve): Progress => {
  const p = defaultProgress();
  for (const u of c.units.filter((x) => x.n <= upTo)) {
    for (const l of u.lessons) p.lessonsDone[l.id] = '2026-12-30';
    if (u.dialogue) p.dialoguesDone[u.dialogue.id] = '2026-12-30';
  }
  return p;
};

describe("Tata's lines", () => {
  test('all 24 are in the content, each with its three texts', () => {
    const lines = Object.entries(content.kitchen);
    expect(lines).toHaveLength(24);
    for (const [id, l] of lines) for (const text of [l.ar, l.tr, l.en]) expect(text, id).toBeTruthy();
  });

  test('the game uses every one of them, and nothing else', () => {
    expect([...all].sort()).toEqual(Object.keys(content.kitchen).map((id) => `k/${id}`).sort());
  });
});

describe('a round of tea', () => {
  const rounds = Array.from({ length: 40 }, (_, seed) => roundOf('tea', twelve, mulberry32(seed)));

  test('is four glasses, each a little harder: one thing, two, an amount, then "without"', () => {
    for (const { steps } of rounds) {
      expect(steps.map((s) => s.say.clip).slice(0, 2)).toEqual(['k/want-tea', 'k/dina']);
      expect(['k/mai', 'k/samia', 'k/hany']).toContain(steps[2].say.clip);
      expect(['k/karim', 'k/salma']).toContain(steps[3].say.clip);
      expect(steps).toHaveLength(4);
    }
  });

  test('changes from round to round, and so does where things stand', () => {
    expect(new Set(rounds.map((r) => r.steps[2].say.clip)).size).toBe(3);
    expect(new Set(rounds.map((r) => r.steps[3].say.clip)).size).toBe(2);
    expect(new Set(rounds.map((r) => r.steps[0].shelf.join())).size).toBeGreaterThan(5);
  });

  test('things keep their places all round, so only the Arabic changes', () => {
    for (const { steps } of rounds) for (const s of steps) expect(s.shelf).toEqual(steps[0].shelf);
  });
});

describe('the molokhia', () => {
  const { steps, opening, ending } = roundOf('molokhia', twelve, mulberry32(1));

  test('goes in the order Tata says, starting and ending with her lines from the Unit 12 chat', () => {
    expect(steps.map((s) => s.say.clip)).toEqual(['k/broth', 'k/salt', 'k/leaves', 'k/garlic', 'k/gasp', 'k/serve']);
    expect(opening?.clip).toBe('d/u12-dlg/l01');
    expect(ending.clip).toBe('d/u12-dlg/l11');
  });

  test('the gasp is only for fun: nothing goes in, and it says why', () => {
    const gasp = steps[4];
    expect(gasp.needs).toEqual({});
    expect(gasp.fun).toMatch(/gasp/i);
  });
});

test('every step can be made from what is on its shelf, and the shelf always has more than she needs', () => {
  for (const d of KITCHEN) {
    for (let seed = 0; seed < 20; seed++) {
      for (const s of roundOf(d.id, twelve, mulberry32(seed)).steps) {
        const needed = Object.keys(s.needs) as Item[];
        for (const i of needed) expect(s.shelf).toContain(i);
        if (needed.length) expect(s.shelf.length).toBeGreaterThanOrEqual(needed.length + 4);
        for (const i of s.shelf) expect(ITEMS[i], i).toBeTruthy();
        for (const [least] of Object.values(s.needs)) expect(least).toBeLessThanOrEqual(MOST);
      }
    }
  }
});

test('the question on the card never gives away what to put in, or how many', () => {
  for (const d of KITCHEN) {
    for (let seed = 0; seed < 20; seed++) {
      for (const s of roundOf(d.id, twelve, mulberry32(seed)).steps) {
        expect(s.ask).not.toMatch(/sugar|mint|salt|broth|garlic|coriander|rice|chicken|bread|without|one|two|three|spoon/i);
      }
    }
  }
});

describe('Tata tastes it', () => {
  const step = (dish: 'tea' | 'molokhia', clip: string) => {
    for (let seed = 0; ; seed++) {
      const s = roundOf(dish, twelve, mulberry32(seed)).steps.find((x) => x.say.clip === clip);
      if (s) return s;
    }
  };
  const tea = (clip: string, ...inside: Item[]) => taste('tea', step('tea', clip).needs, inside);
  const pot = (clip: string, ...inside: Item[]) => taste('molokhia', step('molokhia', clip).needs, inside);

  test('right is right, in any order', () => {
    expect(tea('k/want-tea', 'tea')).toEqual({ ok: true });
    expect(tea('k/dina', 'mint', 'tea')).toEqual({ ok: true });
    expect(tea('k/samia', 'sugar', 'tea', 'sugar')).toEqual({ ok: true });
    expect(tea('k/hany', 'sugar', 'sugar', 'sugar', 'tea')).toEqual({ ok: true });
    expect(tea('k/karim', 'tea', 'mint')).toEqual({ ok: true });
    expect(pot('k/serve', 'chicken', 'rice')).toEqual({ ok: true });
  });

  test('a wrong thing goes back to its place with a tease; the rest stays', () => {
    expect(tea('k/dina', 'tea', 'salt', 'mint')).toEqual({ ok: false, react: 'salt-tea', back: ['salt'] });
    expect(tea('k/want-tea', 'tea', 'onion')).toEqual({ ok: false, react: 'lunch', back: ['onion'] });
    expect(pot('k/broth', 'broth', 'sugar')).toEqual({ ok: false, react: 'sugar-soup', back: ['sugar'] });
    expect(pot('k/broth', 'tomato')).toEqual({ ok: false, react: 'what', back: ['tomato'] });
  });

  test('what she was told to leave out counts as wrong: "without" has to be heard', () => {
    expect(tea('k/karim', 'tea', 'mint', 'sugar')).toEqual({ ok: false, react: 'what', back: ['sugar'] });
    expect(tea('k/salma', 'tea', 'mint', 'sugar')).toEqual({ ok: false, react: 'what', back: ['mint'] });
    expect(pot('k/serve', 'rice', 'chicken', 'bread')).toEqual({ ok: false, react: 'what', back: ['bread'] });
  });

  test('several wrong things all go back, with the funniest line', () => {
    expect(tea('k/want-tea', 'bread', 'mint', 'salt', 'salt', 'tea')).toEqual({ ok: false, react: 'salt-tea', back: ['bread', 'mint', 'salt'] });
  });

  test('too little or too much says so, and nothing is taken out for her', () => {
    expect(tea('k/samia', 'tea', 'sugar')).toEqual({ ok: false, react: 'more', back: [] });
    expect(tea('k/samia', 'tea', 'sugar', 'sugar', 'sugar')).toEqual({ ok: false, react: 'enough', back: [] });
    expect(tea('k/dina', 'mint')).toEqual({ ok: false, react: 'more', back: [] });
    expect(pot('k/salt', 'salt')).toEqual({ ok: false, react: 'more', back: [] });
  });

  test('"little by little" is more than one handful, and no exact number', () => {
    const leaves = (n: number) => pot('k/leaves', ...Array<Item>(n).fill('molokhia'));
    expect([1, 2, 3, 4, 5].map((n) => { const t = leaves(n); return t.ok || t.react; })).toEqual(['more', true, true, true, 'enough']);
  });
});

describe('when a dish opens', () => {
  const [tea, molokhia] = KITCHEN;

  test('tea after Unit 5, molokhia after Unit 12', () => {
    expect(dishState(tea, twelve, finish(4), all)).toBe('locked');
    expect(dishState(tea, twelve, finish(5), all)).toBe('open');
    expect(dishState(molokhia, twelve, finish(11), all)).toBe('locked');
    expect(dishState(molokhia, twelve, finish(12), all)).toBe('open');
  });

  test('someone who started past the unit is not held back', () => {
    const p = defaultProgress();
    expect(dishState(tea, twelve, { ...p, settings: { ...p.settings, startUnit: 6 } }, all)).toBe('open');
    expect(dishState(tea, twelve, { ...p, settings: { ...p.settings, startUnit: 5 } }, all)).toBe('locked');
  });

  test('not before its unit is live, nor before every line is recorded', () => {
    const early: Content = { ...twelve, units: twelve.units.filter((u) => u.n <= 10) };
    expect(dishState(molokhia, early, finish(10), all)).toBe('locked');
    expect(dishState(tea, twelve, finish(5), new Set([...all].slice(1)))).toBe('soon');
  });
});

describe('what is kept', () => {
  test('the first day a dish was made, and how many times', () => {
    const once = markMade(defaultProgress(), 'tea', '2026-12-30');
    expect(once.kitchen).toEqual({ tea: { day: '2026-12-30', n: 1 } });
    expect(markMade(once, 'tea', '2027-01-04').kitchen).toEqual({ tea: { day: '2026-12-30', n: 2 } });
  });

  test("a rare line always turns up by the third time, never on the first two", () => {
    const never = () => 0.99;
    const always = () => 0;
    expect([0, 1, 2, 3].map((n) => surpriseNow(n, never))).toEqual([false, false, true, false]);
    expect([0, 1, 2, 3].map((n) => surpriseNow(n, always))).toEqual([false, false, true, true]);
  });

  test('a surprise changes the last word, not what she has to do', () => {
    const plain = roundOf('tea', twelve, mulberry32(3));
    const rare = roundOf('tea', twelve, mulberry32(3), true);
    expect(rare.steps).toEqual(plain.steps);
    expect([plain.ending.clip, rare.ending.clip]).toEqual(['k/best-tea', 'k/better']);
    const smell = (s: boolean) => roundOf('molokhia', twelve, mulberry32(3), s).steps[3].praise?.clip;
    expect([smell(false), smell(true)]).toEqual(['k/smell', 'k/neighbours']);
  });
});
