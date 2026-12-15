import { fireEvent, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { defaultProgress } from '../domain/progress';
import type { Q } from '../practice/questions';
import { LessonScreen } from './Lesson';
import { Practice, QuestionView } from './Practice';
import { renderWithApp } from './testing';

const c = buildContent(castYaml, [miniYaml]);

function withHelper(helper: 'always' | 'tap' | 'off') {
  const p = defaultProgress();
  return { ...p, settings: { ...p.settings, helper } };
}

const MATCH: Q = { kind: 'match', phraseIds: ['u1-ezzayek', 'u1-hamdulillah'] };
const BUILD: Q = {
  kind: 'build',
  phraseId: 'u1-da-nourek',
  tiles: ['نورك', 'إزيك', 'ده'],
  tileTr: ['nourek', 'ezzayek', 'da'],
  answer: ['ده', 'نورك'],
};
const READ: Q = { kind: 'read', phraseId: 'u1-hamdulillah', options: ['Thank God (I\'m fine)', 'Welcome', 'Hi'], answer: 0 };

let scrolls: unknown[][];
beforeEach(() => {
  scrolls = [];
  vi.spyOn(window, 'scrollTo').mockImplementation((...args: unknown[]) => void scrolls.push(args));
});
afterEach(() => vi.restoreAllMocks());

test('Match shows the Latin letters under each Arabic tile when the helper is on "Always"', () => {
  renderWithApp(<QuestionView q={MATCH} answered={false} onAnswer={() => {}} />, { content: c, progress: withHelper('always') });
  const ar = screen.getByRole('group', { name: 'Arabic' });
  expect(within(ar).getByRole('button', { name: 'إزيك؟' }).textContent).toContain('ezzayek?');
  expect(within(ar).getByRole('button', { name: 'الحمد لله' }).textContent).toContain('el-7amdulillah');
});

test('Match keeps the tiles Arabic-only when the helper is off', () => {
  renderWithApp(<QuestionView q={MATCH} answered={false} onAnswer={() => {}} />, { content: c, progress: withHelper('off') });
  const ar = screen.getByRole('group', { name: 'Arabic' });
  expect(within(ar).getByRole('button', { name: 'إزيك؟' }).textContent).not.toContain('ezzayek');
});

test('Build shows each word in Latin letters when the helper is on "Always", and still checks the Arabic', () => {
  const onAnswer = vi.fn();
  renderWithApp(<QuestionView q={BUILD} answered={false} onAnswer={onAnswer} />, { content: c, progress: withHelper('always') });
  const bank = screen.getByRole('group', { name: 'Word tiles' });
  expect(within(bank).getByRole('button', { name: 'ده' }).textContent).toContain('da');
  fireEvent.click(within(bank).getByRole('button', { name: 'ده' }));
  fireEvent.click(within(bank).getByRole('button', { name: 'نورك' }));
  expect(within(screen.getByRole('group', { name: 'Your sentence' })).getByRole('button', { name: 'نورك' }).textContent).toContain('nourek');
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
  expect(onAnswer).toHaveBeenCalledWith(true);
});

test('"You\'re talking to" says whether it is a man, a woman or a group', () => {
  const ask = (audience: 'f' | 'm' | 'pl', label: string) => {
    const q: Q = { kind: 'whoTo', target: { label, audience }, options: ['u1-ezzayek', 'u1-ezzayak', 'u1-ezzayoko'], answer: 0 };
    const { unmount } = renderWithApp(<QuestionView q={q} answered={false} onAnswer={() => {}} />, { content: c });
    const text = screen.getByRole('heading', { level: 2 }).textContent;
    unmount();
    return text;
  };
  expect(ask('m', 'Karim')).toBe("You're talking to Karim (a man).");
  expect(ask('f', 'Khalto Samia')).toBe("You're talking to Khalto Samia (a woman).");
  expect(ask('pl', 'Farida and Youssef')).toBe("You're talking to Farida and Youssef (a group).");
});

test('the tip on "How do you say this?" doesn\'t ask her to listen: there is nothing to hear', () => {
  const q: Q = { kind: 'toArabic', phraseId: 'u1-hamdulillah', options: ['u1-hamdulillah', 'u1-da-nourek', 'u1-nawwarti'], answer: 0 };
  renderWithApp(<QuestionView q={q} answered={false} onAnswer={() => {}} />, { content: c });
  expect(screen.getByText(/^Tip:/).textContent).not.toMatch(/listen/i);
});

test('Continue opens the next question at the top of the page', () => {
  renderWithApp(<Practice questions={[READ, READ]} onFinish={() => {}} onQuit={() => {}} />, { content: c });
  fireEvent.click(within(screen.getByRole('group', { name: 'Choices' })).getAllByRole('button')[0]);
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
  scrolls = [];
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(scrolls).toContainEqual([0, 0]);
});

test('each new lesson card opens at the top of the page', () => {
  renderWithApp(<LessonScreen lessonId="u1l1" seed={7} />, { content: c });
  scrolls = [];
  fireEvent.click(screen.getByRole('button', { name: 'Got it, next' }));
  expect(scrolls).toContainEqual([0, 0]);
});
