import { describe, expect, test } from 'vitest';
import { dump, load } from 'js-yaml';
import castYaml from './__fixtures__/cast.yaml?raw';
import miniYaml from './__fixtures__/mini.yaml?raw';
import { buildContent, lookupGloss, normalizeArabic, validateContent } from './load';

/** Parse the mini unit, let the test change it, and dump it back to YAML. */
function mutated(change: (unit: any) => void): string {
  const unit = load(miniYaml) as any;
  change(unit);
  return dump(unit);
}

function problemsFor(change: (unit: any) => void): string[] {
  return validateContent(buildContent(castYaml, [mutated(change)]));
}

describe('buildContent', () => {
  test('fills unit, lesson and by defaults from position', () => {
    const c = buildContent(castYaml, [miniYaml]);
    expect(c.phrases['u1-ezzayek']).toMatchObject({ unit: 1, lesson: 1, by: 'me', to: 'f' });
    expect(c.phrases['u1-nawwarti']).toMatchObject({ unit: 1, lesson: 2, by: 'tata' });
    expect(c.units[0].lessons[1].id).toBe('u1l2');
    expect(c.units[0].lessons[0].phraseIds).toEqual(['u1-ezzayek', 'u1-ezzayak', 'u1-ezzayoko', 'u1-hamdulillah']);
    expect(c.units[0].dialogue?.unit).toBe(1);
    expect(c.cast.samia.name).toBe('Khalto Samia');
  });

  test('glossary lookups ignore hamza shapes and tashkeel', () => {
    const c = buildContent(castYaml, [miniYaml]);
    expect(c.glossary.get(normalizeArabic('ازيك'))?.en).toBe('how are you (to a woman)');
  });

  // Two units can spell different words the same way once vowel marks are gone (سلّمي "say hi" and سلمى "Salma").
  const laterUnit = dump({ n: 2, title: 'Later', glossary: [{ ar: 'الحمد', tr: 'el-7amd', en: 'a later meaning' }] });

  test("a word is looked up in its own unit's glossary first", () => {
    const c = buildContent(castYaml, [miniYaml, laterUnit]);
    expect(lookupGloss(c, 'الحمد', 1)?.en).toBe('praise');
    expect(lookupGloss(c, 'الحمد', 2)?.en).toBe('a later meaning');
  });

  test("a word missing from its unit falls back to the earliest unit's meaning, whatever the file order", () => {
    expect(lookupGloss(buildContent(castYaml, [miniYaml, laterUnit]), 'الحمد')?.en).toBe('praise');
    expect(lookupGloss(buildContent(castYaml, [laterUnit, miniYaml]), 'الحمد')?.en).toBe('praise');
    expect(lookupGloss(buildContent(castYaml, [miniYaml, laterUnit]), 'الحمد', 3)?.en).toBe('praise');
  });
});

describe('validateContent', () => {
  test('the valid fixture has no problems', () => {
    expect(validateContent(buildContent(castYaml, [miniYaml]))).toEqual([]);
  });

  test('flags a duplicate phrase id', () => {
    const problems = problemsFor((u) => { u.lessons[1].phrases[0].id = 'u1-ezzayek'; });
    expect(problems.some((p) => p.includes('u1-ezzayek') && /duplicate/i.test(p))).toBe(true);
  });

  test('flags a forms link that only points one way', () => {
    const problems = problemsFor((u) => { u.lessons[0].phrases[2].forms = ['u1-ezzayek']; });
    expect(problems.some((p) => p.includes('u1-ezzayak') && p.includes('u1-ezzayoko'))).toBe(true);
  });

  test('flags a reply to a phrase that does not exist', () => {
    const problems = problemsFor((u) => { u.lessons[1].phrases[0].replies = ['u1-nope']; });
    expect(problems.some((p) => p.includes('u1-nope'))).toBe(true);
  });

  test('flags an unknown speaker and an unknown by', () => {
    const problems = problemsFor((u) => {
      u.dialogue.lines[0].speaker = 'uncle';
      u.lessons[0].phrases[3].by = 'grandpa';
    });
    expect(problems.some((p) => p.includes('uncle'))).toBe(true);
    expect(problems.some((p) => p.includes('grandpa'))).toBe(true);
  });

  test('flags empty Arabic, helper or English, and an invalid audience', () => {
    const problems = problemsFor((u) => {
      u.lessons[0].phrases[0].en = '';
      u.lessons[0].phrases[1].tr = ' ';
      u.lessons[0].phrases[2].to = 'everyone';
    });
    expect(problems.some((p) => p.includes('u1-ezzayek') && p.includes('en'))).toBe(true);
    expect(problems.some((p) => p.includes('u1-ezzayak') && p.includes('tr'))).toBe(true);
    expect(problems.some((p) => p.includes('u1-ezzayoko') && p.includes('everyone'))).toBe(true);
  });

  test('flags wrong options on a family line, and a learner line without exactly 2', () => {
    const problems = problemsFor((u) => {
      u.dialogue.lines[0].wrong = [{ ar: 'x', tr: 'x' }, { ar: 'y', tr: 'y' }];
      u.dialogue.lines[1].wrong = [{ ar: 'x', tr: 'x' }];
    });
    expect(problems.some((p) => p.includes('l01'))).toBe(true);
    expect(problems.some((p) => p.includes('l02'))).toBe(true);
  });

  /** The mini chat, with a second right reply (l03) and a line that only follows from it (l04). */
  const withChoice = (u: any) => {
    const [first, hers] = u.dialogue.lines;
    hers.or = ['l03'];
    hers.wrong = [{ ar: 'x', tr: 'x' }];
    u.dialogue.lines = [
      first,
      hers,
      { id: 'l03', speaker: 'me', ar: 'شكرا', tr: 'shokran', en: 'Thanks' },
      { id: 'l04', speaker: 'tata', ar: 'العفو', tr: 'el-3afw', en: 'Welcome', after: 'l03' },
    ];
    u.dialogue.tip = 'A host always says it first.';
  };

  test('a chat can offer two right replies, lines that follow from one of them, and a tip', () => {
    const c = buildContent(castYaml, [mutated(withChoice)]);
    expect(validateContent(c)).toEqual([]);
    const d = c.units[0].dialogue!;
    expect(d.lines.map((l) => [l.id, l.or, l.after])).toEqual([
      ['l01', undefined, undefined],
      ['l02', ['l03'], undefined],
      ['l03', undefined, undefined],
      ['l04', undefined, 'l03'],
    ]);
    expect(d.tip).toBe('A host always says it first.');
  });

  test.each([
    ['the other reply is missing', (u: any) => { u.dialogue.lines[1].or = ['l09']; }, /l02.*l09/],
    ['the other reply is not right after it', (u: any) => { u.dialogue.lines.splice(2, 0, u.dialogue.lines.pop()); }, /l02.*l03/],
    ['the other reply is not hers', (u: any) => { u.dialogue.lines[2].speaker = 'tata'; }, /l02.*l03/],
    ['the turn has two wrong replies', (u: any) => { u.dialogue.lines[1].wrong.push({ ar: 'y', tr: 'y' }); }, /l02.*exactly 1/],
    ['the other reply has wrong ones too', (u: any) => { u.dialogue.lines[2].wrong = [{ ar: 'y', tr: 'y' }]; }, /l03/],
    ['a line follows from one she never picks between', (u: any) => { u.dialogue.lines[3].after = 'l01'; }, /l04.*l01/],
    ['a line follows from a later one', (u: any) => { u.dialogue.lines[0].after = 'l03'; }, /l01.*l03/],
  ])('flags a choice where %s', (_, breakIt, problem) => {
    const problems = problemsFor((u) => {
      withChoice(u);
      breakIt(u);
    });
    expect(problems.some((p) => problem.test(p)), problems.join('; ')).toBe(true);
  });

  test('a stranger is marked in the cast', () => {
    const c = buildContent(`${castYaml}\nwaiter: { name: The waiter, ar: الجرسون, gender: m, stranger: true, voice: Omar }\n`, [miniYaml]);
    expect(c.cast.waiter.stranger).toBe(true);
    expect(c.cast.tata.stranger).toBeUndefined();
  });

  test('flags a dialogue question whose answer is out of range', () => {
    const problems = problemsFor((u) => { u.dialogue.questions[0].answer = 3; });
    expect(problems.some((p) => /question/i.test(p))).toBe(true);
  });

  test('with a clip index, flags every phrase and line without its audio', () => {
    const c = buildContent(castYaml, [miniYaml]);
    const have = new Set(['p/u1-ezzayek', 'p/u1-ezzayak', 'p/u1-ezzayoko', 'p/u1-hamdulillah', 'p/u1-nawwarti', 'd/u1-dlg/l01']);
    const problems = validateContent(c, have);
    expect(problems).toHaveLength(2);
    expect(problems.some((p) => p.includes('p/u1-da-nourek'))).toBe(true);
    expect(problems.some((p) => p.includes('d/u1-dlg/l02'))).toBe(true);
  });
});

describe('normalizeArabic', () => {
  test('ignores hamza shapes, shadda and punctuation', () => {
    expect(normalizeArabic('إزيّك؟')).toBe(normalizeArabic('ازيك'));
  });
  test('unifies alef maqsura and strips tatweel', () => {
    expect(normalizeArabic('سلمى')).toBe(normalizeArabic('سلمي'));
    expect(normalizeArabic('شـكرا')).toBe('شكرا');
  });
  test('keeps different words different', () => {
    expect(normalizeArabic('نورك')).not.toBe(normalizeArabic('نورتي'));
  });
});
