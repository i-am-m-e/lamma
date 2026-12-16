import { screen, within } from '@testing-library/preact';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { defaultProgress, type Progress } from '../domain/progress';
import { renderWithApp } from './testing';
import { Home, nextLesson } from './Home';
import { savePlace } from '../practice/place';
import { lessonSteps } from '../practice/questions';
import { mulberry32 } from '../practice/rng';

beforeAll(() => vi.stubGlobal('Audio', class extends EventTarget {}));
afterAll(() => vi.unstubAllGlobals());

const c = buildContent(castYaml, [miniYaml]);
const TODAY = '2026-12-14';

function withProgress(change: Partial<Progress>): Progress {
  return { ...defaultProgress(), ...change };
}

function home(p: Progress) {
  return renderWithApp(<Home content={c} progress={p} today={TODAY} />, { content: c, progress: p });
}

test('fresh progress: one card starts the first lesson, and nothing is due', () => {
  home(defaultProgress());
  const card = screen.getByRole('region', { name: 'Next lesson' });
  expect(within(card).getByText('Unit 1 · The greeting round')).toBeTruthy();
  expect(within(card).getByRole('heading', { name: 'Arriving' })).toBeTruthy();
  expect(within(card).getByRole('link', { name: /Start lesson/ }).getAttribute('href')).toBe('#/lesson/u1l1');
  expect(screen.getByRole('link', { name: /Review/ }).textContent).toMatch(/Nothing due/);
});

test('the next-lesson card shows how far through the unit she is', () => {
  home(withProgress({ lessonsDone: { u1l1: TODAY } }));
  const card = screen.getByRole('region', { name: 'Next lesson' });
  expect(within(card).getByRole('heading', { name: 'The welcome' })).toBeTruthy();
  expect(within(card).getByText(/Lesson 2 of 2/)).toBeTruthy();
  expect(within(card).getByRole('progressbar').getAttribute('aria-valuenow')).toBe('1');
  expect(within(card).getByRole('link', { name: /Start lesson/ }).getAttribute('href')).toBe('#/lesson/u1l2');
  expect(screen.queryByText(/Continue lesson/)).toBeNull(); // she hasn't started lesson 2
});

test('nextLesson skips lessons already done, and is null when all are done', () => {
  expect(nextLesson(c, withProgress({ lessonsDone: { u1l1: TODAY } }))?.id).toBe('u1l2');
  expect(nextLesson(c, withProgress({ lessonsDone: { u1l1: TODAY, u1l2: TODAY } }))).toBeNull();
});

test('lesson rows: done ones are ticked, the next is marked, each says how many phrases', () => {
  home(withProgress({ lessonsDone: { u1l1: TODAY } }));
  const rows = within(screen.getByRole('list', { name: 'Unit 1 lessons' })).getAllByRole('link');
  expect(rows[0].getAttribute('aria-label')).toBe('Lesson 1: Arriving, done');
  expect(rows[0].textContent).toMatch(/Done · 2 phrases/);
  expect(rows[1].getAttribute('aria-label')).toBe('Lesson 2: The welcome, up next');
  expect(rows[1].getAttribute('aria-current')).toBe('step');
  expect(rows[1].textContent).toMatch(/Up next · 2 phrases/);
});

test('the chat is its own row after the lessons', () => {
  home(defaultProgress());
  const rows = within(screen.getByRole('list', { name: 'Unit 1 lessons' })).getAllByRole('link');
  const chat = rows[rows.length - 1];
  expect(chat.getAttribute('href')).toBe('#/dialogue/1');
  expect(chat.textContent).toMatch(/Chat: Arriving at Tata's/);
});

test('level, tea glass and stars stay hidden until she has earned something', () => {
  home(defaultProgress());
  expect(screen.queryByText(/Level \d/)).toBeNull();
  expect(screen.queryByRole('img', { name: /Today:/ })).toBeNull();
  expect(screen.queryByLabelText(/stars/)).toBeNull();
});

test('after a lesson: the level from total XP and the stars for each unit', () => {
  home(
    withProgress({
      xpByDay: { '2026-12-10': 40, '2026-12-11': 20 },
      lessonsDone: { u1l1: TODAY, u1l2: TODAY },
      dialoguesDone: { 'u1-dlg': TODAY },
    }),
  );
  expect(screen.getByText('Dear guest')).toBeTruthy();
  expect(screen.getByText('ضيفة عزيزة')).toBeTruthy();
  expect(screen.getByLabelText('2 of 3 stars')).toBeTruthy();
});

test("the tea glass shows today's share of the goal, and the streak chip the days", () => {
  home(withProgress({ xpByDay: { '2026-12-13': 20, '2026-12-14': 10 } }));
  expect(screen.getByLabelText('Today: 10 of 20 XP. Streak: 1 day')).toBeTruthy();
  expect(screen.getByText('1 day')).toBeTruthy();
});

test('cards due today are counted on the review card', () => {
  home(
    withProgress({
      cards: {
        'u1-ezzayek': { box: 2, due: '2026-12-13', seen: 1, wrong: 0 },
        'u1-ezzayak': { box: 2, due: '2026-12-14', seen: 1, wrong: 0 },
        'u1-ezzayoko': { box: 2, due: '2026-12-15', seen: 1, wrong: 0 },
      },
    }),
  );
  expect(screen.getByRole('link', { name: /Review/ }).textContent).toMatch(/2 due/);
});

test('the review count leaves out cards for phrases that no longer exist', () => {
  home(
    withProgress({
      cards: {
        'u1-ezzayek': { box: 2, due: '2026-12-13', seen: 1, wrong: 0 },
        'u1-removed-phrase': { box: 2, due: '2026-12-13', seen: 1, wrong: 0 },
      },
    }),
  );
  expect(screen.getByRole('link', { name: /Review/ }).textContent).toMatch(/1 due/);
});

test('greets her by name when a name is set', () => {
  const { unmount } = home(defaultProgress());
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ahlan!أهلاً');
  unmount();
  home(withProgress({ settings: { ...defaultProgress().settings, name: 'Sam' } }));
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ahlan, Sam!أهلاً');
});

test("today's phrase is one she has learned, and is hidden before she has any", () => {
  const { unmount } = home(defaultProgress());
  expect(screen.queryByRole('region', { name: "Today's phrase" })).toBeNull();
  unmount();
  home(withProgress({ cards: { 'u1-hamdulillah': { box: 1, due: '2026-12-15', seen: 0, wrong: 0 } } }));
  const card = screen.getByRole('region', { name: "Today's phrase" });
  expect(within(card).getByText('el-7amdulillah')).toBeTruthy();
  expect(within(card).getByRole('button', { name: 'Play' })).toBeTruthy();
});

test('all lessons done: the card says so instead', () => {
  home(withProgress({ lessonsDone: { u1l1: TODAY, u1l2: TODAY } }));
  expect(screen.queryByRole('region', { name: 'Next lesson' })).toBeNull();
  expect(screen.getByText(/Every lesson is done/)).toBeTruthy();
});

test('a lesson left partway says Carry on instead of Start lesson', () => {
  savePlace(localStorage, 'u1l1', { v: 1, steps: lessonSteps(c.units[0].lessons[0], c, mulberry32(1)), questions: [], at: 1 });
  home(defaultProgress());
  const card = screen.getByRole('region', { name: 'Next lesson' });
  expect(within(card).getByRole('link', { name: /Carry on/ }).getAttribute('href')).toBe('#/lesson/u1l1');
  expect(within(card).queryByText(/Start lesson/)).toBeNull();
  localStorage.clear();
});
