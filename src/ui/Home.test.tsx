import { cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { defaultProgress, type Progress } from '../domain/progress';
import { plainUnitYaml, renderWithApp } from './testing';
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
  expect(screen.getByRole('link', { name: /Today's review/ }).textContent).toMatch(/Nothing due/);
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
  expect(screen.getByLabelText('Today: 10 of 40 XP; 10 more keeps the streak. Streak: 1 day. 1 sugar cube this week')).toBeTruthy();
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
  expect(screen.getByRole('link', { name: /Today's review/ }).textContent).toMatch(/2 phrases · about 1 min/);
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
  expect(screen.getByRole('link', { name: /Today's review/ }).textContent).toMatch(/1 phrase · about 1 min/);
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

const due = (n: number, at = TODAY) => ({ box: 2, due: at, seen: 2, wrong: 0 });
const strong = { box: 5, due: '2027-01-30', seen: 5, wrong: 0, s: 40, d: 3, r: '2026-12-10' };

test("today's review comes before the next lesson", () => {
  home(withProgress({ cards: { 'u1-ezzayek': due(1) } }));
  const review = screen.getByRole('link', { name: /Today's review/ });
  const lesson = screen.getByRole('region', { name: 'Next lesson' });
  expect(review.compareDocumentPosition(lesson) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test('after clearing the review, its card says All clear and when phrases come back', () => {
  home(withProgress({ cards: { 'u1-ezzayek': due(1, '2026-12-15') }, reviewsByDay: { [TODAY]: 12 } }));
  expect(screen.getByRole('link', { name: /Today's review/ }).querySelector('small')?.textContent).toBe('All clear · 1 more tomorrow');
});

test('nothing due and no review today: the card just says so', () => {
  home(withProgress({ cards: { 'u1-ezzayek': due(1, '2026-12-15') } }));
  expect(screen.getByRole('link', { name: /Today's review/ }).textContent).toMatch(/Nothing due today/);
});

describe('with many phrases due', () => {
  const big = buildContent(castYaml, [miniYaml, plainUnitYaml(2, 130)]);
  const pile = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`w${i}`, due(i)]));
  const bigHome = (p: Progress) => renderWithApp(<Home content={big} progress={p} today={TODAY} />, { content: big, progress: p });

  test('more than 60 waiting: the lesson card suggests reviewing first, without blocking it', () => {
    bigHome(withProgress({ cards: pile(61) }));
    const card = screen.getByRole('region', { name: 'Next lesson' });
    expect(within(card).getByRole('link', { name: 'Review first? 61 waiting' }).getAttribute('href')).toBe('#/review');
    expect(within(card).getByRole('link', { name: /Start lesson/ })).toBeTruthy();
  });

  test('60 waiting: no suggestion', () => {
    bigHome(withProgress({ cards: pile(60) }));
    expect(screen.queryByText(/Review first/)).toBeNull();
  });

  test("today's card shows at most 100, and after 100 answers says the rest waits", () => {
    bigHome(withProgress({ cards: pile(130) }));
    expect(screen.getByRole('link', { name: /Today's review/ }).textContent).toMatch(/100 phrases · about 25 min/);
    cleanup();
    bigHome(withProgress({ cards: pile(130), reviewsByDay: { [TODAY]: 100 } }));
    expect(screen.getByRole('link', { name: /Today's review/ }).textContent).toMatch(/Done for today · 130 wait for tomorrow/);
  });
});

test('each unit shows how many of its phrases are strong, linking to them', () => {
  home(withProgress({ cards: { 'u1-ezzayek': strong, 'u1-hamdulillah': strong, 'u1-nawwarti': due(1) }, xpByDay: { [TODAY]: 20 } }));
  const link = screen.getByRole('link', { name: 'Unit 1 phrases: 2 of 6 strong' });
  expect(link.textContent).toBe('2/6 strong');
  expect(link.getAttribute('href')).toBe('#/phrases/1');
});

test('the tea glass marks the streak safe at 20 and fills at 40', () => {
  home(withProgress({ xpByDay: { [TODAY]: 25 } }));
  expect(screen.getByLabelText('Today: 25 of 40 XP; the streak is safe. Streak: 1 day. 1 sugar cube this week')).toBeTruthy();
  cleanup();
  home(withProgress({ xpByDay: { [TODAY]: 55 } }));
  expect(screen.getByLabelText('Today: 40 of 40 XP; the glass is full. Streak: 1 day. 1 sugar cube this week')).toBeTruthy();
});

test('the level line goes to the sufra', () => {
  home(withProgress({ xpByDay: { [TODAY]: 30 }, badges: { 'perfect-round': '2026-12-12' } }));
  expect(screen.getByRole('link', { name: /Level 1/ }).getAttribute('href')).toBe('#/sufra');
});

test('Your sufra: the dishes won so far, or how the first one comes, linking to the sufra', () => {
  home(withProgress({ xpByDay: { [TODAY]: 30 } }));
  const row = screen.getByRole('link', { name: /Your sufra/ });
  expect(row.getAttribute('href')).toBe('#/sufra');
  expect(row.textContent).toMatch(/Finish Unit 1 for its first dish/);
  cleanup();
  home(withProgress({ xpByDay: { [TODAY]: 30 }, lessonsDone: { u1l1: TODAY, u1l2: TODAY }, dialoguesDone: { 'u1-dlg': TODAY }, badges: { week: TODAY } }));
  const won = screen.getByRole('link', { name: /Your sufra/ });
  expect(won.textContent).toMatch(/1 dish · 1 prize/);
  expect(within(won).getByRole('img', { name: 'Ful medames' })).toBeTruthy();
});
