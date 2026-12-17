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
  const { container } = summary({ cube: false, from: 10, cubes: 1, mint: false });
  expect(screen.getByLabelText(/^Today: 30 of 40 XP; the streak is safe/)).toBeTruthy();
  expect(container.querySelector('.summary-glass')?.textContent).toContain('Streak safe · 30 of 40 XP today');
  expect(screen.queryByText('A sugar cube for today')).toBeNull();
});

test("making today's goal drops a sugar cube into the glass", () => {
  const { container } = summary({ cube: true, from: 10, cubes: 1, mint: false });
  expect(screen.getByText('A sugar cube for today')).toBeTruthy();
  expect(container.querySelector('.cube-drop')).toBeTruthy();
});

test('finishing a unit slides its dish onto the sufra, with its Masri line', () => {
  summary({ dish: dishFor(1), cube: false, from: 10, cubes: 0, mint: false });
  const dish = screen.getByRole('region', { name: 'A new dish for your sufra' });
  expect(within(dish).getByText('Ful medames')).toBeTruthy();
  expect(within(dish).getByText('bel-hana wel-shefa')).toBeTruthy();
  expect(within(dish).getByText('Enjoy your meal!')).toBeTruthy();
  expect(within(dish).getByRole('img', { name: 'Ful medames' }).getAttribute('src')).toMatch(/art\/dish-ful\.webp$/);
  expect(within(dish).getByRole('link', { name: 'See your sufra' }).getAttribute('href')).toBe('#/sufra');
});

test('a new achievement comes as its drink or postcard, with its Masri line', () => {
  renderWithApp(<NewBadges ids={['week', 'unit-1']} />, { content });
  const fresh = screen.getByRole('region', { name: 'New achievements' });
  expect(within(fresh).getByText('First week')).toBeTruthy();
  expect(within(fresh).getByRole('img', { name: "Shai bel na'na'" }).getAttribute('src')).toMatch(/art\/drink-shai\.webp$/);
  expect(within(fresh).getByText('teshrabi shai?')).toBeTruthy();
  expect(within(fresh).getByRole('img', { name: 'A Cairo street corner' })).toBeTruthy();
});
