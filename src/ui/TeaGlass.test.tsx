import { act, render, screen } from '@testing-library/preact';
import { afterEach, expect, test, vi } from 'vitest';
import { SugarCubes, TeaGlass } from './TeaGlass';

const levelOf = (c: Element) => (c.querySelector('.tea-level') as SVGElement).style.transform;

afterEach(() => {
  vi.useRealTimers();
  document.documentElement.classList.remove('calm');
});

test("the glass says today's XP toward the full 40, the glasses so far and the sugar cubes", () => {
  render(<TeaGlass xp={25} glasses={3} cubes={4} />);
  expect(screen.getByRole('img', { name: "Today's glass: 25 of 40 XP. 3 glasses of tea so far. 4 sugar cubes" })).toBeTruthy();
  render(<TeaGlass xp={0} />);
  expect(screen.getByRole('img', { name: "Today's glass: 0 of 40 XP" })).toBeTruthy();
});

test('mint and steam come once the glass is full, not before', () => {
  const { container, rerender } = render(<TeaGlass xp={39} />);
  expect(container.querySelector('.tea-mint')).toBeNull();
  expect(container.querySelector('.tea-steam')).toBeNull();
  rerender(<TeaGlass xp={40} />);
  expect(container.querySelector('.tea-mint')).toBeTruthy();
  expect(container.querySelector('.tea-steam')).toBeTruthy();
  expect(screen.getByRole('img', { name: "Today's glass: 40 of 40 XP, full, with mint" })).toBeTruthy();
});

test('steam is three soft wisps', () => {
  const { container } = render(<TeaGlass xp={40} />);
  expect(container.querySelectorAll('.tea-steam path')).toHaveLength(3);
});

test('one thing moves at a time: steam waits for the pour, and for the sugar cube to land', () => {
  const wait = (c: Element) => (c.querySelector('.tea-glass') as SVGElement).style.getPropertyValue('--steam-wait');
  expect(wait(render(<TeaGlass xp={40} />).container)).toBe('300ms');
  expect(wait(render(<TeaGlass xp={40} from={40} />).container)).toBe('300ms'); // nothing to pour
  expect(wait(render(<TeaGlass xp={40} from={20} delay={450} />).container)).toBe('1650ms'); // 450 + the 1200 ms pour
  expect(wait(render(<TeaGlass xp={40} from={20} delay={400} drop />).container)).toBe('2950ms'); // the splash ends
});

test('it pours from the XP before a finish to the XP after, once the delay has passed', () => {
  vi.useFakeTimers();
  const { container } = render(<TeaGlass xp={30} from={10} delay={450} />);
  expect(levelOf(container)).toBe('translateY(275.75px)'); // a quarter full: 336 - 0.25 × 241
  act(() => {
    vi.advanceTimersByTime(450);
  });
  expect(levelOf(container)).toBe('translateY(155.25px)'); // three quarters
});

test('calm: the level is set straight away and no cube falls', () => {
  document.documentElement.classList.add('calm');
  const { container } = render(<TeaGlass xp={40} from={20} drop />);
  expect(levelOf(container)).toBe('translateY(95px)');
  expect(container.querySelector('.cube-fall')).toBeNull();
});

test('a sugar cube falls in, splashes and dissolves when the glass fills', () => {
  const { container, rerender } = render(<TeaGlass xp={40} />);
  expect(container.querySelector('.cube-fall')).toBeNull();
  rerender(<TeaGlass xp={40} drop />);
  expect(container.querySelector('.cube-fall')).toBeTruthy();
  expect(container.querySelector('.splash')).toBeTruthy();
  expect(container.querySelector('.cube-dissolve')).toBeTruthy();
});

test('sugar cubes draw up to five, and say nothing to a screen reader', () => {
  const { container } = render(<SugarCubes count={9} size={30} />);
  expect(container.querySelectorAll('.sugar-cube')).toHaveLength(5);
  expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
});
