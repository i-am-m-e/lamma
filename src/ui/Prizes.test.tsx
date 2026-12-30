import { act, fireEvent, screen, within } from '@testing-library/preact';
import { afterEach, expect, test, vi } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { badgePrize, dishFor, type SummaryPrizes } from '../domain/prizes';
import { defaultProgress } from '../domain/progress';
import { PlateToast, PrizeFlow, StatTiles } from './Prizes';
import { clink } from './sfx';
import { renderWithApp } from './testing';

vi.mock('./sfx', () => ({ chime: vi.fn(), clink: vi.fn() }));

const content = buildContent(castYaml, [miniYaml]);
const none: SummaryPrizes = { from: 10, to: 30, full: false, cubes: 0, postcards: [], drinks: [], plates: [] };
const named = { ...defaultProgress(), settings: { ...defaultProgress().settings, name: 'Sam' } };

afterEach(() => {
  vi.useRealTimers();
  vi.mocked(clink).mockClear();
  document.documentElement.classList.remove('calm');
});

function flow(prizes: SummaryPrizes, final = { label: 'Next lesson', href: '#/lesson/u1l2' }) {
  return renderWithApp(
    <PrizeFlow prizes={prizes} streak={4} final={final} summary={(main) => (main.href ? <a href={main.href}>{main.label}</a> : <button onClick={main.onClick}>{main.label}</button>)} />,
    { content, progress: named },
  );
}

test('with nothing won, the summary keeps its own next step', () => {
  flow(none);
  expect(screen.getByRole('link', { name: 'Next lesson' }).getAttribute('href')).toBe('#/lesson/u1l2');
});

test('a full glass: See what you earned, then the cube drops in with sokkar zeyada, then the next step', () => {
  flow({ ...none, to: 42, full: true, cubes: 5 });
  fireEvent.click(screen.getByRole('button', { name: 'See what you earned' }));
  expect(screen.getByRole('heading', { name: "Today's glass is full" })).toBeTruthy();
  expect(screen.getByText("That's 4 days of tea in a row.")).toBeTruthy();
  expect(screen.getByRole('img', { name: /^Today's glass: 40 of 40 XP, full, with mint/ })).toBeTruthy();
  expect(screen.getByLabelText('5 sugar cubes')).toBeTruthy();
  expect(screen.getByText('sokkar zeyada!')).toBeTruthy();
  expect(screen.getByText('Missing a day never takes a cube away.')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Next lesson' }).getAttribute('href')).toBe('#/lesson/u1l2');
});

test('the sugar cube clinks once, as it lands', () => {
  vi.useFakeTimers();
  flow({ ...none, to: 42, full: true, cubes: 5 });
  fireEvent.click(screen.getByRole('button', { name: 'See what you earned' }));
  act(() => void vi.advanceTimersByTime(2300));
  expect(clink).not.toHaveBeenCalled();
  act(() => void vi.advanceTimersByTime(5000));
  expect(clink).toHaveBeenCalledTimes(1);
  expect(clink).toHaveBeenCalledWith(true);
});

test('with Reduce Motion no cube falls, so nothing clinks', () => {
  vi.useFakeTimers();
  document.documentElement.classList.add('calm');
  flow({ ...none, to: 42, full: true, cubes: 5 });
  fireEvent.click(screen.getByRole('button', { name: 'See what you earned' }));
  act(() => void vi.advanceTimersByTime(5000));
  expect(clink).not.toHaveBeenCalled();
});

test('a postcard arrives, turns over on a tap to its greeting from its sender to her, and Keep it goes on', () => {
  flow({ ...none, postcards: [badgePrize('week')!], drinks: [badgePrize('month')!] });
  fireEvent.click(screen.getByRole('button', { name: 'See what you earned' }));
  expect(screen.getByRole('heading', { name: 'A postcard from Alexandria' })).toBeTruthy();
  expect(screen.getByText('For a 7-day streak.')).toBeTruthy();
  const card = screen.getByRole('button', { name: 'Turn the postcard over' });
  expect(card.getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(card);
  expect(card.getAttribute('aria-pressed')).toBe('true');
  const back = card.querySelector('.pc-back') as HTMLElement;
  expect(within(back).getByText('el-ba7r 7elw awi en-naharda!')).toBeTruthy();
  expect(within(back).getByText('bosat, Dina')).toBeTruthy();
  expect(within(back).getByText('To: Sam')).toBeTruthy();
  const collection = screen.getByRole('list', { name: 'Your postcards' });
  expect(within(collection).getAllByRole('listitem')).toHaveLength(4);
  fireEvent.click(screen.getByRole('button', { name: 'Keep it' }));
  expect(screen.getByRole('heading', { name: 'A month of tea' })).toBeTruthy();
  expect(screen.getByRole('img', { name: 'Ahwa' })).toBeTruthy();
  expect(screen.getByText('2ahwa mazboot?')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Keep it' }).getAttribute('href')).toBe('#/lesson/u1l2');
});

test('a new dish drops in, with its line, and Put it on the table goes to the sufra to land', () => {
  const { container } = flow({ ...none, unit: 1, dish: dishFor(1) });
  fireEvent.click(screen.getByRole('button', { name: 'See what you earned' }));
  expect(container.querySelector('.prize-hero')!.children).toHaveLength(1); // the dish by itself, nothing turning behind it
  expect(screen.getByText('Unit 1 complete · The greeting round')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'A new dish for your sufra!' })).toBeTruthy();
  expect(screen.getByRole('img', { name: 'Koshari' }).getAttribute('src')).toMatch(/art\/dish-koshari\.webp$/);
  expect(screen.getByText(/Cairo's favourite street food/)).toBeTruthy();
  expect(screen.getByText('bel-hana wesh-shefa')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Put it on the table' }).getAttribute('href')).toBe('#/sufra/dish-koshari');
});

test('stat tiles say their final numbers to a screen reader while they count up', () => {
  renderWithApp(<StatTiles tiles={[{ value: 16, label: 'reviewed' }, { value: 94, label: 'right first try', unit: '%' }, { value: 5, label: 'stronger', plus: true }]} />, { content });
  expect(screen.getByLabelText('16 reviewed')).toBeTruthy();
  expect(screen.getByLabelText('94% right first try')).toBeTruthy();
  expect(screen.getByLabelText('5 stronger')).toBeTruthy();
});

test('a breakfast plate toast slides in after a moment, then leaves', () => {
  vi.useFakeTimers();
  renderWithApp(<PlateToast lessons={['u1l1']} />, { content });
  expect(screen.queryByRole('status')).toBeNull();
  act(() => {
    vi.advanceTimersByTime(2600);
  });
  const toast = screen.getByRole('status');
  expect(toast.textContent).toContain('Breakfast plate: Arriving');
  expect(toast.textContent).toContain('fetar molook');
  act(() => {
    vi.advanceTimersByTime(4200 + 300);
  });
  expect(screen.queryByRole('status')).toBeNull();
});
