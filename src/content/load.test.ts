import { describe, expect, test } from 'vitest';
import { dump, load } from 'js-yaml';
import castYaml from './__fixtures__/cast.yaml?raw';
import miniYaml from './__fixtures__/mini.yaml?raw';
import { buildContent, normalizeArabic, validateContent } from './load';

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
