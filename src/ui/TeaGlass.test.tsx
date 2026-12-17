import { act, render, screen } from '@testing-library/preact';
import { expect, test } from 'vitest';
import { TeaGlass } from './TeaGlass';

const fillOf = (c: HTMLElement) => (c.querySelector('.tea-fill') as SVGElement).style.transform;

test('sugar cubes sit beside the glass, one for each day this week that met the goal', () => {
  const { container } = render(<TeaGlass xpToday={25} streak={3} cubes={3} />);
  expect(container.querySelectorAll('.cube')).toHaveLength(3);
  expect(screen.getByLabelText('Today: 25 of 40 XP; the streak is safe. Streak: 3 days. 3 sugar cubes this week')).toBeTruthy();
});

test('no cubes and no mint say nothing extra', () => {
  render(<TeaGlass xpToday={10} streak={1} />);
  expect(screen.getByLabelText('Today: 10 of 40 XP; 10 more keeps the streak. Streak: 1 day')).toBeTruthy();
});

test('the first week puts mint in the glass for good', () => {
  const { container } = render(<TeaGlass xpToday={0} streak={0} cubes={1} mint />);
  expect(container.querySelector('.tea-mint')).toBeTruthy();
  expect(screen.getByLabelText(/1 sugar cube this week\. Mint in the glass$/)).toBeTruthy();
});

test('steam rises once the streak is safe', () => {
  const { container, rerender } = render(<TeaGlass xpToday={10} streak={1} />);
  expect(container.querySelector('.tea-steam')).toBeNull();
  rerender(<TeaGlass xpToday={20} streak={1} />);
  expect(container.querySelectorAll('.tea-steam').length).toBeGreaterThan(0);
});

test('it pours from the XP before a finish to the XP after', async () => {
  const { container } = render(<TeaGlass xpToday={30} streak={1} from={10} />);
  const before = fillOf(container);
  await act(() => new Promise((r) => setTimeout(r, 80)));
  const after = fillOf(container);
  expect(before).toBe('translateY(36px)'); // 10 of 40: three quarters of 48 empty
  expect(after).toBe('translateY(12px)'); // 30 of 40
});

test("a sugar cube drops in when the finish made today's goal", () => {
  const { container, rerender } = render(<TeaGlass xpToday={25} streak={1} />);
  expect(container.querySelector('.cube-drop')).toBeNull();
  rerender(<TeaGlass xpToday={25} streak={1} drop />);
  expect(container.querySelector('.cube-drop')).toBeTruthy();
});
