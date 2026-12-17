import { render } from '@testing-library/preact';
import { afterEach, expect, test, vi } from 'vitest';
import { isCalm, useCalmClass } from './motion';

function Root({ on }: { on: boolean }) {
  useCalmClass(on);
  return null;
}

afterEach(() => {
  document.documentElement.classList.remove('calm');
  vi.unstubAllGlobals();
});

test('the Reduce motion setting puts the page in calm mode, and turning it off takes it out', () => {
  const { rerender } = render(<Root on={true} />);
  expect(isCalm()).toBe(true);
  rerender(<Root on={false} />);
  expect(isCalm()).toBe(false);
});

test("the phone's reduce-motion setting puts the page in calm mode too", () => {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), addEventListener() {}, removeEventListener() {} }));
  render(<Root on={false} />);
  expect(isCalm()).toBe(true);
});

test('a screen shown on first load already knows it is calm, so nothing on it moves', () => {
  let seen: boolean | null = null;
  function Child() {
    seen ??= isCalm();
    return null;
  }
  function App() {
    useCalmClass(true);
    return <Child />;
  }
  render(<App />);
  expect(seen).toBe(true);
});
