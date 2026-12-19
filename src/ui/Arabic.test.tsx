import { fireEvent, screen } from '@testing-library/preact';
import { dump } from 'js-yaml';
import { expect, test } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { defaultProgress } from '../domain/progress';
import { Arabic } from './Arabic';
import { renderWithApp } from './testing';

const c = buildContent(castYaml, [miniYaml]);

test('tapping a word in the glossary shows its meaning; tapping again hides it', () => {
  renderWithApp(<Arabic text="الحمد لله" tr="el-7amdulillah" />, { content: c });
  fireEvent.click(screen.getByRole('button', { name: 'الحمد' }));
  expect(screen.getByRole('tooltip').textContent).toMatch(/praise/);
  fireEvent.click(screen.getByRole('button', { name: 'الحمد' }));
  expect(screen.queryByRole('tooltip')).toBeNull();
});

test("a tapped word shows its own unit's meaning when a later unit spells a word the same way", () => {
  const later = dump({ n: 2, title: 'Later', glossary: [{ ar: 'الحمد', tr: 'el-7amd', en: 'a later meaning' }] });
  renderWithApp(<Arabic text="الحمد لله" unit={1} />, { content: buildContent(castYaml, [miniYaml, later]) });
  fireEvent.click(screen.getByRole('button', { name: 'الحمد' }));
  expect(screen.getByRole('tooltip').textContent).toMatch(/praise/);
});

test('a word with no glossary entry shows nothing', () => {
  renderWithApp(<Arabic text="كلمة جديدة" />, { content: c });
  fireEvent.click(screen.getByRole('button', { name: 'كلمة' }));
  expect(screen.queryByRole('tooltip')).toBeNull();
});

test('punctuation and vowel marks do not stop the lookup', () => {
  renderWithApp(<Arabic text="ده نورِك!" />, { content: c });
  fireEvent.click(screen.getByRole('button', { name: 'نورِك!' }));
  expect(screen.getByRole('tooltip').textContent).toMatch(/your light/);
});

test('helper "always" shows the Latin letters', () => {
  renderWithApp(<Arabic text="الحمد لله" tr="el-7amdulillah" helper="always" />, { content: c });
  expect(screen.getByText('el-7amdulillah')).toBeTruthy();
});

test('helper "tap" hides the Latin letters until asked', () => {
  renderWithApp(<Arabic text="الحمد لله" tr="el-7amdulillah" helper="tap" />, { content: c });
  expect(screen.queryByText('el-7amdulillah')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Show helper/ }));
  expect(screen.getByText('el-7amdulillah')).toBeTruthy();
});

test('helper "off" never shows the Latin letters', () => {
  renderWithApp(<Arabic text="الحمد لله" tr="el-7amdulillah" helper="off" />, { content: c });
  expect(screen.queryByText('el-7amdulillah')).toBeNull();
  expect(screen.queryByRole('button', { name: /Show helper/ })).toBeNull();
});

test('without an override, the helper follows her setting', () => {
  const progress = { ...defaultProgress(), settings: { ...defaultProgress().settings, helper: 'off' as const } };
  renderWithApp(<Arabic text="الحمد لله" tr="el-7amdulillah" />, { content: c, progress });
  expect(screen.queryByText('el-7amdulillah')).toBeNull();
});
