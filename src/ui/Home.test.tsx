import { cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { content as live } from '../content';
import { buildContent } from '../content/load';
import { defaultProgress, type Progress } from '../domain/progress';
import { savePlace } from '../practice/place';
import { lessonSteps } from '../practice/questions';
import { mulberry32 } from '../practice/rng';
import { useApp } from './ctx';
import { greeting, Home } from './Home';
import { plainUnitYaml, renderWithApp } from './testing';

beforeAll(() => vi.stubGlobal('Audio', class extends EventTarget {}));
afterAll(() => vi.unstubAllGlobals());
afterEach(() => localStorage.clear());

const c = buildContent(castYaml, [miniYaml]);
const TODAY = '2026-12-14';
const due = (n: number, at = TODAY) => ({ box: 2, due: at, seen: 2, wrong: 0 });
const strong = { box: 5, due: '2027-01-30', seen: 5, wrong: 0, s: 40, d: 3, r: '2026-12-10' };

function withProgress(change: Partial<Progress>): Progress {
  return { ...defaultProgress(), ...change };
}

function home(p: Progress, content = c) {
  return renderWithApp(<Home content={content} progress={p} today={TODAY} />, { content, progress: p });
}

const glass = () => screen.getByRole('region', { name: "Today's glass" });

test('greets her for the time of day, by name when a name is set, in English and Masri', () => {
  expect(greeting(9)).toEqual({ en: 'Good morning', tr: 'saba7 el-kheir!', ar: 'صباح الخير' });
  expect(greeting(15).en).toBe('Good afternoon');
  expect(greeting(20)).toEqual({ en: 'Good evening', tr: 'masa2 el-kheir!', ar: 'مساء الخير' });
  home(withProgress({ settings: { ...defaultProgress().settings, name: 'Sam' } }));
  expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/^Good (morning|afternoon|evening), Sam$/);
});

test('fresh progress: the tea card starts the first lesson, and nothing is due', () => {
  home(defaultProgress());
  expect(within(glass()).getByText('Ready to fill')).toBeTruthy();
  expect(within(glass()).getByText('One new lesson fills it.')).toBeTruthy();
  expect(within(glass()).getByRole('link', { name: 'Start a lesson' }).getAttribute('href')).toBe('#/lesson/u1l1');
  expect(within(glass()).getByText("Today's review: nothing due today")).toBeTruthy();
});

test('phrases due: the review comes first, and the next lesson stays one tap away', () => {
  home(withProgress({ cards: { 'u1-ezzayek': due(1, '2026-12-13'), 'u1-ezzayak': due(1), 'u1-ezzayoko': due(1, '2026-12-15') } }));
  expect(within(glass()).getByText('Review 2 phrases, then one new lesson fills it.')).toBeTruthy();
  const review = within(glass()).getByRole('link', { name: 'Start review · 2' });
  expect(review.getAttribute('href')).toBe('#/review');
  const lesson = within(glass()).getByRole('link', { name: 'Or start: Arriving' });
  expect(lesson.getAttribute('href')).toBe('#/lesson/u1l1');
  expect(review.compareDocumentPosition(lesson) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test('the review count leaves out cards for phrases that no longer exist', () => {
  home(withProgress({ cards: { 'u1-ezzayek': due(1, '2026-12-13'), 'u1-removed-phrase': due(1, '2026-12-13') } }));
  expect(within(glass()).getByRole('link', { name: 'Start review · 1' })).toBeTruthy();
});

test('after clearing the review: all clear, and when phrases come back', () => {
  home(withProgress({ cards: { 'u1-ezzayek': due(1, '2026-12-15') }, reviewsByDay: { [TODAY]: 12 } }));
  expect(within(glass()).getByText("Today's review: all clear · 1 more tomorrow")).toBeTruthy();
});

test('a lesson left partway says Carry on', () => {
  savePlace(localStorage, 'u1l1', { v: 1, steps: lessonSteps(c.units[0].lessons[0], c, mulberry32(1)), questions: [], at: 1 });
  home(defaultProgress());
  expect(within(glass()).getByRole('link', { name: 'Carry on' }).getAttribute('href')).toBe('#/lesson/u1l1');
});

test('the glass says how full it is; once full, more is extra', () => {
  home(withProgress({ xpByDay: { [TODAY]: 25 } }));
  expect(within(glass()).getByRole('img', { name: "Today's glass: 25 of 40 XP. 1 glass of tea so far" })).toBeTruthy();
  expect(within(glass()).getByText('Nearly full')).toBeTruthy();
  cleanup();
  home(withProgress({ xpByDay: { [TODAY]: 55 } }));
  expect(within(glass()).getByRole('img', { name: "Today's glass: 40 of 40 XP, full, with mint. 1 glass of tea so far. 1 sugar cube" })).toBeTruthy();
  expect(within(glass()).getByText('Full. Well done!')).toBeTruthy();
  expect(within(glass()).getByText('Anything more today is extra.')).toBeTruthy();
  expect(within(glass()).getByRole('link', { name: 'Next lesson' })).toBeTruthy();
});

test('the pill counts every glass of tea so far, however long ago, and is hidden at none', () => {
  const { unmount } = home(defaultProgress());
  expect(screen.queryByRole('img', { name: /of tea so far$/ })).toBeNull();
  unmount();
  home(withProgress({ xpByDay: { '2026-10-02': 20, '2026-12-01': 40, '2026-12-14': 10 } }));
  expect(screen.getByRole('img', { name: '2 glasses of tea so far' })).toBeTruthy();
});

test('all lessons done and nothing due: the tea card says so', () => {
  home(withProgress({ lessonsDone: { u1l1: TODAY, u1l2: TODAY } }));
  expect(within(glass()).getByText('Every lesson is done. Mabrook!')).toBeTruthy();
  expect(within(glass()).queryByRole('link')).toBeNull();
});

test('your phrases: each lesson met so far with its strength and a tag', () => {
  home(withProgress({ cards: { 'u1-ezzayek': strong, 'u1-hamdulillah': strong, 'u1-nawwarti': due(1) } }));
  const card = screen.getByRole('region', { name: 'Your phrases' });
  expect(within(card).getByText('3 learned')).toBeTruthy();
  const rows = within(card).getAllByRole('listitem');
  expect(rows.map((r) => r.textContent)).toEqual(['ArrivingStrong', 'The welcomeDue today']);
  expect(within(rows[0]).getByRole('img', { name: 'Strength 4 of 5' })).toBeTruthy();
  expect(within(card).getByRole('link', { name: 'See every phrase' }).getAttribute('href')).toBe('#/phrases/1');
});

test("today's phrase is one she has learned, and is hidden before she has any", () => {
  const { unmount } = home(defaultProgress());
  expect(screen.queryByRole('region', { name: "Today's phrase" })).toBeNull();
  expect(screen.queryByRole('region', { name: 'Your phrases' })).toBeNull();
  unmount();
  home(withProgress({ cards: { 'u1-hamdulillah': { box: 1, due: '2026-12-15', seen: 0, wrong: 0 } } }));
  const card = screen.getByRole('region', { name: "Today's phrase" });
  expect(within(card).getByText('el-7amdulillah')).toBeTruthy();
  expect(within(card).getByRole('button', { name: 'Play' })).toBeTruthy();
});

test('your sufra: the dishes won out of ten, linking to the table', () => {
  const { unmount } = home(defaultProgress());
  const row = screen.getByRole('link', { name: /Your sufra/ });
  expect(row.getAttribute('href')).toBe('#/sufra');
  expect(row.textContent).toMatch(/0 of 10 dishes/);
  unmount();
  home(withProgress({ lessonsDone: { u1l1: TODAY, u1l2: TODAY }, dialoguesDone: { 'u1-dlg': TODAY } }));
  const won = screen.getByRole('link', { name: /Your sufra/ });
  expect(won.textContent).toMatch(/1 of 10 dishes/);
  expect(within(won).getByRole('img', { name: 'Koshari' })).toBeTruthy();
});

describe('with many phrases due', () => {
  const big = buildContent(castYaml, [miniYaml, plainUnitYaml(2, 130)]);
  const pile = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`w${i}`, due(i)]));

  test("today's review takes at most 100, and after 100 answers the rest waits", () => {
    home(withProgress({ cards: pile(130) }), big);
    expect(within(glass()).getByRole('link', { name: 'Start review · 100' })).toBeTruthy();
    cleanup();
    home(withProgress({ cards: pile(130), reviewsByDay: { [TODAY]: 100 } }), big);
    expect(within(glass()).getByText("Today's review: done for today · 130 wait for tomorrow")).toBeTruthy();
  });
});

test('review everything: any time she has learned phrases, even with nothing due', () => {
  home(withProgress({ cards: { 'u1-ezzayek': strong, 'u1-ezzayak': strong } }));
  expect(screen.getByRole('link', { name: 'Review everything · 2' }).getAttribute('href')).toBe('#/review/all');
  cleanup();
  home(defaultProgress());
  expect(screen.queryByRole('link', { name: /Review everything/ })).toBeNull();
});

describe('all lessons', () => {
  const two = buildContent(castYaml, [miniYaml, plainUnitYaml(2, 3)]);
  const card = () => screen.getByRole('region', { name: 'All lessons' });
  const hrefs = () => [...card().querySelectorAll('a')].map((a) => a.getAttribute('href'));

  test('every lesson and chat of every unit opens from Home, even before she has started', () => {
    home(defaultProgress(), two);
    const lessons = two.units.flatMap((u) => [...u.lessons.map((l) => `#/lesson/${l.id}`), ...(u.dialogue ? [`#/dialogue/${u.n}`] : [])]);
    expect(lessons.length).toBeGreaterThan(3);
    expect(hrefs()).toEqual([...lessons, '#/start/check']);
    expect(within(card()).getByRole('link', { name: 'Find my starting point' })).toBeTruthy();
  });

  test('each unit is a closed row saying how many of its lessons are done', () => {
    home(withProgress({ lessonsDone: { u1l1: TODAY } }), two);
    expect(within(card()).getByText('1 of 3 done')).toBeTruthy();
    const units = [...card().querySelectorAll('details')];
    expect(units.map((d) => d.open)).toEqual([false, false]);
    expect(units.map((d) => d.querySelector('summary')!.textContent)).toEqual(['Unit 1 · The greeting round1/2', 'Unit 2 · Many words0/1']);
    expect(card().querySelector('a[href="#/lesson/u1l1"]')!.getAttribute('aria-label')).toBe('Lesson 1: Arriving, done');
    expect(card().querySelector('a[href="#/lesson/u1l2"]')!.getAttribute('aria-label')).toBe('Lesson 2: The welcome, up next');
  });
});

describe('the offer to try typing in Arabic', () => {
  const after = (n: number, settings: Partial<Progress['settings']> = {}) =>
    withProgress({
      lessonsDone: Object.fromEntries(['u1l1', 'u1l2', 'u1l3'].slice(0, n).map((id) => [id, TODAY])),
      settings: { ...defaultProgress().settings, ...settings },
    });
  const offer = () => screen.queryByRole('region', { name: 'Try typing in Arabic?' });

  test('waits until three lessons are done', () => {
    home(after(2));
    expect(offer()).toBeNull();
    cleanup();
    home(after(3));
    expect(within(offer()!).getByText(/Add New Keyboard/)).toBeTruthy();
  });

  test('yes turns typing on; not now leaves it off; neither asks again', () => {
    for (const [name, typing] of [['Turn on typing', true], ['Not now', false]] as const) {
      const p = after(3);
      const app = renderWithApp(<Live />, { content: c, progress: p });
      fireEvent.click(within(offer()!).getByRole('button', { name }));
      expect(app.progress().settings).toMatchObject({ typing, typingAsked: true });
      expect(offer()).toBeNull();
      cleanup();
    }
  });

  test('is not made to someone who already types', () => {
    home(after(3, { typing: true, typingAsked: true }));
    expect(offer()).toBeNull();
  });
});

/** Home following the app's progress, as it does in the real app. */
function Live() {
  const { content, progress } = useApp();
  return <Home content={content} progress={progress} today={TODAY} />;
}

test("today's fazzoura shows on Home once she has some XP today, and goes once it's opened", () => {
  const riddles = { ...c, fazzouras: live.fazzouras };
  const show = (change: Partial<Progress>) =>
    renderWithApp(<Home content={riddles} progress={withProgress(change)} today={TODAY} />, { content: riddles, progress: withProgress(change) });
  show({});
  expect(screen.queryByRole('link', { name: /Today's fazzoura/ })).toBeNull();
  cleanup();
  show({ xpByDay: { [TODAY]: 10 } });
  expect(screen.getByRole('link', { name: /Today's fazzoura/ })).toBeTruthy();
  cleanup();
  show({ xpByDay: { [TODAY]: 10 }, fazzouras: { [live.fazzouras[0].id]: TODAY } });
  expect(screen.queryByRole('link', { name: /Today's fazzoura/ })).toBeNull();
});
