import { cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { content } from '../content';
import { defaultProgress } from '../domain/progress';
import { mulberry32 } from '../practice/rng';
import { buildSpelling, plainEnglish, type SpellKind, type SpellQ } from '../practice/spelling';
import { SpellingScreen } from './Spelling';
import { renderWithApp } from './testing';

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
});

const SEED = 5;
const round = (kind: SpellKind) => buildSpelling(kind, content, {}, mulberry32(SEED));
const open = (kind?: SpellKind) => {
  const p = defaultProgress();
  return renderWithApp(<SpellingScreen kind={kind} seed={SEED} />, { content, progress: { ...p, settings: { ...p.settings, speed: 'n' } } });
};
const choices = () => within(screen.getByRole('group', { name: 'Choices' })).getAllByRole('button');
function answer(q: SpellQ, right: boolean) {
  fireEvent.click(choices()[right ? q.answer : (q.answer + 1) % q.options.length]);
  FakeAudio.played = [];
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
}
const next = () => fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
/** The first question of a kind, reached by answering the ones before it right. */
function reach(kind: SpellKind, ok: (q: SpellQ) => boolean): SpellQ {
  open(kind);
  for (const q of round(kind)) {
    if (ok(q)) return q;
    answer(q, true);
    next();
  }
  throw new Error('no such question in this round');
}

test('the Spelling page offers the three practices and the group chats', () => {
  open();
  expect(screen.getByRole('heading', { level: 1, name: 'Spelling' })).toBeTruthy();
  const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
  for (const k of ['letters', 'vowels', 'messages']) expect(hrefs).toContain(`#/spelling/${k}`);
  expect(hrefs).toContain('#/chats');
});

test('it names what she finds hard, once there is enough to go on', () => {
  const p = defaultProgress();
  renderWithApp(<SpellingScreen />, { content, progress: { ...p, spelling: { 'letter-t': { n: 6, miss: 0.8 }, 'letter-s': { n: 1, miss: 0.9 } } } });
  const link = screen.getByRole('link', { name: /Which letter/ });
  expect(within(link).getByText('Tricky for you: ت and ط')).toBeTruthy();
});

test('which letter: plays at her speed, hides the letter and the English letters, then explains', () => {
  open('letters');
  const q = round('letters')[0];
  expect(FakeAudio.played.at(-1)).toContain(`${q.clip}.n.mp3`);
  expect(screen.getByRole('heading', { name: 'Which letter is missing?' })).toBeTruthy();
  expect(choices().map((b) => b.textContent)).toEqual(q.options);
  expect(screen.queryByText(q.shown.tr)).toBeNull();
  answer(q, true);
  expect(screen.getByText(q.shown.tr)).toBeTruthy();
  expect(screen.getByRole('status').textContent).toContain(q.why);
  expect(FakeAudio.played).toEqual([]); // she has just heard it
});

test('long or short: two spellings to choose from', () => {
  open('vowels');
  const q = round('vowels')[0];
  expect(screen.getByRole('heading', { name: 'Which spelling is right?' })).toBeTruthy();
  expect(choices().map((b) => b.textContent)).toEqual(q.options);
  answer(q, false);
  expect(screen.getByText('Not quite.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Play the answer slowly' })).toBeTruthy();
});

test('a family message: no sound or English letters until she answers, then it plays', async () => {
  const q = reach('messages', (x) => x.task === 'read');
  const name = content.cast[q.who!].name;
  expect(screen.getByRole('heading', { name: `${name} texts you. What does it mean?` })).toBeTruthy();
  // Questions already answered stay on the page, hidden, so look only at the one on screen.
  const onScreen = [...document.querySelectorAll('.spell-text')].filter((el) => !el.closest('[hidden]'));
  expect(onScreen.map((el) => el.textContent)).toEqual([q.text]);
  expect(screen.queryByRole('button', { name: /^Play/ })).toBeNull();
  expect(screen.queryByText(q.shown.tr)).toBeNull();
  answer(q, true);
  await vi.waitFor(() => expect(FakeAudio.played.at(-1)).toContain(`${q.clip}.n.mp3`));
  expect(screen.getByText(q.shown.tr)).toBeTruthy();
});

test('a message she sends: she picks how it is said to that person', () => {
  const q = reach('messages', (x) => x.task === 'who');
  expect(screen.getByRole('heading', { name: `You text ${content.cast[q.who!].name}. How do you say it?` })).toBeTruthy();
  expect(screen.getByText(q.text!)).toBeTruthy();
  expect(screen.getByText(plainEnglish(q.shown.en))).toBeTruthy();
  expect(choices().map((b) => b.textContent)).toEqual(q.options);
});

test('a round: the miss comes back once, the scores are saved, and lessons, reviews and XP are not touched', () => {
  const app = open('letters');
  const qs = round('letters');
  qs.forEach((q, i) => {
    answer(q, i !== 0);
    next();
  });
  expect(screen.getByText('Again')).toBeTruthy();
  answer(qs[0], true);
  next();
  expect(screen.getByRole('heading', { level: 1, name: '9 of 10 right first try' })).toBeTruthy();
  const missed = screen.getByRole('list', { name: 'Worth another look' });
  expect(missed.textContent).toContain(qs[0].word);
  const p = app.progress();
  expect(p.spelling[qs[0].skill!].n).toBeGreaterThan(0);
  expect(Object.values(p.spelling).reduce((n, s) => n + s.n, 0)).toBe(10);
  expect([p.xpByDay, p.cards, p.lessonsDone]).toEqual([{}, {}, {}]);
  fireEvent.click(screen.getByRole('button', { name: 'Go again' }));
  expect(screen.getByRole('heading', { name: 'Which letter is missing?' })).toBeTruthy();
  cleanup();
});

test('leaving partway asks first', () => {
  open('vowels');
  fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Leave' }));
  expect(location.hash).toBe('#/spelling');
});
