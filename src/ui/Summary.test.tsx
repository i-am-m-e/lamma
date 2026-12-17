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

test('the summary pours the glass from before to after, with the glass line beside it', () => {
  const { container } = summary({ full: false, from: 10, to: 30, cubes: 1, postcards: [], drinks: [], plates: [] });
  expect(screen.getByLabelText(/^Today: 30 of 40 XP; the streak is safe/)).toBeTruthy();
  expect(container.querySelector('.summary-glass')?.textContent).toContain('Streak safe · 30 of 40 XP today');
  expect(screen.queryByText('A sugar cube for today')).toBeNull();
});

test("making today's goal drops a sugar cube into the glass", () => {
  const { container } = summary({ full: true, from: 10, to: 40, cubes: 1, postcards: [], drinks: [], plates: [] });
  expect(screen.getByText('A sugar cube for today')).toBeTruthy();
  expect(container.querySelector('.cube-drop')).toBeTruthy();
});

test('finishing a unit slides its dish onto the sufra, with its Masri line', () => {
  summary({ unit: 1, dish: dishFor(1), full: false, from: 10, to: 30, cubes: 0, postcards: [], drinks: [], plates: [] });
  const dish = screen.getByRole('region', { name: 'A new dish for your sufra' });
  expect(within(dish).getByText('Koshari')).toBeTruthy();
  expect(within(dish).getByText('teslam edek')).toBeTruthy();
  expect(within(dish).getByText('Bless your hands (to the cook)')).toBeTruthy();
  expect(within(dish).getByRole('img', { name: 'Koshari' }).getAttribute('src')).toMatch(/art\/dish-koshari\.webp$/);
  expect(within(dish).getByRole('link', { name: 'See your sufra' }).getAttribute('href')).toBe('#/sufra');
});

test('a new achievement comes as its drink or postcard, with its Masri line', () => {
  renderWithApp(<NewBadges ids={['month', 'week']} />, { content });
  const fresh = screen.getByRole('region', { name: 'New achievements' });
  expect(within(fresh).getByText('A month of tea')).toBeTruthy();
  expect(within(fresh).getByRole('img', { name: 'Ahwa mazbout' }).getAttribute('src')).toMatch(/art\/drink-ahwa\.webp$/);
  expect(within(fresh).getByText('ahwetek eh?')).toBeTruthy();
  expect(within(fresh).getByRole('img', { name: 'Alexandria' })).toBeTruthy();
});
