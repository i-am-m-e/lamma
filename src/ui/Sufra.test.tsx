import { fireEvent, screen, within } from '@testing-library/preact';
import { expect, test } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { defaultProgress, type Progress } from '../domain/progress';
import { SufraScreen } from './Sufra';
import { plainUnitYaml, renderWithApp } from './testing';

const c = buildContent(castYaml, [miniYaml, plainUnitYaml(2, 3)]);
const TODAY = '2026-12-14';
const make = (over: Partial<Progress> = {}): Progress => ({ ...defaultProgress(), ...over });
const unit1Done = { lessonsDone: { u1l1: TODAY, u1l2: TODAY }, dialoguesDone: { 'u1-dlg': TODAY } };

test('the table has a place per unit: the dish of each finished unit, an empty plate for the rest', () => {
  renderWithApp(<SufraScreen />, { content: c, progress: make(unit1Done) });
  const table = screen.getByRole('list', { name: 'The sufra' });
  const places = within(table).getAllByRole('listitem');
  expect(places).toHaveLength(2);
  expect(within(places[0]).getByRole('img', { name: 'Ful medames' })).toBeTruthy();
  expect(places[1].textContent).toMatch(/Unit 2/);
  expect(within(places[1]).queryByRole('img')).toBeNull();
});

test('tapping a dish shows its name and Masri line', () => {
  renderWithApp(<SufraScreen />, { content: c, progress: make(unit1Done) });
  fireEvent.click(screen.getByRole('button', { name: 'Ful medames' }));
  const shown = screen.getByRole('region', { name: 'Ful medames' });
  expect(within(shown).getByText('bel-hana wel-shefa')).toBeTruthy();
  expect(within(shown).getByText('فول مدمس')).toBeTruthy();
});

test('an empty table says how its first dish arrives', () => {
  renderWithApp(<SufraScreen />, { content: c });
  expect(screen.getByText(/Finish a unit's lessons and chat/)).toBeTruthy();
});

test('drinks and postcards: earned ones flip to their Masri line, the rest say how to earn them', () => {
  renderWithApp(<SufraScreen />, { content: c, progress: make({ badges: { week: '2026-12-12' } }) });
  const gallery = screen.getByRole('region', { name: 'Drinks and postcards' });
  const tea = within(gallery).getByRole('button', { name: /First week/ });
  expect(tea.textContent).toMatch(/Earned 12 December/);
  expect(tea.getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(tea);
  expect(tea.getAttribute('aria-pressed')).toBe('true');
  expect(within(tea).getByText('teshrabi shai?')).toBeTruthy();
  const locked = within(gallery).getByText('A month of tea').closest('li') as HTMLElement;
  expect(locked.classList.contains('locked')).toBe(true);
  expect(locked.textContent).toMatch(/A 30-day streak/);
  expect(within(locked).queryByRole('button')).toBeNull();
});
