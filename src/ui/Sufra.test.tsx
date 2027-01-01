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

test('the table has ten places, one per unit: the dish of each finished unit, an empty plate for the rest', () => {
  renderWithApp(<SufraScreen />, { content: c, progress: make(unit1Done) });
  expect(screen.getByRole('heading', { name: '1 of 10 dishes' })).toBeTruthy();
  const table = screen.getByRole('list', { name: 'The sufra' });
  const places = within(table).getAllByRole('listitem');
  expect(places).toHaveLength(10);
  expect(within(places[0]).getByRole('img', { name: 'Koshari' })).toBeTruthy();
  expect(places[1].textContent).toMatch(/Unit 2/);
  expect(within(places[1]).queryByRole('img')).toBeNull();
  expect(places[9].textContent).toMatch(/Unit 10/);
});

test('tapping a dish shows its name, what it is and its Masri line', () => {
  renderWithApp(<SufraScreen />, { content: c, progress: make(unit1Done) });
  fireEvent.click(screen.getByRole('button', { name: 'Koshari' }));
  const shown = screen.getByRole('region', { name: 'Koshari' });
  expect(within(shown).getByText('ahlan beeki 3ala es-sofra!')).toBeTruthy();
  expect(within(shown).getByText('كشري')).toBeTruthy();
  expect(within(shown).getByText(/Cairo's favourite street food/)).toBeTruthy();
});

test('a dish that has just arrived lands on its place with a gold ring, and is the one shown', () => {
  renderWithApp(<SufraScreen arriving="dish-koshari" />, { content: c, progress: make(unit1Done) });
  const places = within(screen.getByRole('list', { name: 'The sufra' })).getAllByRole('listitem');
  expect(places[0].classList.contains('arrive')).toBe(true);
  expect(places[1].classList.contains('arrive')).toBe(false);
  expect(screen.getByRole('region', { name: 'Koshari' })).toBeTruthy();
});

test('an empty table says how its first dish arrives', () => {
  renderWithApp(<SufraScreen />, { content: c });
  expect(screen.getByText(/Finish a unit's lessons and chat/)).toBeTruthy();
});

test('postcards: earned ones turn over to their greeting, the rest say how to earn them', () => {
  renderWithApp(<SufraScreen />, { content: c, progress: make({ badges: { week: '2026-12-12' } }) });
  // Three here: the Aswan postcard is for Unit 2's chat, and this Unit 2 has none.
  const cards = screen.getByRole('region', { name: 'Postcards 1 of 3' });
  const alex = within(cards).getByRole('button', { name: /A week of tea/ });
  expect(alex.textContent).toMatch(/Earned 12 December/);
  expect(alex.getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(alex);
  expect(alex.getAttribute('aria-pressed')).toBe('true');
  expect(within(alex).getByText('el-ba7r 7elw awi en-naharda!')).toBeTruthy();
  expect(within(alex).getByText('bosat, Dina')).toBeTruthy();
  const locked = within(cards).getByText('50 phrases').closest('li') as HTMLElement;
  expect(locked.classList.contains('locked')).toBe(true);
  expect(locked.textContent).toMatch(/Your first 50 phrases learned/);
  expect(within(locked).queryByRole('button')).toBeNull();
});

test('drinks: the rest say how to earn them', () => {
  renderWithApp(<SufraScreen />, { content: c });
  const drinks = screen.getByRole('region', { name: 'Drinks 0 of 6' });
  const locked = within(drinks).getByText('A month of tea').closest('li') as HTMLElement;
  expect(locked.classList.contains('locked')).toBe(true);
  expect(locked.textContent).toMatch(/30 glasses of tea/);
});

test('the counts: breakfast plates and sugar cubes, which are never taken away', () => {
  renderWithApp(<SufraScreen />, { content: c, progress: make({ xpByDay: { '2026-12-01': 45, '2026-12-03': 40, '2026-12-14': 12 } }) });
  expect(screen.getByLabelText('2 sugar cubes')).toBeTruthy();
  expect(screen.getByLabelText('0 breakfast plates')).toBeTruthy();
});

test('a breakfast plate she has earned stays on the count after a phrase in it lapses', () => {
  renderWithApp(<SufraScreen />, { content: c, progress: make({ plates: { u1l1: '2026-12-10' } }) });
  expect(screen.getByLabelText('1 breakfast plate')).toBeTruthy();
});

const daysFull = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`2026-11-${String(i + 1).padStart(2, '0')}`, 45]));

test('golden cubes and plates from Tata show once she has them; before that nothing hints at them', () => {
  const none = renderWithApp(<SufraScreen />, { content: c, progress: make({ xpByDay: daysFull(3) }) });
  expect(none.container.textContent).not.toMatch(/gold|from tata/i);
  none.unmount();
  const some = renderWithApp(<SufraScreen />, { content: c, progress: make({ xpByDay: daysFull(9), kitchen: { tea: { day: TODAY, n: 4 } } }) });
  expect(screen.getByLabelText('9 sugar cubes')).toBeTruthy();
  expect(screen.getByLabelText('2 of them golden').querySelector('img')?.getAttribute('src')).toMatch(/kitchen-cube-gold/);
  const plates = within(screen.getByRole('region', { name: 'From Tata' }));
  expect(plates.getByRole('link', { name: /Gollash/ }).getAttribute('href')).toBe('#/cookbook/gollash');
  expect(plates.getAllByRole('link')).toHaveLength(1);
  // Nothing hints at the plate still to come (the kitchen's own "1 of 2 made" is elsewhere on the page).
  expect(some.container.textContent).not.toMatch(/kahk/i);
  expect(screen.getByRole('region', { name: 'From Tata' }).textContent).not.toMatch(/\d of \d/);
});

test('her tray: a gold-rimmed glass for each phrase she has said for real, and a quiet way to add one', () => {
  const { unmount } = renderWithApp(<SufraScreen />, { content: c, progress: make(unit1Done) });
  expect(screen.getByRole('link', { name: /Said one for real/ }).getAttribute('href')).toBe('#/said');
  unmount();
  renderWithApp(<SufraScreen />, { content: c, progress: make({ ...unit1Done, said: { 'u1-ezzayek': TODAY, gone: TODAY } }) });
  const tray = within(screen.getByRole('region', { name: 'Said for real' }));
  const glasses = tray.getAllByRole('listitem');
  expect(glasses).toHaveLength(1);
  expect(within(glasses[0]).getByRole('link').getAttribute('href')).toBe('#/said/u1-ezzayek');
  expect(tray.getByRole('link', { name: 'Add another' }).getAttribute('href')).toBe('#/said');
});
