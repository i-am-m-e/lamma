import { fireEvent, screen, within } from '@testing-library/preact';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { ALL_CLEAR_XP, reviewRoundXp } from '../domain/game';
import { defaultProgress, type Progress } from '../domain/progress';
import type { Card } from '../domain/srs';
import type { Q } from '../practice/questions';
import { roundQuestions, ReviewScreen } from './Review';
import { plainUnitYaml, renderWithApp } from './testing';

const TODAY = '2026-12-14';
const c = buildContent(castYaml, [miniYaml, plainUnitYaml(2, 30)]);
const ids = Array.from({ length: 30 }, (_, i) => `w${i}`);

/** Learning-stage cards (questions are hear-or-read), all due; lower numbers are more at risk. */
function dueProgress(n = 30, over: Partial<Card> = {}): Progress {
  const cards: Record<string, Card> = {};
  ids.slice(0, n).forEach((id, i) => {
    cards[id] = { box: 1, due: '2026-12-13', seen: 2, wrong: 0, s: 1 + i / 100, d: 5, r: '2026-12-11', ...over };
  });
  return { ...defaultProgress(), cards };
}

class FakeAudio extends EventTarget {
  src = '';
  play() {
    return Promise.resolve();
  }
  pause() {}
}
beforeAll(() => vi.stubGlobal('Audio', FakeAudio));
afterAll(() => vi.unstubAllGlobals());
afterEach(() => {
  location.hash = '';
  localStorage.clear();
});

function answer(q: Q, right: boolean) {
  if (q.kind !== 'listen' && q.kind !== 'read') throw new Error(`unexpected ${q.kind}`);
  const choices = within(screen.getByRole('group', { name: 'Choices' })).getAllByRole('button');
  fireEvent.click(choices[right ? q.answer : (q.answer + 1) % q.options.length]);
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
}

/** Answer a whole round as built by the screen: right, except the ids in `wrong` (first try only). */
function playRound(round: { questions: Q[]; encore: Q[] }, wrong: string[] = []) {
  const misses = round.questions.filter((q) => 'phraseId' in q && wrong.includes(q.phraseId));
  for (const q of round.questions) answer(q, !('phraseId' in q && wrong.includes(q.phraseId)));
  for (const q of misses) answer(q, true); // comebacks
  for (const q of round.encore) answer(q, true);
}

/** From a break to the next round: through any prizes the round won (a perfect round wins a drink). */
function nextRound() {
  const see = screen.queryByRole('button', { name: 'See what you earned' });
  if (!see) return fireEvent.click(screen.getByRole('button', { name: 'Keep going' }));
  fireEvent.click(see);
  for (let b; (b = screen.queryByRole('button', { name: /^(See what you earned|Keep it|Keep going)$/ })); ) fireEvent.click(b);
}

test('after a right answer she can say she knew it easily, and that phrase comes back later than the rest', () => {
  const progress = dueProgress(20);
  const app = renderWithApp(<ReviewScreen seed={5} />, { content: c, progress });
  const round = roundQuestions(ids.slice(0, 20), 0, c, progress, 5);
  const [first, second, ...rest] = round.questions as Extract<Q, { kind: 'listen' | 'read' }>[];
  // A miss offers no "Knew it easily".
  fireEvent.click(within(screen.getByRole('group', { name: 'Choices' })).getAllByRole('button')[(first.answer + 1) % first.options.length]);
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
  expect(screen.queryByRole('button', { name: 'Knew it easily' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  // A right answer does.
  fireEvent.click(within(screen.getByRole('group', { name: 'Choices' })).getAllByRole('button')[second.answer]);
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
  fireEvent.click(screen.getByRole('button', { name: 'Knew it easily' }));
  for (const q of rest) answer(q, true);
  answer(first, true); // its comeback
  for (const q of round.encore) answer(q, true);
  const p = app.progress();
  const later = (id: string) => p.cards[id].due;
  expect(later(second.phraseId) > later(rest[0].phraseId)).toBe(true);
  expect(p.cards[first.phraseId].wrong).toBe(1);
}, 20_000); // a whole round of 20, which a busy computer can take a while over

test('a round that makes a whole lesson Strong saves its breakfast plate, so a later lapse keeps it', () => {
  const cards: Record<string, Card> = {};
  ids.forEach((id, i) => {
    cards[id] = i < 10
      ? { box: 5, due: '2027-02-01', seen: 6, wrong: 0, s: 60, d: 3, r: '2026-12-10' }
      : { box: 1, due: '2026-12-13', seen: 2, wrong: 0, s: 2.9, d: 3, r: '2026-10-01' };
  });
  const progress = { ...defaultProgress(), cards };
  const app = renderWithApp(<ReviewScreen seed={5} />, { content: c, progress });
  const round = roundQuestions(ids.slice(10), 0, c, progress, 5);
  playRound(round);
  expect(app.progress().plates).toEqual({ [c.units[1].lessons[0].id]: TODAY });
});

test('30 due: a round of 20, graded and counted when it ends, then a break', () => {
  const progress = dueProgress();
  const app = renderWithApp(<ReviewScreen seed={5} />, { content: c, progress });
  const round = roundQuestions(ids.slice(0, 20), 0, c, progress, 5);
  expect(round.questions).toHaveLength(20);
  playRound(round);
  const p = app.progress();
  for (const id of ids.slice(0, 20)) expect(p.cards[id].r).toBe(TODAY);
  for (const id of ids.slice(20)) expect(p.cards[id]).toEqual(progress.cards[id]);
  expect(p.reviewsByDay[TODAY]).toBe(20);
  expect(p.xpByDay[TODAY]).toBe(reviewRoundXp(20, 20).total);
  expect(screen.getByText('Round 1 done')).toBeTruthy();
  expect(screen.getByText('shai ben-ne3na3?')).toBeTruthy();
  expect(screen.getByText('10 left today')).toBeTruthy();
  expect(screen.getByLabelText('20 stronger')).toBeTruthy();
  expect(screen.getByLabelText('100% right first try')).toBeTruthy();
  // All right first time: a perfect round, whose drink comes before the next round.
  expect(screen.getByRole('button', { name: 'See what you earned' })).toBeTruthy();
});

test('each review question says how strong its phrase is; strong ones get the harder questions', () => {
  const { unmount } = renderWithApp(<ReviewScreen seed={5} />, { content: c, progress: dueProgress() });
  const chip = screen.getByText('Learning').closest('.strength-chip') as HTMLElement;
  expect(within(chip).getByRole('img', { name: 'Strength 2 of 5' })).toBeTruthy();
  unmount();
  renderWithApp(<ReviewScreen seed={5} />, { content: c, progress: dueProgress(30, { s: 40, due: '2026-12-13' }) });
  expect(screen.getByText('Strong · harder question')).toBeTruthy();
  expect(screen.getByRole('img', { name: 'Strength 4 of 5' })).toBeTruthy();
});

test('Done for now goes home and leaves the rest due', () => {
  const progress = dueProgress();
  const app = renderWithApp(<ReviewScreen seed={5} />, { content: c, progress });
  playRound(roundQuestions(ids.slice(0, 20), 0, c, progress, 5));
  expect(screen.getByRole('link', { name: 'Done for now' }).getAttribute('href')).toBe('#/');
  for (const id of ids.slice(20)) expect(app.progress().cards[id].due).toBe('2026-12-13');
});

test('keep going to the last round: All clear, +10 XP once', () => {
  const progress = dueProgress();
  const app = renderWithApp(<ReviewScreen seed={5} />, { content: c, progress });
  playRound(roundQuestions(ids.slice(0, 20), 0, c, progress, 5));
  nextRound();
  const second = roundQuestions(ids.slice(20), 1, c, app.progress(), 5);
  playRound(second, ['w25']);
  const p = app.progress();
  expect(p.reviewsByDay[TODAY]).toBe(30);
  expect(p.cards.w25.wrong).toBe(1);
  expect(screen.getByRole('heading', { name: 'All clear' })).toBeTruthy();
  // The run restarts after the miss and carries on through its comeback.
  const k = second.questions.findIndex((q) => 'phraseId' in q && q.phraseId === 'w25');
  const best = Math.max(k, second.questions.length - k);
  expect(p.xpByDay[TODAY]).toBe(reviewRoundXp(20, 20).total + reviewRoundXp(10, best).total + ALL_CLEAR_XP);
  expect(screen.getByText((_, el) => el?.tagName === 'LI' && el.textContent === `All clear +${ALL_CLEAR_XP}`)).toBeTruthy();
});

test('a tricky phrase shows its card before the round and is asked once more at the end, ungraded', () => {
  const progress = dueProgress(3);
  progress.cards.w1 = { ...progress.cards.w1, wrong: 4, seen: 6 };
  const app = renderWithApp(<ReviewScreen seed={7} />, { content: c, progress });
  const round = roundQuestions(ids.slice(0, 3), 0, c, progress, 7);
  expect(round.encore).toHaveLength(1);
  expect(screen.getByRole('region', { name: 'Tricky one · a quick look first' }).textContent).toContain('Word number 1');
  expect(screen.queryByText('New phrase')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Got it, next' }));
  for (const q of round.questions) answer(q, true);
  answer(round.encore[0], false); // the encore, wrong: changes nothing
  expect(app.progress().cards.w1.wrong).toBe(4);
  expect(app.progress().cards.w1.r).toBe(TODAY);
  expect(screen.getByRole('heading', { name: 'All clear' })).toBeTruthy();
});

test('leaving partway through a round keeps nothing from it', () => {
  const progress = dueProgress();
  const app = renderWithApp(<ReviewScreen seed={5} />, { content: c, progress });
  const round = roundQuestions(ids.slice(0, 20), 0, c, progress, 5);
  for (const q of round.questions.slice(0, 5)) answer(q, true);
  fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Leave' }));
  expect(location.hash).toBe('#/');
  expect(app.progress().cards).toEqual(progress.cards);
  expect(app.progress().reviewsByDay).toEqual({});
  expect(app.progress().xpByDay).toEqual({});
});

test("once 100 are answered today, the rest waits for tomorrow", () => {
  const progress = { ...dueProgress(), reviewsByDay: { [TODAY]: 100 } };
  renderWithApp(<ReviewScreen seed={5} />, { content: c, progress });
  expect(screen.getByRole('heading', { name: "That's today's review" })).toBeTruthy();
  expect(screen.getByText('30 more wait for tomorrow.')).toBeTruthy();
});

test('nothing due says when phrases come back, and keeps the tab bar', () => {
  const progress = dueProgress(2, { due: '2026-12-15' });
  renderWithApp(<ReviewScreen seed={1} />, { content: c, progress });
  expect(screen.getByRole('heading', { name: 'Nothing due today' })).toBeTruthy();
  expect(screen.getByText('2 phrases come back tomorrow.')).toBeTruthy();
  const tabs = screen.getByRole('navigation', { name: 'Main' });
  expect(within(tabs).getByRole('link', { name: /Today/ }).getAttribute('aria-current')).toBe('page');
});

test('leaving warns that the round will be lost; after a finished round, that the rest is kept', () => {
  const progress = dueProgress();
  renderWithApp(<ReviewScreen seed={5} />, { content: c, progress });
  fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
  expect(screen.getByText("What you've done in it so far won't be saved.")).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Keep going' }));
  playRound(roundQuestions(ids.slice(0, 20), 0, c, progress, 5));
  nextRound();
  fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
  expect(screen.getByText("This round won't be saved. The rounds you finished are kept.")).toBeTruthy();
});

test('a perfect round of 20 earns Perfect round, shown after the break with its drink and saved with the day', () => {
  const progress = dueProgress();
  const app = renderWithApp(<ReviewScreen seed={5} />, { content: c, progress });
  playRound(roundQuestions(ids.slice(0, 20), 0, c, progress, 5));
  fireEvent.click(screen.getByRole('button', { name: 'See what you earned' }));
  expect(screen.getByRole('heading', { name: 'Perfect round' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Keep going' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Done for now' }).getAttribute('href')).toBe('#/');
  expect(app.progress().badges['perfect-round']).toBe(TODAY);
});

test('a round with a miss earns no Perfect round', () => {
  const progress = dueProgress();
  const app = renderWithApp(<ReviewScreen seed={5} />, { content: c, progress });
  playRound(roundQuestions(ids.slice(0, 20), 0, c, progress, 5), ['w3']);
  expect(screen.queryByRole('region', { name: 'New achievements' })).toBeNull();
  expect(app.progress().badges).toEqual({});
});

test('the round that fills the glass pours it, then shows the full glass and its cube before the next round', () => {
  const progress = { ...dueProgress(), xpByDay: { [TODAY]: 25 } };
  const { container } = renderWithApp(<ReviewScreen seed={5} />, { content: c, progress });
  playRound(roundQuestions(ids.slice(0, 20), 0, c, progress, 5));
  expect(screen.getByRole('heading', { name: 'Your glass is full' })).toBeTruthy();
  expect(screen.getByRole('img', { name: /^Today's glass: 40 of 40 XP, full/ })).toBeTruthy();
  expect(screen.getByText('esh-shai gahez!')).toBeTruthy();
  expect(screen.queryByText('shai ben-ne3na3?')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'See what you earned' }));
  expect(screen.getByRole('heading', { name: "Today's glass is full" })).toBeTruthy();
  expect(container.querySelector('.cube-fall')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'See what you earned' }));
  expect(screen.getByRole('heading', { name: 'Perfect round' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Keep going' }));
  expect(screen.queryByRole('heading', { name: 'Perfect round' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Leave' })).toBeTruthy();
});

test('review everything: every learned phrase, weakest first, even when none is due, and outside the daily 100', () => {
  const progress = dueProgress(30, { due: '2026-12-20' });
  const app = renderWithApp(<ReviewScreen seed={5} all />, { content: c, progress });
  playRound(roundQuestions(ids.slice(0, 20), 0, c, progress, 5));
  const p = app.progress();
  for (const id of ids.slice(0, 20)) expect(p.cards[id].r).toBe(TODAY);
  for (const id of ids.slice(20)) expect(p.cards[id]).toEqual(progress.cards[id]);
  expect(p.reviewsByDay[TODAY]).toBeUndefined();
  expect(screen.getByText('Round 1 done')).toBeTruthy();
  expect(screen.getByText('10 left')).toBeTruthy();
});
