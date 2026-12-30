import { describe, expect, test } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { mulberry32 } from './rng';
import {
  buildLessonQuestions,
  buildReviewQuestions,
  checkBuild,
  lessonSteps,
  subjectIds,
  tokens,
  whoToTargets,
  wordsInLatin,
  type Q,
} from './questions';

const c = buildContent(castYaml, [miniYaml]);
const [l1, l2] = c.units[0].lessons;
const SEEDS = [1, 2, 3, 42, 99, 2026];

function choiceCorrect(q: Q): boolean {
  switch (q.kind) {
    case 'listen':
    case 'read':
      return q.options[q.answer] === c.phrases[q.phraseId].en;
    case 'toArabic':
      return q.options[q.answer] === q.phraseId;
    case 'whoTo':
      return c.phrases[q.options[q.answer]].to === q.target.audience;
    case 'reply':
      return (c.phrases[q.promptId].replies ?? []).includes(q.options[q.answer]);
    default:
      return true;
  }
}

describe('buildLessonQuestions', () => {
  test('8–12 questions and every lesson phrase is covered', () => {
    for (const lesson of [l1, l2]) {
      for (const seed of SEEDS) {
        const qs = buildLessonQuestions(lesson, c, [], mulberry32(seed));
        expect(qs.length).toBeGreaterThanOrEqual(8);
        expect(qs.length).toBeLessThanOrEqual(12);
        const covered = new Set(qs.flatMap(subjectIds));
        for (const id of lesson.phraseIds) expect(covered.has(id)).toBe(true);
      }
    }
  });

  test('options are unique and the answer points at the right one', () => {
    for (const lesson of [l1, l2]) {
      for (const seed of SEEDS) {
        for (const q of buildLessonQuestions(lesson, c, [], mulberry32(seed))) {
          if ('options' in q) {
            expect(new Set(q.options).size).toBe(q.options.length);
            expect(q.options.length).toBeGreaterThanOrEqual(2);
          }
          expect(choiceCorrect(q)).toBe(true);
        }
      }
    }
  });

  test('distractors never include the same phrase in another form, or the same Arabic', () => {
    for (const seed of SEEDS) {
      for (const q of buildLessonQuestions(l1, c, [], mulberry32(seed))) {
        if ((q.kind === 'listen' || q.kind === 'read') && q.phraseId === 'u1-ezzayek') {
          expect(q.options).not.toContain('How are you? (to a man)');
          expect(q.options).not.toContain('How are you? (to a group)');
        }
        if (q.kind === 'toArabic' && q.phraseId === 'u1-ezzayek') {
          expect(q.options).not.toContain('u1-ezzayak');
        }
      }
    }
  });

  test('a lesson with a forms group gets a "who are you talking to?" question', () => {
    const qs = buildLessonQuestions(l1, c, [], mulberry32(7));
    const who = qs.filter((q) => q.kind === 'whoTo');
    expect(who.length).toBeGreaterThanOrEqual(1);
    for (const q of who) {
      if (q.kind !== 'whoTo') continue;
      expect([...q.options].sort()).toEqual(['u1-ezzayak', 'u1-ezzayek', 'u1-ezzayoko']);
    }
  });

  test('reply questions come only from phrases with replies', () => {
    const qs1 = buildLessonQuestions(l1, c, [], mulberry32(5));
    expect(qs1.some((q) => q.kind === 'reply')).toBe(false);
    const qs2 = buildLessonQuestions(l2, c, [], mulberry32(5));
    const reply = qs2.find((q) => q.kind === 'reply');
    expect(reply).toMatchObject({ kind: 'reply', promptId: 'u1-nawwarti' });
    if (reply?.kind === 'reply') expect(reply.options[reply.answer]).toBe('u1-da-nourek');
  });

  test('the same seed gives the same questions', () => {
    expect(buildLessonQuestions(l1, c, [], mulberry32(11))).toEqual(buildLessonQuestions(l1, c, [], mulberry32(11)));
  });

  test('interleaving: the first two known phrases are mixed in, no others', () => {
    const known = ['u1-ezzayek', 'u1-hamdulillah', 'u1-ezzayoko'];
    for (const seed of SEEDS) {
      const subjects = new Set(buildLessonQuestions(l2, c, known, mulberry32(seed)).flatMap(subjectIds));
      expect(subjects.has('u1-ezzayek')).toBe(true);
      expect(subjects.has('u1-hamdulillah')).toBe(true);
      expect(subjects.has('u1-ezzayoko')).toBe(false);
    }
    const alone = new Set(buildLessonQuestions(l2, c, [], mulberry32(3)).flatMap(subjectIds));
    expect([...alone].every((id) => l2.phraseIds.includes(id))).toBe(true);
  });
});

describe('whoToTargets', () => {
  test('every family member by gender, plus the two pairs as groups; never the learner', () => {
    const targets = whoToTargets(c);
    expect(targets).toContainEqual({ label: 'Khalto Samia', audience: 'f' });
    expect(targets).toContainEqual({ label: 'Hany', audience: 'm' });
    expect(targets).toContainEqual({ label: 'Farida and Youssef', audience: 'pl' });
    expect(targets).toContainEqual({ label: 'Hany and Mai', audience: 'pl' });
    expect(targets.some((t) => t.label === 'You')).toBe(false);
    expect(targets).toHaveLength(11);
  });

  test('nor a stranger from a chat', () => {
    const waiter = { id: 'waiter' as const, name: 'The waiter', ar: 'الجرسون', gender: 'm' as const, stranger: true, voice: 'x' };
    expect(whoToTargets({ ...c, cast: { ...c.cast, waiter } })).toEqual(whoToTargets(c));
  });
});

describe('build the sentence', () => {
  test('tokens drop end punctuation', () => {
    expect(tokens('ده نورك؟')).toEqual(['ده', 'نورك']);
    expect(tokens('  الحمد   لله!  ')).toEqual(['الحمد', 'لله']);
  });

  test('checkBuild needs the exact order', () => {
    const q = { kind: 'build' as const, phraseId: 'u1-hamdulillah', tiles: ['لله', 'ده', 'الحمد'], tileTr: ['', 'da', ''], answer: ['الحمد', 'لله'] };
    expect(checkBuild(q, ['الحمد', 'لله'])).toBe(true);
    expect(checkBuild(q, ['لله', 'الحمد'])).toBe(false);
    expect(checkBuild(q, ['الحمد'])).toBe(false);
  });

  test('build tiles hold the answer words plus at most 2 others', () => {
    for (const seed of SEEDS) {
      for (const q of buildLessonQuestions(l1, c, [], mulberry32(seed))) {
        if (q.kind !== 'build') continue;
        expect(q.answer.length).toBeGreaterThanOrEqual(2);
        for (const t of q.answer) expect(q.tiles).toContain(t);
        expect(q.tiles.length - q.answer.length).toBeLessThanOrEqual(2);
      }
    }
  });
});

describe('build words she knows, in Latin letters too', () => {
  const taught = (ids: string[]) => new Set(ids.flatMap((id) => tokens(c.phrases[id].ar)));

  test('a lesson\'s extra tiles come only from phrases she has been taught', () => {
    let builds = 0;
    for (const seed of SEEDS) {
      for (const q of buildLessonQuestions(l1, c, [], mulberry32(seed))) {
        if (q.kind !== 'build') continue;
        builds++;
        const known = taught(l1.phraseIds);
        for (const t of q.tiles) expect(known.has(t), `${t} was not taught yet (seed ${seed})`).toBe(true);
      }
    }
    expect(builds).toBeGreaterThan(0);
  });

  test('a review\'s extra tiles come only from the phrases being reviewed', () => {
    const ids = ['u1-ezzayek', 'u1-nawwarti', 'u1-ezzayoko', 'u1-da-nourek']; // the 4th is asked as a build
    let builds = 0;
    for (const seed of SEEDS) {
      for (const q of buildReviewQuestions(ids, c, mulberry32(seed), { typing: false, stageOf: () => 2 })) {
        if (q.kind !== 'build') continue;
        builds++;
        for (const t of q.tiles) expect(taught(ids).has(t), `${t} is not being reviewed (seed ${seed})`).toBe(true);
      }
    }
    expect(builds).toBeGreaterThan(0);
  });

  test('each tile carries its word in Latin letters, or nothing when the words don\'t line up', () => {
    let seen = 0;
    for (const seed of SEEDS) {
      for (const q of buildLessonQuestions(l2, c, l1.phraseIds, mulberry32(seed))) {
        if (q.kind !== 'build') continue;
        seen++;
        expect(q.tileTr).toHaveLength(q.tiles.length);
        q.tiles.forEach((t, i) => {
          // إزيك is written the same to a woman and to a man: either reading is right for a spare tile.
          const want = { ده: ['da'], نورك: ['nourek'], إزيك: ['ezzayek', 'ezzayak'], إزيكم: ['ezzayoko'], الحمد: [''], لله: [''], نورتي: ['nawwarti'] }[t];
          expect(want).toContain(q.tileTr[i]);
        });
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  test('wordsInLatin lines words up, keeping "w"/"wa" with the next word', () => {
    expect(wordsInLatin('ده نورك', 'da nourek')).toEqual(['da', 'nourek']);
    expect(wordsInLatin('إزيك؟', 'ezzayek?')).toEqual(['ezzayek']);
    expect(wordsInLatin('وإنتي كمان', 'w enti kaman')).toEqual(['w enti', 'kaman']);
    expect(wordsInLatin('أهلا وسهلا', 'ahlan wa sahlan')).toEqual(['ahlan', 'wa sahlan']);
    expect(wordsInLatin('وتاتا عاملة إيه؟', 'w Tata 3amla eh?')).toEqual(['w Tata', '3amla', 'eh']);
    expect(wordsInLatin('الحمد لله', 'el-7amdulillah')).toEqual(['', '']);
  });
});

describe('typing questions', () => {
  const typing = (qs: Q[]) => qs.filter((q): q is Extract<Q, { kind: 'type' }> => q.kind === 'type');

  test('a lesson has one "copy it" question on one of its own phrases', () => {
    for (const seed of SEEDS) {
      const qs = typing(buildLessonQuestions(l1, c, [], mulberry32(seed)));
      expect(qs).toHaveLength(1);
      expect(qs[0].show).toBe(true);
      expect(l1.phraseIds).toContain(qs[0].phraseId);
    }
  });

  test('the first earlier phrase mixed into a lesson asks for one missing word, not the whole phrase', () => {
    const blanks = new Set<number>();
    for (const seed of SEEDS) {
      const qs = typing(buildLessonQuestions(l2, c, ['u1-hamdulillah', 'u1-ezzayek'], mulberry32(seed)));
      expect(qs.filter((q) => q.show)).toHaveLength(1);
      const recall = qs.filter((q) => !q.show);
      expect(recall).toHaveLength(1);
      expect(recall[0]).toMatchObject({ kind: 'type', phraseId: 'u1-hamdulillah', show: false });
      blanks.add(recall[0].blank!);
    }
    for (const b of blanks) expect([0, 1]).toContain(b); // الحمد or لله
  });

  test('a missing word is never asked of a one-word phrase, and is always a word of two letters or more', () => {
    const qs = typing(SEEDS.flatMap((seed) => buildReviewQuestions(['u1-ezzayek', 'u1-hamdulillah', 'u1-nawwarti'], c, mulberry32(seed), { stageOf: () => 2 })));
    expect(qs.length).toBeGreaterThan(0);
    for (const q of qs) {
      expect(q.phraseId).toBe('u1-hamdulillah');
      expect(tokens(c.phrases[q.phraseId].ar)[q.blank!].length).toBeGreaterThan(1);
    }
  });

  test('reviews mix in typing from memory: one missing word while Growing, the whole phrase once Strong', () => {
    const ids = ['u1-ezzayek', 'u1-hamdulillah', 'u1-da-nourek', 'u1-nawwarti'];
    const at = (stage: number) => typing(SEEDS.flatMap((seed) => buildReviewQuestions(ids, c, mulberry32(seed), { stageOf: () => stage })));
    const growing = at(2);
    expect(growing.length).toBeGreaterThan(0);
    for (const q of growing) expect(q.blank).toBeDefined();
    const strong = at(3);
    expect(strong.some((q) => q.blank === undefined)).toBe(true);
    for (const q of [...growing, ...strong]) expect(q.show).toBe(false);
  });

  test('with the setting off there are no typing questions', () => {
    for (const seed of SEEDS) {
      expect(typing(buildLessonQuestions(l2, c, ['u1-hamdulillah'], mulberry32(seed), { typing: false }))).toEqual([]);
      expect(typing(buildReviewQuestions(['u1-ezzayek', 'u1-hamdulillah', 'u1-da-nourek'], c, mulberry32(seed), { typing: false }))).toEqual([]);
    }
  });
});

describe('buildReviewQuestions', () => {
  const ALL = ['u1-ezzayek', 'u1-ezzayak', 'u1-ezzayoko', 'u1-hamdulillah', 'u1-nawwarti', 'u1-da-nourek'];
  const at = (stage: number) => () => stage;
  const kindsFor = (stage: number, typing = true) =>
    new Set(SEEDS.flatMap((seed) => buildReviewQuestions(ALL, c, mulberry32(seed), { typing, stageOf: at(stage) })).map((q) => q.kind));

  test('one question per given id, only those ids, however many', () => {
    const ids = Array.from({ length: 20 }, (_, i) => ALL[i % 6]);
    const qs = buildReviewQuestions(ids, c, mulberry32(1));
    expect(qs.length).toBe(20);
    const given = new Set(ids);
    for (const q of qs) for (const id of subjectIds(q)) expect(given.has(id)).toBe(true);
  });

  test('a short list gives one question per id', () => {
    const qs = buildReviewQuestions(['u1-da-nourek', 'u1-ezzayak'], c, mulberry32(1));
    expect(qs.flatMap(subjectIds).sort()).toEqual(['u1-da-nourek', 'u1-ezzayak']);
  });

  test('Learning phrases (and any with no stage given) are heard or read and recognised', () => {
    expect(kindsFor(1)).toEqual(new Set(['listen', 'read']));
    const unstaged = SEEDS.flatMap((seed) => buildReviewQuestions(ALL, c, mulberry32(seed))).map((q) => q.kind);
    expect(new Set(unstaged)).toEqual(new Set(['listen', 'read']));
  });

  test('Growing phrases: the Arabic for the English, building it, who you would say it to, or one word typed', () => {
    const kinds = kindsFor(2);
    for (const k of kinds) expect(['toArabic', 'build', 'whoTo', 'type']).toContain(k);
    expect(kindsFor(2, false).has('type')).toBe(false);
    expect(kinds.has('whoTo')).toBe(true);
    expect(kinds.has('build')).toBe(true);
  });

  test('Strong and Mastered phrases are typed from memory, answered as a reply, or built', () => {
    for (const stage of [3, 4]) {
      const kinds = kindsFor(stage);
      for (const k of kinds) expect(['type', 'reply', 'build', 'toArabic']).toContain(k);
      expect(kinds.has('type')).toBe(true);
      expect(kinds.has('listen') || kinds.has('read')).toBe(false);
    }
  });

  test('with typing off, Strong phrases are never typed', () => {
    const kinds = kindsFor(3, false);
    expect(kinds.has('type')).toBe(false);
    expect(kinds.has('build') || kinds.has('toArabic')).toBe(true);
  });

  test('a Strong phrase that answers a prompt can be asked as "pick the right reply"', () => {
    const replies = SEEDS.flatMap((seed) =>
      [0, 1, 2].flatMap((pad) =>
        buildReviewQuestions([...ALL.slice(0, pad), 'u1-da-nourek'], c, mulberry32(seed), { stageOf: at(3) }),
      ),
    ).filter((q) => q.kind === 'reply');
    expect(replies.length).toBeGreaterThan(0);
    for (const q of replies) {
      if (q.kind !== 'reply') continue;
      expect(q.promptId).toBe('u1-nawwarti');
      expect(subjectIds(q)).toEqual(['u1-da-nourek']);
    }
  });

  test('no phrase is dropped when its stage has no question that fits it', () => {
    for (const stage of [1, 2, 3])
      for (const seed of SEEDS)
        expect(buildReviewQuestions(ALL, c, mulberry32(seed), { stageOf: at(stage) }).flatMap(subjectIds).sort()).toEqual([...ALL].sort());
  });
});

describe('lessonSteps', () => {
  test('two cards, then a quick listening question on one of them', () => {
    for (const seed of SEEDS) {
      const steps = lessonSteps(l1, c, mulberry32(seed));
      expect(steps.map((s) => s.kind)).toEqual(['teach', 'teach', 'check']);
      expect(steps[0]).toEqual({ kind: 'teach', ids: ['u1-ezzayek', 'u1-ezzayak', 'u1-ezzayoko'] });
      expect(steps[1]).toEqual({ kind: 'teach', ids: ['u1-hamdulillah'] });
      const q = steps[2].kind === 'check' ? steps[2].q : null;
      expect(q?.kind).toBe('listen');
      expect(['u1-ezzayek', 'u1-ezzayak', 'u1-ezzayoko', 'u1-hamdulillah']).toContain(subjectIds(q!)[0]);
    }
  });
});
