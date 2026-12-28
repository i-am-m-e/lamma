import { fireEvent, screen, within } from '@testing-library/preact';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { defaultProgress } from '../domain/progress';
import { loadPlace } from '../practice/place';
import type { Q } from '../practice/questions';
import { LessonScreen } from './Lesson';
import { Practice } from './Practice';
import { ReviewScreen } from './Review';
import { renderWithApp } from './testing';

const c = buildContent(castYaml, [miniYaml]);
const READ: Q = { kind: 'read', phraseId: 'u1-hamdulillah', options: ["Thank God (I'm fine)", 'Welcome', 'Hi'], answer: 0 };
const WHICH: Q = { kind: 'read', phraseId: 'u1-ezzayek', options: ['Goodbye', 'How are you?', 'Come in'], answer: 1 };

class FakeAudio extends EventTarget {
  src = '';
  play() {
    return Promise.resolve();
  }
  pause() {}
}
beforeAll(() => vi.stubGlobal('Audio', FakeAudio));
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => void vi.spyOn(window, 'scrollTo').mockImplementation(() => {}));
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  location.hash = '';
});

const tap = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const has = (name: string) => screen.queryByRole('button', { name }) !== null;
const choices = () => within(screen.getByRole('group', { name: 'Choices' })).getAllByRole<HTMLButtonElement>('button');
const card = () => screen.getByRole('region', { name: 'New phrase' }).dataset.about;
const answer = (i: number) => {
  fireEvent.click(choices()[i]);
  tap('Check');
};
const bar = () => screen.getByRole('progressbar').getAttribute('aria-valuenow');

/** Through the cards and quick checks, to the first practice question. */
function toPractice() {
  for (let guard = 0; guard < 40; guard++) {
    if (has('Got it, next')) tap('Got it, next');
    else if (screen.queryByRole('region', { name: 'Quick check' })) {
      if (!has('Continue')) answer(0);
      tap('Continue');
    } else return;
  }
}

test('in a lesson, Back shows the card before; the first card has none', () => {
  renderWithApp(<LessonScreen lessonId="u1l1" seed={7} />, { content: c });
  expect(has('Back')).toBe(false);
  const first = card();
  tap('Got it, next');
  const second = card();
  expect(second).not.toBe(first);
  tap('Back');
  expect(card()).toBe(first);
  expect(bar()).toBe('0');
  expect(has('Back')).toBe(false);
  tap('Got it, next');
  expect(card()).toBe(second);
});

test('going back can undo "I know this one", or say it after all', () => {
  renderWithApp(<LessonScreen lessonId="u1l1" seed={7} />, { content: c });
  const known = () => loadPlace(localStorage, 'u1l1', c)!.known;
  tap('I know this one');
  expect(known()!.length).toBeGreaterThan(0);
  tap('Back');
  tap('Got it, next');
  expect(known()).toEqual([]);
  expect(loadPlace(localStorage, 'u1l1', c)!.at).toBe(1);
  tap('Back');
  tap('I know this one');
  expect(known()!.length).toBeGreaterThan(0);
});

test('an answered question comes back as she left it: her pick, the right answer, and no second try', () => {
  renderWithApp(<Practice questions={[READ, WHICH]} onFinish={() => {}} onQuit={() => {}} />, { content: c });
  expect(has('Back')).toBe(false);
  answer(2);
  expect(screen.getByText('Not quite.')).toBeTruthy();
  tap('Continue');
  expect(screen.queryByText('Not quite.')).toBeNull();
  tap('Back');
  expect(screen.getByText('Not quite.')).toBeTruthy();
  expect(choices()[2].className).toContain('wrong');
  expect(choices()[0].className).toContain('right');
  expect(choices().every((b) => b.disabled)).toBe(true);
  expect(has('Check')).toBe(false);
  expect(bar()).toBe('1');
  tap('Continue');
  expect(choices().some((b) => b.disabled)).toBe(false);
  expect(choices()[1].textContent).toContain('How are you?');
});

test('looking back changes nothing: same score, and a half-made answer is still there', () => {
  const run = (look: boolean) => {
    const onFinish = vi.fn();
    const app = renderWithApp(<Practice questions={[READ, WHICH]} onFinish={onFinish} onQuit={() => {}} />, { content: c });
    answer(2);
    tap('Continue');
    fireEvent.click(choices()[1]);
    if (look) {
      tap('Back');
      tap('Continue');
      expect(choices()[1].getAttribute('aria-pressed')).toBe('true');
    }
    tap('Check');
    if (look) {
      tap('Back');
      tap('Continue');
      expect(screen.getByText("Tamam! That's it.")).toBeTruthy();
    }
    tap('Continue');
    answer(0); // the missed one, again
    tap('Continue');
    app.unmount();
    expect(onFinish).toHaveBeenCalledTimes(1);
    return onFinish.mock.calls[0][0];
  };
  const plain = run(false);
  expect(plain.mistakes).toBe(1);
  expect(run(true)).toEqual(plain);
});

test('Back from the first practice question goes to the cards, and the practice waits, saved place and all', () => {
  renderWithApp(<LessonScreen lessonId="u1l1" seed={7} />, { content: c });
  toPractice();
  const at = bar();
  tap('Back');
  expect(Number(bar())).toBeLessThan(Number(at));
  while (has('Back')) tap('Back');
  expect(bar()).toBe('0');
  toPractice();
  expect(bar()).toBe(at);
  expect(loadPlace(localStorage, 'u1l1', c)!.at).toBe(loadPlace(localStorage, 'u1l1', c)!.steps.length);
});

test('redoing a card from the practice round keeps the answers already given', () => {
  const app = renderWithApp(<LessonScreen lessonId="u1l1" seed={7} />, { content: c });
  toPractice();
  const start = Number(bar());
  // Whatever kind comes first, pretend it was answered in an earlier visit: the place holds it.
  const place = loadPlace(localStorage, 'u1l1', c)!;
  const kept = { queue: place.questions.slice(1), retry: place.questions.slice(1).map(() => false), first: {}, run: 1, best: 1, wrong: 0, count: 1, firstWrong: 0 };
  app.unmount();
  localStorage.setItem('lamma.lessonPlaces', JSON.stringify({ u1l1: { ...place, practice: kept } }));
  renderWithApp(<LessonScreen lessonId="u1l1" />, { content: c });
  expect(bar()).toBe(String(start + 1));
  tap('Back');
  tap('Got it, next');
  expect(loadPlace(localStorage, 'u1l1', c)!.practice?.count).toBe(1);
});

test('in a review, Back goes from the first question to the tricky card, and on again', () => {
  const p = defaultProgress();
  const ids = Object.keys(c.phrases).slice(0, 6);
  const cards = Object.fromEntries(ids.map((id, i) => [id, { box: 1, due: '2026-12-13', seen: 5, wrong: i < 2 ? 4 : 0, s: 1 + i / 100, d: 5, r: '2026-12-11' }]));
  renderWithApp(<ReviewScreen />, { content: c, progress: { ...p, cards } });
  const tricky = () => screen.queryByRole('region', { name: /Tricky one/ })?.dataset.about;
  const first = tricky();
  expect(first).toBeTruthy();
  expect(has('Back')).toBe(false);
  let last = first;
  while (has('Got it, next')) {
    last = tricky();
    tap('Got it, next');
  }
  const at = bar();
  tap('Back');
  expect(tricky()).toBe(last);
  tap('Got it, next');
  expect(tricky()).toBeUndefined();
  expect(bar()).toBe(at);
});
