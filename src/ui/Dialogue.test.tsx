import { act, fireEvent, screen, within } from '@testing-library/preact';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { CHARACTER_IDS } from '../content/types';
import { defaultProgress } from '../domain/progress';
import { DIALOGUE_XP } from '../domain/tea';
import { DialogueScreen, SCENE_MS, TYPING_MS } from './Dialogue';
import { renderWithApp } from './testing';

/** Plays instantly: each clip "ends" right after it starts. */
class FakeAudio extends EventTarget {
  static played: string[] = [];
  src = '';
  play() {
    FakeAudio.played.push(this.src);
    queueMicrotask(() => this.dispatchEvent(new Event('ended')));
    return Promise.resolve();
  }
  pause() {}
}

beforeAll(() => vi.stubGlobal('Audio', FakeAudio));
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  vi.useFakeTimers();
  FakeAudio.played = [];
});
afterEach(() => {
  vi.useRealTimers();
});

const c = buildContent(castYaml, [miniYaml]);
const TODAY = '2026-12-14';

/** The same chat, but Tata answers after the learner's line. */
const longer = structuredClone(c);
longer.units[0].dialogue!.lines.push({ id: 'l03', speaker: 'tata', ar: 'يا حبيبتي', tr: 'ya 7abibti', en: 'My dear' });

const wait = (ms = TYPING_MS + 50) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const chat = () => screen.getByRole('list', { name: 'Conversation' });
const replies = () => screen.queryByRole('group', { name: 'Your reply' });
const replyButton = (ar: RegExp) => within(replies()!).getByRole('button', { name: ar });

function answerQuestion(right: boolean) {
  const q = c.units[0].dialogue!.questions[0];
  const options = screen.getByRole('group', { name: 'Choices' });
  const pick = right ? q.answer : (q.answer + 1) % q.options.length;
  fireEvent.click(within(options).getByRole('button', { name: q.options[pick] }));
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
  expect(screen.getByText(right ? "Tamam! That's it." : 'Not quite.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
}

test('family lines arrive one at a time and play', async () => {
  renderWithApp(<DialogueScreen unit={1} seed={1} />, { content: c });
  expect(screen.getByRole('status', { name: 'Tata is typing' })).toBeTruthy();
  expect(within(chat()).queryByText("You've brightened the place!")).toBeNull();
  await wait();
  expect(screen.queryByRole('status', { name: 'Tata is typing' })).toBeNull();
  const line = within(chat()).getByText("You've brightened the place!").closest('li')!;
  expect(within(line).getByText('Tata')).toBeTruthy();
  expect(within(line).getByText('nawwarti!')).toBeTruthy();
  expect(within(line).getByRole('button', { name: 'Play' })).toBeTruthy();
  expect(FakeAudio.played.at(-1)).toMatch(/audio\/d\/u1-dlg\/l01\.s\.mp3$/);
});

test('the typing line, and then the line she answers, are scrolled clear of the reply panel', async () => {
  const scrolled: { el: Element; panel: boolean }[] = [];
  Element.prototype.scrollIntoView = function (this: Element) {
    scrolled.push({ el: this, panel: document.querySelector('.replies') !== null });
  };
  const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('replies') ? 250 : 0;
  });
  try {
    renderWithApp(<DialogueScreen unit={1} seed={1} />, { content: c });
    const typing = screen.getByRole('status', { name: 'Tata is typing' });
    expect(scrolled.some((s) => s.el === typing)).toBe(true);
    await wait();
    expect(replies()).not.toBeNull();
    const last = chat().lastElementChild!;
    expect(scrolled.some((s) => s.el === last && s.panel)).toBe(true);
    // The screen, not just the list, knows the panel's height: it needs that much room below the chat.
    expect(chat().closest('main')!.style.getPropertyValue('--reply-h')).toBe('250px');
  } finally {
    height.mockRestore();
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  }
});

test('her reply choices sit at the bottom', async () => {
  renderWithApp(<DialogueScreen unit={1} seed={1} />, { content: c });
  expect(replies()).toBeNull();
  await wait();
  const group = replies()!;
  expect(group.closest('.bottom-bar')).not.toBeNull();
  const options = within(group).getAllByRole('button');
  expect(options.map((o) => o.querySelector('[lang="ar"]')?.textContent).sort()).toEqual(['إزيكم؟', 'ده نورك', 'مع السلامة'].sort());
});

test('a wrong reply says try another and stays marked', async () => {
  renderWithApp(<DialogueScreen unit={1} seed={1} />, { content: c });
  await wait();
  const wrong = replyButton(/^مع السلامة/);
  fireEvent.click(wrong);
  expect(screen.getByText('Not that one, try another reply.')).toBeTruthy();
  expect(wrong.className).toMatch(/\bwrong\b/);
  expect((wrong as HTMLButtonElement).disabled).toBe(true);
  expect(replies()).not.toBeNull();
  expect(within(chat()).queryByText("That's your light.")).toBeNull();
  fireEvent.click(replyButton(/^ده نورك/));
  expect(within(chat()).getByText("That's your light.")).toBeTruthy();
});

test('tapping during typing does nothing', async () => {
  renderWithApp(<DialogueScreen unit={1} seed={1} />, { content: longer });
  await wait();
  const right = replyButton(/^ده نورك/);
  fireEvent.click(right);
  fireEvent.click(right);
  expect(within(chat()).getAllByText("That's your light.")).toHaveLength(1);
  expect(replies()).toBeNull();
  await wait(10);
  expect(screen.getByRole('status', { name: 'Tata is typing' })).toBeTruthy();
  expect(replies()).toBeNull();
  await wait();
  expect(within(chat()).getAllByText('My dear')).toHaveLength(1);
});

test('questions follow the chat, then it is marked done with its XP', async () => {
  const app = renderWithApp(<DialogueScreen unit={1} seed={1} />, { content: c });
  await wait();
  fireEvent.click(replyButton(/^ده نورك/));
  await wait();
  fireEvent.click(screen.getByRole('button', { name: 'Questions' }));
  expect(screen.getByRole('heading', { name: 'What does Tata say when you arrive?' })).toBeTruthy();
  answerQuestion(false);
  expect(screen.getByText('Conversation complete')).toBeTruthy();
  // The unit's dish still needs its lessons, so that is what comes next.
  expect(screen.getByRole('region', { name: 'Koshari' }).textContent).toContain('Two lessons to go.');
  expect(screen.getByRole('link', { name: 'One more' }).getAttribute('href')).toBe('#/lesson/u1l1');
  expect(app.progress().dialoguesDone).toEqual({ 'u1-dlg': TODAY });
  expect(app.progress().xpByDay[TODAY]).toBe(DIALOGUE_XP);
  // 1 of 2 right: the reply was right first time, the question was missed.
  expect(screen.getByLabelText('50% correct')).toBeTruthy();
});

test('an unknown unit says so and offers the way home', () => {
  renderWithApp(<DialogueScreen unit={9} />, { content: c });
  expect(screen.getByText(/couldn't find that conversation/)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Back' }).getAttribute('href')).toBe('#/');
});

test('the chat that finishes a unit and fills the glass: the full glass, then the new dish, then the sufra', async () => {
  const progress = { ...defaultProgress(), lessonsDone: { u1l1: TODAY, u1l2: TODAY }, xpByDay: { [TODAY]: 30 } };
  renderWithApp(<DialogueScreen unit={1} seed={1} />, { content: c, progress });
  await wait();
  fireEvent.click(replyButton(/^ده نورك/));
  await wait();
  fireEvent.click(screen.getByRole('button', { name: 'Questions' }));
  answerQuestion(true);
  expect(screen.getByRole('img', { name: "Today's glass: 40 of 40 XP, full, with mint. 1 glass of tea so far. 1 sugar cube" })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'See what you earned' }));
  expect(screen.getByRole('heading', { name: "Today's glass is full" })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'See what you earned' }));
  expect(screen.getByRole('heading', { name: 'A new dish for your sufra!' })).toBeTruthy();
  expect(screen.getByRole('img', { name: 'Koshari' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Put it on the table' }).getAttribute('href')).toBe('#/sufra/dish-koshari');
});

test('a chat opens with its scene and who is there, before anyone speaks', async () => {
  const set = structuredClone(longer);
  set.units[0].dialogue!.scene = "You've just arrived at Tata's.";
  renderWithApp(<DialogueScreen unit={1} seed={1} />, { content: set });
  const scene = screen.getByRole('region', { name: 'The scene' });
  expect(within(scene).getByText("You've just arrived at Tata's.")).toBeTruthy();
  expect(within(within(scene).getByRole('list', { name: 'In this chat' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Tata']);
  expect(scene.querySelector('.avatar img')?.getAttribute('src')).toMatch(/art\/face-tata\.webp$/);
  expect(screen.queryByRole('status', { name: 'Tata is typing' })).toBeNull();
  await wait(SCENE_MS + 10);
  expect(screen.getByRole('status', { name: 'Tata is typing' })).toBeTruthy();
  await wait();
  expect(within(chat()).getByText("You've brightened the place!")).toBeTruthy();
});

test('everyone in the family has a face picture; she and the strangers have none', () => {
  const missing = CHARACTER_IDS.filter((id) => !existsSync(join(__dirname, `../../public/art/face-${id}.webp`)));
  expect(missing).toEqual(['me', 'waiter', 'seller']);
});

/** Tata offers tea; "yes" and "no" are both right, and she answers each differently. */
const choice = structuredClone(c);
Object.assign(choice.units[0].dialogue!, {
  tip: 'A host asks more than once.',
  lines: [
    { id: 'l01', speaker: 'tata', ar: 'شاي؟', tr: 'shai?', en: 'Tea?' },
    { id: 'l02', speaker: 'me', ar: 'أيوه', tr: 'aywa', en: 'Yes', or: ['l03'], wrong: [{ ar: 'مع السلامة', tr: 'ma3a s-salama' }] },
    { id: 'l03', speaker: 'me', ar: 'لأ شكرا', tr: 'la2 shokran', en: 'No, thank you' },
    { id: 'l04', speaker: 'tata', ar: 'حاضر', tr: '7ader', en: 'Coming up', after: 'l02' },
    { id: 'l05', speaker: 'tata', ar: 'ليه؟', tr: 'leh?', en: 'Why not?', after: 'l03' },
    { id: 'l06', speaker: 'me', ar: 'ده نورك', tr: 'da nourek', en: "That's your light.", wrong: [{ ar: 'x', tr: 'x' }, { ar: 'y', tr: 'y' }] },
  ],
});

test.each([
  ['the first', /^أيوه/, 'Coming up', 'Why not?', 'No, thank you'],
  ['the other', /^لأ شكرا/, 'Why not?', 'Coming up', 'Yes'],
])('at a choice both replies are right, and %s one brings its own answer', async (_, pick, answer, otherAnswer, otherReply) => {
  const app = renderWithApp(<DialogueScreen unit={1} seed={1} />, { content: choice });
  await wait();
  expect(screen.getByText('What do you say? Two of these work.')).toBeTruthy();
  expect(within(replies()!).getAllByRole('button')).toHaveLength(3);
  fireEvent.click(replyButton(pick));
  await wait();
  expect(within(chat()).getByText(answer)).toBeTruthy();
  expect(within(chat()).queryByText(otherAnswer)).toBeNull();
  expect(within(chat()).queryByText(otherReply)).toBeNull();
  // The next turn has one right reply, so it asks as usual.
  expect(screen.getByText('What do you say?')).toBeTruthy();
  fireEvent.click(replyButton(/^ده نورك/));
  await wait();
  expect(within(chat()).getAllByRole('listitem')).toHaveLength(4);
  fireEvent.click(screen.getByRole('button', { name: 'Questions' }));
  answerQuestion(true);
  expect(screen.getByText('Conversation complete')).toBeTruthy();
  app.unmount();
});

test('her pick is the line that plays', async () => {
  renderWithApp(<DialogueScreen unit={1} seed={1} />, { content: choice });
  await wait();
  fireEvent.click(replyButton(/^لأ شكرا/));
  await wait();
  expect(FakeAudio.played.map((s) => /l\d\d/.exec(s)?.[0])).toEqual(['l01', 'l03', 'l05']);
});

test('a wrong reply at a choice still says try another', async () => {
  renderWithApp(<DialogueScreen unit={1} seed={1} />, { content: choice });
  await wait();
  fireEvent.click(replyButton(/^مع السلامة/));
  expect(screen.getByText('Not that one, try another reply.')).toBeTruthy();
  fireEvent.click(replyButton(/^لأ شكرا/));
  expect(within(chat()).getByText('No, thank you')).toBeTruthy();
});

test('the tip waits for the end of the chat, and a chat with choices says it can go another way', async () => {
  renderWithApp(<DialogueScreen unit={1} seed={1} />, { content: choice });
  await wait();
  expect(screen.queryByRole('region', { name: 'Good to know' })).toBeNull();
  fireEvent.click(replyButton(/^أيوه/));
  await wait();
  fireEvent.click(replyButton(/^ده نورك/));
  await wait();
  const tip = screen.getByRole('region', { name: 'Good to know' });
  expect(within(tip).getByText('A host asks more than once.')).toBeTruthy();
  expect(within(tip).getByText('Play this chat again and pick differently: it goes another way.')).toBeTruthy();
});
