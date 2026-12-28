import { cleanup, screen, within } from '@testing-library/preact';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { defaultProgress, type Progress } from '../domain/progress';
import { savePlace } from '../practice/place';
import { lessonSteps } from '../practice/questions';
import { mulberry32 } from '../practice/rng';
import { nextLesson } from './Home';
import { LessonsScreen } from './Lessons';
import { plainUnitYaml, renderWithApp } from './testing';

beforeAll(() => vi.stubGlobal('Audio', class extends EventTarget {}));
afterAll(() => vi.unstubAllGlobals());

const c = buildContent(castYaml, [miniYaml]);
const TODAY = '2026-12-14';
const due = (n: number, at = TODAY) => ({ box: 2, due: at, seen: 2, wrong: 0 });
const strong = { box: 5, due: '2027-01-30', seen: 5, wrong: 0, s: 40, d: 3, r: '2026-12-10' };

function withProgress(change: Partial<Progress>): Progress {
  return { ...defaultProgress(), ...change };
}

function lessons(p: Progress, content = c) {
  return renderWithApp(<LessonsScreen />, { content, progress: p, today: TODAY });
}

test('fresh progress: the next-lesson card starts the first lesson', () => {
  lessons(defaultProgress());
  const card = screen.getByRole('region', { name: 'Next lesson' });
  expect(within(card).getByText('Unit 1 · The greeting round')).toBeTruthy();
  expect(within(card).getByRole('heading', { name: 'Arriving' })).toBeTruthy();
  expect(within(card).getByRole('link', { name: /Start lesson/ }).getAttribute('href')).toBe('#/lesson/u1l1');
});

test('the level and stars stay hidden until she has earned something', () => {
  lessons(defaultProgress());
  expect(screen.queryByText(/Level \d/)).toBeNull();
  expect(screen.queryByLabelText(/stars/)).toBeNull();
});

test('the next-lesson card shows how far through the unit she is', () => {
  lessons(withProgress({ lessonsDone: { u1l1: TODAY } }));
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

test('nextLesson begins at her starting unit, then comes back to the units she skipped', () => {
  const two = buildContent(castYaml, [miniYaml, plainUnitYaml(2, 3)]);
  const from2 = { ...defaultProgress().settings, startUnit: 2 };
  expect(nextLesson(two, withProgress({ settings: from2 }))?.id).toBe('u2l1');
  expect(nextLesson(two, withProgress({ settings: from2, lessonsDone: { u2l1: TODAY } }))?.id).toBe('u1l1');
  expect(nextLesson(c, withProgress({ settings: { ...from2, startUnit: 9 } }))?.id).toBe('u1l1');
});

test('lesson rows: done ones are ticked, the next is marked, each says how many phrases', () => {
  lessons(withProgress({ lessonsDone: { u1l1: TODAY } }));
  const rows = within(screen.getByRole('list', { name: 'Unit 1 lessons' })).getAllByRole('link');
  expect(rows[0].getAttribute('aria-label')).toBe('Lesson 1: Arriving, done');
  expect(rows[0].textContent).toMatch(/Done · 2 phrases/);
  expect(rows[1].getAttribute('aria-label')).toBe('Lesson 2: The welcome, up next');
  expect(rows[1].getAttribute('aria-current')).toBe('step');
  expect(rows[1].textContent).toMatch(/Up next · 2 phrases/);
});

test('the chat is its own row after the lessons', () => {
  lessons(defaultProgress());
  const rows = within(screen.getByRole('list', { name: 'Unit 1 lessons' })).getAllByRole('link');
  const chat = rows[rows.length - 1];
  expect(chat.getAttribute('href')).toBe('#/dialogue/1');
  expect(chat.textContent).toMatch(/Chat: Arriving at Tata's/);
});

test('after a lesson: the level from total XP and the stars for each unit', () => {
  lessons(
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

test('all lessons done: the card says so instead', () => {
  lessons(withProgress({ lessonsDone: { u1l1: TODAY, u1l2: TODAY } }));
  expect(screen.queryByRole('region', { name: 'Next lesson' })).toBeNull();
  expect(screen.getByText(/Every lesson is done/)).toBeTruthy();
});

test('a lesson left partway says Carry on instead of Start lesson', () => {
  savePlace(localStorage, 'u1l1', { v: 1, steps: lessonSteps(c.units[0].lessons[0], c, mulberry32(1)), questions: [], at: 1 });
  lessons(defaultProgress());
  const card = screen.getByRole('region', { name: 'Next lesson' });
  expect(within(card).getByRole('link', { name: /Carry on/ }).getAttribute('href')).toBe('#/lesson/u1l1');
  expect(within(card).queryByText(/Start lesson/)).toBeNull();
  localStorage.clear();
});


test('each unit shows how many of its phrases are strong, linking to them', () => {
  lessons(withProgress({ cards: { 'u1-ezzayek': strong, 'u1-hamdulillah': strong, 'u1-nawwarti': due(1) }, xpByDay: { [TODAY]: 20 } }));
  const link = screen.getByRole('link', { name: 'Unit 1 phrases: 2 of 6 strong' });
  expect(link.textContent).toBe('2/6 strong');
  expect(link.getAttribute('href')).toBe('#/phrases/1');
});


describe('with many phrases due', () => {
  const big = buildContent(castYaml, [miniYaml, plainUnitYaml(2, 130)]);
  const pile = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`w${i}`, due(i)]));

  test('more than 60 waiting: the lesson card suggests reviewing first, without blocking it', () => {
    lessons(withProgress({ cards: pile(61) }), big);
    const card = screen.getByRole('region', { name: 'Next lesson' });
    expect(within(card).getByRole('link', { name: 'Review first? 61 waiting' }).getAttribute('href')).toBe('#/review');
    expect(within(card).getByRole('link', { name: /Start lesson/ })).toBeTruthy();
    cleanup();
    lessons(withProgress({ cards: pile(60) }), big);
    expect(screen.queryByText(/Review first/)).toBeNull();
  });
});

test('Spelling is linked from the Lessons page, from the start', () => {
  lessons(defaultProgress());
  expect(screen.getByRole('link', { name: /^Spelling/ }).getAttribute('href')).toBe('#/spelling');
  expect(screen.getByRole('link', { name: /^How Arabic works/ }).getAttribute('href')).toBe('#/grammar');
  expect(screen.getByRole('link', { name: /^Fazzoura of the day/ }).getAttribute('href')).toBe('#/fazzoura');
});
