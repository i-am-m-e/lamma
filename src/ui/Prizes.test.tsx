import { existsSync } from 'node:fs';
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

function flow(prizes: SummaryPrizes, final = { label: 'One more', href: '#/lesson/u1l2' }, rest = { label: 'Done for now', href: '#/' }) {
  return renderWithApp(
    <PrizeFlow prizes={prizes} glasses={4} final={final} rest={rest} summary={(ways) => <main>{ways}</main>} />,
    { content, progress: named },
  );
}

test('with nothing won, the summary offers one more or done for now, side by side', () => {
  flow(none);
  expect(screen.getByRole('link', { name: 'Done for now' }).parentElement!.className).toBe('btn-pair');
  expect(screen.getByRole('link', { name: 'Done for now' }).getAttribute('href')).toBe('#/');
  expect(screen.getByRole('link', { name: 'One more' }).getAttribute('href')).toBe('#/lesson/u1l2');
});

test('a full glass: See what you earned, then the cube drops in with sokkar zeyada, then the next step', () => {
  flow({ ...none, to: 42, full: true, cubes: 5 });
  fireEvent.click(screen.getByRole('button', { name: 'See what you earned' }));
  expect(screen.getByRole('heading', { name: "Today's glass is full" })).toBeTruthy();
  expect(screen.getByText("That's 4 glasses of tea so far.")).toBeTruthy();
  expect(screen.getByRole('img', { name: /^Today's glass: 40 of 40 XP, full, with mint/ })).toBeTruthy();
  expect(screen.getByLabelText('5 sugar cubes')).toBeTruthy();
  expect(screen.getByText('sokkar zeyada!')).toBeTruthy();
  expect(screen.getByText('Missing a day never takes a cube away.')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'One more' }).getAttribute('href')).toBe('#/lesson/u1l2');
  expect(screen.getByRole('link', { name: 'Done for now' }).getAttribute('href')).toBe('#/');
});

test("the very first full glass says so", () => {
  flow({ ...none, to: 42, full: true, cubes: 1 });
  fireEvent.click(screen.getByRole('button', { name: 'See what you earned' }));
  expect(screen.getByText("That's your first full glass.")).toBeTruthy();
});

test('a golden cube falls like any other, and is only spoken of once it has landed', () => {
  vi.useFakeTimers();
  const { container } = flow({ ...none, to: 42, full: true, cubes: 4, golden: true });
  expect(container.textContent).not.toMatch(/gold/i);
  fireEvent.click(screen.getByRole('button', { name: 'See what you earned' }));
  expect(container.querySelector('.cube-fall image')).toBeTruthy();
  expect(container.textContent).not.toMatch(/gold/i);
  act(() => void vi.advanceTimersByTime(5000));
  const find = within(screen.getByLabelText('A golden sugar cube! 4 sugar cubes now'));
  expect(find.getByText('A golden sugar cube!')).toBeTruthy();
  expect(container.querySelector('.cube-pill img')?.getAttribute('src')).toMatch(/kitchen-cube-gold/);
  expect(existsSync('public/art/kitchen-cube-gold.webp')).toBe(true);
});

test('a golden cube is hers to keep: it never dissolves in the tea', () => {
  vi.useFakeTimers();
  const { container } = flow({ ...none, to: 42, full: true, cubes: 4, golden: true });
  fireEvent.click(screen.getByRole('button', { name: 'See what you earned' }));
  expect(container.querySelector('.cube-fall image')?.getAttribute('href')).toMatch(/kitchen-cube-gold/);
  expect(container.querySelector('.cube-dissolve')).toBeNull();
});

test('an ordinary cube says nothing of golden ones', () => {
  vi.useFakeTimers();
  const { container } = flow({ ...none, to: 42, full: true, cubes: 5 });
  fireEvent.click(screen.getByRole('button', { name: 'See what you earned' }));
  act(() => void vi.advanceTimersByTime(5000));
  expect(container.querySelector('.gold')).toBeNull();
  expect(container.textContent).not.toMatch(/gold/i);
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
  expect(screen.getByText('For 7 glasses of tea.')).toBeTruthy();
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
  // The last prize ends as the summary would: stopping is as easy as carrying on.
  expect(screen.getByRole('link', { name: 'One more' }).getAttribute('href')).toBe('#/lesson/u1l2');
  expect(screen.getByRole('link', { name: 'Done for now' })).toBeTruthy();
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

test('stat tiles show their numbers straight away: nothing counts up beside the pouring tea', () => {
  const { container } = renderWithApp(<StatTiles tiles={[{ value: 16, label: 'reviewed' }, { value: 94, label: 'right first try', unit: '%' }, { value: 5, label: 'stronger', plus: true }]} />, { content });
  expect(screen.getByLabelText('16 reviewed')).toBeTruthy();
  expect(screen.getByLabelText('94% right first try')).toBeTruthy();
  expect(screen.getByLabelText('5 stronger')).toBeTruthy();
  expect([...container.querySelectorAll('b')].map((b) => b.textContent)).toEqual(['16', '94%', '+5']);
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
