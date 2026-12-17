import { screen, within } from '@testing-library/preact';
import { expect, test } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { dishFor } from '../domain/prizes';
import { NewBadges } from './Badges';
import { Summary } from './Summary';
import { renderWithApp } from './testing';

const content = buildContent(castYaml, [miniYaml]);
const xp = { total: 20, base: 20, perfect: 0, runs: 0 };
const summary = (prizes?: Parameters<typeof Summary>[0]['prizes']) =>
  renderWithApp(<Summary title="Lesson complete" xp={xp} accuracy={1} bestRun={4} xpToday={30} prizes={prizes} />, { content });

const none = { from: 10, to: 30, full: false, cubes: 0, postcards: [], drinks: [], plates: [] };

test('the summary pours the glass from before to after, with the glass line under the numbers', () => {
  summary(none);
  expect(screen.getByRole('img', { name: /^Today's glass: 30 of 40 XP/ })).toBeTruthy();
  expect(screen.getByText('Streak safe · 30 of 40 XP today')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('#/');
});

test('the numbers come as tiles that say their final values', () => {
  summary(none);
  expect(screen.getByLabelText('4 best run')).toBeTruthy();
  expect(screen.getByLabelText('100% correct')).toBeTruthy();
  expect(screen.getByLabelText('20 XP')).toBeTruthy();
});

test('a finish that won something offers See what you earned in place of its next step', () => {
  summary({ ...none, to: 40, full: true, cubes: 1, unit: 1, dish: dishFor(1) });
  expect(screen.queryByRole('link', { name: 'Home' })).toBeNull();
  expect(screen.getByRole('button', { name: 'See what you earned' })).toBeTruthy();
});

test('a new achievement comes as its drink or postcard, with its Masri line', () => {
  renderWithApp(<NewBadges ids={['month', 'week']} />, { content });
  const fresh = screen.getByRole('region', { name: 'New achievements' });
  expect(within(fresh).getByText('A month of tea')).toBeTruthy();
  expect(within(fresh).getByRole('img', { name: 'Ahwa mazbout' }).getAttribute('src')).toMatch(/art\/drink-ahwa\.webp$/);
  expect(within(fresh).getByText('ahwetek eh?')).toBeTruthy();
  expect(within(fresh).getByRole('img', { name: 'Alexandria' })).toBeTruthy();
});
