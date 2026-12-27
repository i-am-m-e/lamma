import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { lessonXp } from '../domain/game';
import { defaultProgress, type Progress } from '../domain/progress';
import { dueIds, introduce, stageOf } from '../domain/srs';
import { teachingItems } from '../content/load';
import { buildLessonQuestions, buildReviewQuestions, lessonSteps, subjectIds, type Q } from '../practice/questions';
import { loadPlace } from '../practice/place';
import { mulberry32 } from '../practice/rng';
import { LessonScreen } from './Lesson';
import { Summary } from './Summary';
import { renderWithApp } from './testing';

const c = buildContent(castYaml, [miniYaml]);
const [l1, l2] = c.units[0].lessons;
const TODAY = '2026-12-14';
const CHOICE_KINDS = ['listen', 'read', 'toArabic', 'whoTo', 'reply'];

class FakeAudio extends EventTarget {
  static played: string[] = [];
  src = '';
  play() {
    FakeAudio.played.push(this.src);
    return Promise.resolve();
  }
  pause() {}
}

beforeAll(() => vi.stubGlobal('Audio', FakeAudio));
afterAll(() => vi.unstubAllGlobals());
afterEach(() => {
  FakeAudio.played = [];
  location.hash = '';
  localStorage.clear();
});

/** Go through the new cards and the quick questions between them, to the practice round. */
function learn() {
  for (let guard = 0; guard < 40; guard++) {
    const next = screen.queryByRole('button', { name: 'Got it, next' });
    if (next) {
      fireEvent.click(next);
      continue;
    }
    if (screen.queryByRole('region', { name: 'Quick check' })) {
      fireEvent.click(within(screen.getByRole('group', { name: 'Choices' })).getAllByRole('button')[0]);
      fireEvent.click(screen.getByRole('button', { name: 'Check' }));
      fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
      continue;
    }
    return;
  }
}

/** Answer the question on screen, right or wrong, the way she would by tapping. */
function pick(q: Q, right: boolean) {
  if (q.kind === 'match') {
    const ar = screen.getByRole('group', { name: 'Arabic' });
    const en = screen.getByRole('group', { name: 'English' });
    const [a, b] = q.phraseIds;
    if (!right) {
      fireEvent.click(within(ar).getByRole('button', { name: c.phrases[a].ar }));
      fireEvent.click(within(en).getByRole('button', { name: c.phrases[b].en }));
    }
    for (const id of q.phraseIds) {
      fireEvent.click(within(ar).getByRole('button', { name: c.phrases[id].ar }));
      fireEvent.click(within(en).getByRole('button', { name: c.phrases[id].en }));
    }
    return;
  }
  if (q.kind === 'build') {
    const bank = screen.getByRole('group', { name: 'Word tiles' });
    const order = right ? q.answer : [...q.answer].reverse();
    for (const t of order) fireEvent.click(within(bank).getAllByRole('button', { name: t })[0]);
  } else if (q.kind === 'type') {
    const value = right ? c.phrases[q.phraseId].ar : 'بب';
    fireEvent.input(screen.getByLabelText('Your answer in Arabic'), { target: { value } });
  } else {
    const choices = within(screen.getByRole('group', { name: 'Choices' })).getAllByRole('button');
    fireEvent.click(choices[right ? q.answer : (q.answer + 1) % q.options.length]);
  }
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
}

function next() {
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
}

test('a perfect first lesson: marked done, a card per phrase due in 2 days, and the full XP', () => {
  const qs = buildLessonQuestions(l1, c, [], mulberry32(7), { typing: false });
  const app = renderWithApp(<LessonScreen lessonId="u1l1" seed={7} />, { content: c });
  learn();
  qs.forEach((q, i) => {
    pick(q, true);
    // Right answers take turns, so it isn't Tamam every time.
    expect(screen.getByText(i % 2 === 0 ? "Tamam! That's it." : "Kwayes! That's right.")).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Knew it easily' })).toBeNull(); // rating is for reviews
    next();
  });
  expect(screen.getByText('Lesson complete')).toBeTruthy();
  const p = app.progress();
  expect(p.lessonsDone.u1l1).toBe(TODAY);
  for (const id of l1.phraseIds) expect(p.cards[id]).toEqual(introduce(TODAY));
  const xp = lessonXp({ mistakes: 0, bestRun: qs.length });
  expect(xp.total).toBeGreaterThanOrEqual(25);
  expect(p.xpByDay[TODAY]).toBe(xp.total);
});

test('"I know this one" on a new card starts that phrase with a long gap; the others start as usual, and a lesson left partway keeps it', () => {
  const qs = buildLessonQuestions(l1, c, [], mulberry32(7), { typing: false });
  const first = teachingItems(l1, c)[0].filter((id) => l1.phraseIds.includes(id));
  const one = renderWithApp(<LessonScreen lessonId="u1l1" seed={7} />, { content: c });
  fireEvent.click(screen.getByRole('button', { name: 'I know this one' }));
  expect(loadPlace(localStorage, 'u1l1', c)?.known).toEqual(teachingItems(l1, c)[0]);
  one.unmount();
  const app = renderWithApp(<LessonScreen lessonId="u1l1" seed={7} />, { content: c });
  learn();
  for (const q of qs) {
    pick(q, true);
    next();
  }
  const p = app.progress();
  for (const id of first) expect(p.cards[id]).toEqual(introduce(TODAY, true, true));
  for (const id of l1.phraseIds.filter((id) => !first.includes(id))) expect(p.cards[id]).toEqual(introduce(TODAY));
});

test('a wrong answer shows the right one, and the question comes back at the end marked "Again"', () => {
  let seed = 1;
  while (!CHOICE_KINDS.includes(buildLessonQuestions(l1, c, [], mulberry32(seed), { typing: false })[0].kind)) seed++;
  const qs = buildLessonQuestions(l1, c, [], mulberry32(seed), { typing: false });
  const app = renderWithApp(<LessonScreen lessonId="u1l1" seed={seed} />, { content: c });
  learn();

  pick(qs[0], false);
  expect(screen.getByText('Not quite.')).toBeTruthy();
  expect(screen.getByText(/Correct answer/)).toBeTruthy();
  next();
  for (const q of qs.slice(1)) {
    expect(screen.queryByText('Again')).toBeNull();
    pick(q, true);
    next();
  }
  expect(screen.getByText('Again')).toBeTruthy();
  pick(qs[0], true);
  next();

  expect(screen.getByText('Lesson complete')).toBeTruthy();
  expect(app.progress().xpByDay[TODAY]).toBe(lessonXp({ mistakes: 1, bestRun: qs.length }).total);
});

test('a lesson mixes in phrases she knows (due ones first) and grades them too', () => {
  const progress: Progress = {
    ...defaultProgress(),
    cards: {
      'u1-ezzayek': { box: 3, due: '2026-12-30', seen: 3, wrong: 0 },
      'u1-hamdulillah': { box: 1, due: '2026-12-14', seen: 1, wrong: 1 },
      'u1-ezzayak': { box: 2, due: '2026-12-13', seen: 2, wrong: 0 },
    },
  };
  const known = ['u1-ezzayak', 'u1-hamdulillah', 'u1-ezzayek'];
  const qs = buildLessonQuestions(l2, c, known, mulberry32(5), { typing: false });
  const app = renderWithApp(<LessonScreen lessonId="u1l2" seed={5} />, { content: c, progress });
  learn();
  for (const q of qs) {
    pick(q, true);
    next();
  }
  const p = app.progress();
  expect(p.xpByDay[TODAY]).toBe(lessonXp({ mistakes: 0, bestRun: qs.length }).total);
  // Both were right on the first try: each is stronger than its old box gap and was reviewed today.
  expect(p.cards['u1-ezzayak'].s).toBeGreaterThan(3);
  expect(p.cards['u1-hamdulillah'].s).toBeGreaterThan(1);
  expect([p.cards['u1-ezzayak'].r, p.cards['u1-hamdulillah'].r]).toEqual([TODAY, TODAY]);
  expect(p.cards['u1-ezzayek']).toEqual(progress.cards['u1-ezzayek']);
});

test('an unknown lesson id says so instead of crashing', () => {
  renderWithApp(<LessonScreen lessonId="u9l9" seed={1} />, { content: c });
  expect(screen.getByText(/couldn't find that lesson/)).toBeTruthy();
});

test('the summary shows the perfect bonus only when there were no mistakes', () => {
  const { unmount } = render(
    <Summary title="Lesson complete" xp={lessonXp({ mistakes: 0, bestRun: 10 })} accuracy={1} bestRun={10} xpToday={29} />,
  );
  expect(screen.getByText(/Perfect lesson/)).toBeTruthy();
  expect(screen.getByText(/2 runs of 5/)).toBeTruthy();
  unmount();
  render(<Summary title="Lesson complete" xp={lessonXp({ mistakes: 2, bestRun: 4 })} accuracy={0.75} bestRun={4} xpToday={20} />);
  expect(screen.queryByText(/Perfect lesson/)).toBeNull();
  expect(screen.getByLabelText('75% correct')).toBeTruthy();
});

test('a lesson finished after midnight credits the day it finished', () => {
  const qs = buildLessonQuestions(l1, c, [], mulberry32(7), { typing: false });
  let day = TODAY;
  const app = renderWithApp(<LessonScreen lessonId="u1l1" seed={7} />, { content: c, now: () => day });
  learn();
  day = '2026-12-15';
  for (const q of qs) {
    pick(q, true);
    next();
  }
  const p = app.progress();
  expect(p.lessonsDone.u1l1).toBe('2026-12-15');
  expect(Object.keys(p.xpByDay)).toEqual(['2026-12-15']);
  for (const id of l1.phraseIds) expect(p.cards[id].due).toBe('2026-12-17');
});

test('a lesson teaches two cards, then asks a quick question on them, with no skip button', () => {
  renderWithApp(<LessonScreen lessonId="u1l1" seed={7} />, { content: c });
  expect(screen.queryByRole('button', { name: /Skip/ })).toBeNull();
  expect(screen.getByRole('region', { name: 'New phrase' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Got it, next' }));
  expect(screen.getByRole('region', { name: 'New phrase' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Got it, next' }));
  expect(screen.getByRole('region', { name: 'Quick check' })).toBeTruthy();
});

test('the close button leaves at once on the first card, and asks once she has started', () => {
  const { unmount } = renderWithApp(<LessonScreen lessonId="u1l1" seed={7} />, { content: c });
  location.hash = '#/lesson/u1l1';
  fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
  expect(location.hash).toBe('#/');
  unmount();

  location.hash = '#/lesson/u1l1';
  renderWithApp(<LessonScreen lessonId="u1l1" seed={7} />, { content: c });
  fireEvent.click(screen.getByRole('button', { name: 'Got it, next' }));
  fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
  const ask = screen.getByRole('alertdialog', { name: 'Leave this lesson?' });
  expect(within(ask).getByText('You can pick up where you left off.')).toBeTruthy();
  fireEvent.click(within(ask).getByRole('button', { name: 'Keep going' }));
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(location.hash).toBe('#/lesson/u1l1');
  fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Leave' }));
  expect(location.hash).toBe('#/');
});

test('a listening question hides the Arabic until she answers, and Check waits for a pick', () => {
  const steps = lessonSteps(l1, c, mulberry32(8));
  const check = steps[2].kind === 'check' ? steps[2].q : null;
  if (check?.kind !== 'listen') throw new Error('expected a listening question');
  const phrase = c.phrases[check.phraseId];
  renderWithApp(<LessonScreen lessonId="u1l1" seed={7} />, { content: c });
  fireEvent.click(screen.getByRole('button', { name: 'Got it, next' }));
  fireEvent.click(screen.getByRole('button', { name: 'Got it, next' }));
  const quick = screen.getByRole('region', { name: 'Quick check' });
  expect(within(quick).getByRole('heading', { name: 'What did you hear?' })).toBeTruthy();
  expect(within(quick).queryByText(phrase.ar)).toBeNull();
  expect((screen.getByRole('button', { name: 'Check' }) as HTMLButtonElement).disabled).toBe(true);
  const choices = within(screen.getByRole('group', { name: 'Choices' })).getAllByRole('button');
  fireEvent.click(choices[check.answer]);
  expect((screen.getByRole('button', { name: 'Check' }) as HTMLButtonElement).disabled).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
  expect(screen.getAllByText(phrase.ar).length).toBeGreaterThan(0);
});

test('a wrong answer keeps her pick in view and plays the right answer at her speed (slow to begin with)', async () => {
  const steps = lessonSteps(l1, c, mulberry32(8));
  const check = steps[2].kind === 'check' ? steps[2].q : null;
  if (check?.kind !== 'listen') throw new Error('expected a listening question');
  renderWithApp(<LessonScreen lessonId="u1l1" seed={7} />, { content: c });
  fireEvent.click(screen.getByRole('button', { name: 'Got it, next' }));
  fireEvent.click(screen.getByRole('button', { name: 'Got it, next' }));
  const wrong = (check.answer + 1) % check.options.length;
  const choices = within(screen.getByRole('group', { name: 'Choices' })).getAllByRole('button');
  fireEvent.click(choices[wrong]);
  FakeAudio.played = [];
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
  await Promise.resolve();
  expect(screen.getByText('Not quite.')).toBeTruthy();
  expect(choices[wrong].className).toMatch(/\bwrong\b/);
  expect(choices[check.answer].className).toMatch(/\bright\b/);
  expect(FakeAudio.played.at(-1)).toMatch(new RegExp(`p/${check.phraseId}\\.s\\.mp3$`));
});

test('a miss in a quick check and one in the practice round add up to a nudge on the Slow button', () => {
  let seed = 1;
  const first = () => buildLessonQuestions(l1, c, [], mulberry32(seed), { typing: false })[0];
  while (!CHOICE_KINDS.includes(first().kind)) seed++;
  const p = defaultProgress();
  renderWithApp(<LessonScreen lessonId="u1l1" seed={seed} />, { content: c, progress: { ...p, settings: { ...p.settings, speed: 'n' } } });
  const nudged = () => screen.getByRole('button', { name: 'Play the answer slowly' }).classList.contains('nudge');
  let missed = false;
  for (const step of lessonSteps(l1, c, mulberry32(seed + 1))) {
    if (step.kind === 'teach') {
      fireEvent.click(screen.getByRole('button', { name: 'Got it, next' }));
      continue;
    }
    pick(step.q, missed);
    if (!missed) expect(nudged()).toBe(false);
    missed = true;
    next();
  }
  expect(missed).toBe(true);
  pick(first(), false);
  expect(nudged()).toBe(true);
});

test('the first question of each kind shows a one-line tip, once', () => {
  const app = renderWithApp(<LessonScreen lessonId="u1l1" seed={7} />, { content: c });
  fireEvent.click(screen.getByRole('button', { name: 'Got it, next' }));
  fireEvent.click(screen.getByRole('button', { name: 'Got it, next' }));
  expect(screen.getByText(/Tip: play it as often/)).toBeTruthy();
  expect(app.progress().seen['hint:listen']).toBe(true);
});

/** Runs lesson 1 with the first question missed once. */
function lessonWithOneMiss() {
  let seed = 1;
  while (!CHOICE_KINDS.includes(buildLessonQuestions(l1, c, [], mulberry32(seed), { typing: false })[0].kind)) seed++;
  const qs = buildLessonQuestions(l1, c, [], mulberry32(seed), { typing: false });
  const app = renderWithApp(<LessonScreen lessonId="u1l1" seed={seed} />, { content: c });
  learn();
  pick(qs[0], false);
  next();
  for (const q of qs.slice(1)) {
    pick(q, true);
    next();
  }
  pick(qs[0], true);
  next();
  return { app, qs, seed };
}

test('lesson complete shows phrases, percent and chips', () => {
  const { qs } = lessonWithOneMiss();
  expect(screen.getByRole('heading', { name: 'Lesson complete' })).toBeTruthy();
  // Counted the way Home counts them: a woman/man/group set is one phrase.
  expect(screen.getByLabelText(`${teachingItems(l1, c).length} phrases`)).toBeTruthy();
  expect(screen.getByLabelText(`${Math.round(((qs.length - 1) / qs.length) * 100)}% correct`)).toBeTruthy();
  const chips = within(screen.getByRole('list', { name: 'What you learned' })).getAllByRole('listitem');
  expect(chips).toHaveLength(teachingItems(l1, c).length);
  expect(chips[0].textContent).toMatch(/How are you\?/);
  expect(screen.getByRole('link', { name: 'Next lesson' }).getAttribute('href')).toBe('#/lesson/u1l2');
});

test('practise the ones I missed runs only those, and saves nothing more', () => {
  const { app, qs, seed } = lessonWithOneMiss();
  const missed = subjectIds(qs[0]);
  const before = app.progress();
  fireEvent.click(screen.getByRole('button', { name: `Practise the ${missed.length} I missed` }));
  const drill = buildReviewQuestions(missed, c, mulberry32(seed + 2));
  expect(drill.flatMap(subjectIds).every((id) => missed.includes(id))).toBe(true);
  for (const q of drill) {
    pick(q, true);
    next();
  }
  expect(screen.getByRole('heading', { name: 'Lesson complete' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /I missed/ })).toBeNull();
  const after = app.progress();
  expect(after.cards).toEqual(before.cards);
  expect(after.xpByDay).toEqual(before.xpByDay);
  expect(after.lessonsDone).toEqual(before.lessonsDone);
});

const bar = () => screen.getAllByRole('progressbar').at(-1)!.getAttribute('aria-valuenow');

test('leaving partway and opening the lesson again carries on from the same card', () => {
  const first = renderWithApp(<LessonScreen lessonId="u1l1" seed={7} />, { content: c });
  fireEvent.click(screen.getByRole('button', { name: 'Got it, next' }));
  expect(bar()).toBe('1');
  first.unmount();
  renderWithApp(<LessonScreen lessonId="u1l1" seed={99} />, { content: c });
  expect(screen.getByRole('region', { name: 'New phrase' })).toBeTruthy();
  expect(bar()).toBe('1');
  fireEvent.click(screen.getByRole('button', { name: 'Got it, next' }));
  expect(screen.getByRole('region', { name: 'Quick check' })).toBeTruthy();
});

test('answers in the practice round survive leaving: same questions, and mistakes and runs still count', () => {
  const qs = buildLessonQuestions(l1, c, [], mulberry32(7), { typing: false });
  const first = renderWithApp(<LessonScreen lessonId="u1l1" seed={7} />, { content: c });
  learn();
  pick(qs[0], false);
  next();
  pick(qs[1], true);
  next();
  const answeredBar = bar();
  first.unmount();
  const app = renderWithApp(<LessonScreen lessonId="u1l1" seed={99} />, { content: c });
  expect(bar()).toBe(answeredBar);
  for (const q of qs.slice(2)) {
    pick(q, true);
    next();
  }
  expect(screen.getByText('Again')).toBeTruthy();
  pick(qs[0], true);
  next();
  expect(screen.getByText('Lesson complete')).toBeTruthy();
  const p = app.progress();
  expect(p.lessonsDone.u1l1).toBe(TODAY);
  expect(p.xpByDay[TODAY]).toBe(lessonXp({ mistakes: 1, bestRun: qs.length }).total);
  expect(loadPlace(localStorage, 'u1l1', c)).toBeNull();
});

test('a lesson left on its first card, with nothing done, keeps no place', () => {
  renderWithApp(<LessonScreen lessonId="u1l1" seed={7} />, { content: c });
  fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
  expect(loadPlace(localStorage, 'u1l1', c)).toBeNull();
});

test('closed after the last answer but before Continue: reopening finishes the lesson', () => {
  const qs = buildLessonQuestions(l1, c, [], mulberry32(7), { typing: false });
  const first = renderWithApp(<LessonScreen lessonId="u1l1" seed={7} />, { content: c });
  learn();
  for (const [i, q] of qs.entries()) {
    pick(q, true);
    if (i < qs.length - 1) next();
  }
  first.unmount();
  const app = renderWithApp(<LessonScreen lessonId="u1l1" seed={99} />, { content: c });
  expect(screen.getByText('Lesson complete')).toBeTruthy();
  expect(app.progress().lessonsDone.u1l1).toBe(TODAY);
  expect(loadPlace(localStorage, 'u1l1', c)).toBeNull();
});

test('a lesson that makes a 7-day streak shows the new achievement', () => {
  const week = Object.fromEntries(['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'].map((d) => [d, 25]));
  const qs = buildLessonQuestions(l1, c, [], mulberry32(7), { typing: false });
  const app = renderWithApp(<LessonScreen lessonId="u1l1" seed={7} />, { content: c, progress: { ...defaultProgress(), xpByDay: week } });
  learn();
  for (const q of qs) {
    pick(q, true);
    next();
  }
  // A 7-day streak brings the Alexandria postcard, after the summary.
  fireEvent.click(screen.getByRole('button', { name: 'See what you earned' }));
  expect(screen.getByRole('heading', { name: 'A postcard from Alexandria' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Keep it' }).getAttribute('href')).toBe('#/lesson/u1l2');
  expect(app.progress().badges.week).toBe(TODAY);
});

test('a lesson asks her to type only once she has turned typing on', () => {
  const kinds = (typing: boolean) => {
    const progress = defaultProgress();
    progress.settings.typing = typing;
    renderWithApp(<LessonScreen lessonId="u1l1" seed={7} />, { content: c, progress });
    fireEvent.click(screen.getByRole('button', { name: 'Got it, next' }));
    const kinds = loadPlace(localStorage, 'u1l1', c)!.questions.map((q) => q.kind);
    cleanup();
    localStorage.clear();
    return kinds;
  };
  expect(kinds(false)).not.toContain('type');
  expect(kinds(true)).toContain('type');
});
