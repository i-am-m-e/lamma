import { expect, test } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { notesText } from './notes';

const unit2 = `n: 2
title: The family
titleAr: العيلة
lessons:
  - title: Who's who
    phrases:
      - { id: u2-mama, ar: ماما, tr: mama, en: Mom, to: any }
glossary: []
`;
const c = buildContent(castYaml, [miniYaml, unit2]);

test('notesText lists flagged phrase and dialogue line in the exact format, grouped by unit', () => {
  const text = notesText(c, {
    'd/u1-dlg/l02': { soundsOff: true },
    'p/u2-mama': { note: 'sounds like\nmaama' },
    'p/u1-ezzayek': { wrong: true, soundsOff: true, note: 'needs the shadda' },
    'p/u1-hamdulillah': { soundsOff: false },
  });
  expect(text).toBe(
    [
      'Unit 1: The greeting round',
      'u1-ezzayek | إزيك؟ | ezzayek? | ARABIC WRONG, SOUNDS OFF | note: needs the shadda',
      'u1-dlg/l02 | ده نورك | da nourek | SOUNDS OFF',
      '',
      'Unit 2: The family',
      'u2-mama | ماما | mama | note: sounds like maama',
    ].join('\n'),
  );
});

test('notesText with no flags → "No flags."', () => {
  expect(notesText(c, {})).toBe('No flags.');
  expect(notesText(c, { 'p/u1-ezzayek': { wrong: false, soundsOff: false, note: '  ' } })).toBe('No flags.');
});

test('a flag on something no longer in the lessons is still listed, by its id', () => {
  expect(notesText(c, { 'p/u1-gone': { wrong: true } })).toBe(['Other', 'p/u1-gone | ARABIC WRONG'].join('\n'));
});
