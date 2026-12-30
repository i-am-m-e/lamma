import { fireEvent, screen, within } from '@testing-library/preact';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { defaultProgress } from '../domain/progress';
import { subjectIds, type Q } from '../practice/questions';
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

test('a pair that does not go together is marked until the next try', () => {
  renderWithApp(<QuestionView q={MATCH} answered={false} onAnswer={() => {}} />, { content: c });
  const tile = (side: string, i: number) => within(screen.getByRole('group', { name: side })).getAllByRole('button')[i];
  const ar = tile('Arabic', 0);
  const en = within(screen.getByRole('group', { name: 'English' }))
    .getAllByRole('button')
    .find((b) => b.textContent === c.phrases['u1-hamdulillah'].en)!;
  fireEvent.click(ar);
  fireEvent.click(en);
  expect([ar.className, en.className].every((x) => /\bmiss\b/.test(x))).toBe(true);
});

test('a sentence built right turns green; a wrong one is left as it was', () => {
  const build = (words: string[]) => {
    const { unmount } = renderWithApp(<Practice questions={[BUILD]} onFinish={() => {}} onQuit={() => {}} />, { content: c });
    for (const w of words) fireEvent.click(within(screen.getByRole('group', { name: 'Word tiles' })).getByRole('button', { name: w }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    const cls = screen.getByRole('group', { name: 'Your sentence' }).className;
    unmount();
    return cls;
  };
  expect(build(['ده', 'نورك'])).toBe('build-answer right');
  expect(build(['نورك', 'ده'])).toBe('build-answer');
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

// ---------------------------------------------------------------- a wrong answer's audio

function atSpeed(speed: 'n' | 's') {
  const p = defaultProgress();
  return { ...p, settings: { ...p.settings, speed } };
}

/** Picks a choice on the read question and checks it. */
function answerRead(right: boolean) {
  fireEvent.click(within(screen.getByRole('group', { name: 'Choices' })).getAllByRole('button')[right ? 0 : 1]);
  FakeAudio.played = [];
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
}
/** The answer panel rises before the answer is spoken. */
const panelUp = () => new Promise((r) => setTimeout(r, 330));
const carryOn = () => fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
const slowButton = () => screen.queryByRole('button', { name: 'Play the answer slowly' });
const nudged = () => slowButton()!.classList.contains('nudge');

test('after a wrong answer the right one plays at her chosen speed; Slow plays it slowly just once', async () => {
  const app = renderWithApp(<Practice questions={[READ, READ]} onFinish={() => {}} onQuit={() => {}} />, { content: c, progress: atSpeed('n') });
  answerRead(false);
  expect(FakeAudio.played).toEqual([]); // nothing moves while the Arabic plays
  await panelUp();
  expect(FakeAudio.played).toEqual([expect.stringMatching(/p\/u1-hamdulillah\.n\.mp3$/)]);
  fireEvent.click(screen.getByRole('button', { name: 'Play the answer' }));
  expect(FakeAudio.played.at(-1)).toMatch(/\.n\.mp3$/);
  fireEvent.click(slowButton()!);
  expect(FakeAudio.played.at(-1)).toMatch(/\.s\.mp3$/);
  expect(app.progress().settings.speed).toBe('n');
});

test('carrying on before the answer is spoken leaves the next question quiet', async () => {
  renderWithApp(<Practice questions={[READ, READ]} onFinish={() => {}} onQuit={() => {}} />, { content: c, progress: atSpeed('n') });
  answerRead(false);
  carryOn();
  await panelUp();
  expect(FakeAudio.played).toEqual([]);
});

test('with Slow chosen, the answer plays slowly and needs no second button', async () => {
  renderWithApp(<Practice questions={[READ, READ]} onFinish={() => {}} onQuit={() => {}} />, { content: c, progress: atSpeed('s') });
  answerRead(false);
  expect(FakeAudio.played).toEqual([]); // nothing moves while the Arabic plays
  await panelUp();
  expect(FakeAudio.played).toEqual([expect.stringMatching(/\.s\.mp3$/)]);
  expect(slowButton()).toBeNull();
});

test('every second miss nudges the Slow button; right answers in between do not reset it', () => {
  renderWithApp(<Practice questions={[READ, READ, READ, READ, READ]} onFinish={() => {}} onQuit={() => {}} />, { content: c, progress: atSpeed('n') });
  const seen: boolean[] = [];
  for (const right of [false, true, false, false, false]) {
    answerRead(right);
    if (!right) seen.push(nudged());
    carryOn();
  }
  expect(seen).toEqual([false, true, false, true]);
});

// ---------------------------------------------------------------- typing

const COPY: Q = { kind: 'type', phraseId: 'u1-hamdulillah', show: true };
const RECALL: Q = { kind: 'type', phraseId: 'u1-hamdulillah', show: false };
const ONE_WORD: Q = { kind: 'type', phraseId: 'u1-hamdulillah', show: false, blank: 1 };

function typeAnswer(value: string) {
  fireEvent.input(screen.getByLabelText('Your answer in Arabic'), { target: { value } });
}

test('"Copy it" shows the Arabic and a right-to-left Arabic box with autocorrect off', () => {
  renderWithApp(<QuestionView q={COPY} answered={false} onAnswer={() => {}} />, { content: c });
  expect(screen.getAllByText('الحمد').length).toBeGreaterThan(0);
  const box = screen.getByLabelText('Your answer in Arabic') as HTMLInputElement;
  expect(box.getAttribute('dir')).toBe('rtl');
  expect(box.getAttribute('lang')).toBe('ar');
  expect(box.getAttribute('autocorrect')).toBe('off');
  expect(box.getAttribute('autocomplete')).toBe('off');
  expect(box.getAttribute('spellcheck')).toBe('false');
  expect((screen.getByRole('button', { name: 'Check' }) as HTMLButtonElement).disabled).toBe(true);
});

test('"From memory" shows the English, hides the Arabic and has a play button', () => {
  renderWithApp(<QuestionView q={RECALL} answered={false} onAnswer={() => {}} />, { content: c });
  expect(screen.getByText("Thank God (I'm fine)")).toBeTruthy();
  expect(screen.queryByText('الحمد')).toBeNull();
  expect(screen.getAllByRole('button', { name: /Play/ }).length).toBeGreaterThan(0);
});

test('"The missing word" shows the phrase with a gap, and only that word is checked', () => {
  const onAnswer = vi.fn();
  const { unmount } = renderWithApp(<QuestionView q={ONE_WORD} answered={false} onAnswer={onAnswer} />, { content: c });
  expect(screen.getByRole('heading', { name: 'Type the missing word' })).toBeTruthy();
  expect(screen.getByText("Thank God (I'm fine)")).toBeTruthy();
  const frame = screen.getByLabelText('The phrase, with a word missing');
  expect(frame.textContent).toContain('الحمد');
  expect(frame.textContent).not.toContain('لله');
  typeAnswer('لله');
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
  expect(onAnswer).toHaveBeenCalledWith(true);
  unmount();
  const wrong = vi.fn();
  renderWithApp(<QuestionView q={ONE_WORD} answered={false} onAnswer={wrong} />, { content: c });
  typeAnswer('الحمد');
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
  expect(wrong).toHaveBeenCalledWith(false);
});

test('the first typing question says how to add the Arabic keyboard on an iPhone, once', () => {
  const app = renderWithApp(<QuestionView q={COPY} answered={false} onAnswer={() => {}} />, { content: c });
  expect(screen.getByText(/Settings → General → Keyboard → Keyboards/)).toBeTruthy();
  expect(screen.getByText(/globe key/)).toBeTruthy();
  expect(app.progress().seen['hint:type']).toBe(true);
});

test('Latin letters: the keyboard hint shows and Check waits', () => {
  renderWithApp(<QuestionView q={COPY} answered={false} onAnswer={() => {}} />, { content: c });
  typeAnswer('el7amdulillah');
  expect(screen.getByText(/That's the English keyboard/)).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Check' }) as HTMLButtonElement).disabled).toBe(true);
});

test('a right answer is all green; Enter checks it', () => {
  const onAnswer = vi.fn();
  const { container } = renderWithApp(<QuestionView q={COPY} answered={false} onAnswer={onAnswer} />, { content: c });
  typeAnswer('الحمد لله');
  fireEvent.submit(screen.getByLabelText('Your answer in Arabic').closest('form')!);
  expect(onAnswer).toHaveBeenCalledWith(true);
  expect(container.querySelector('.pen .pen-bad, .pen .pen-extra, .pen .pen-missing')).toBeNull();
  expect(container.querySelector('.pen .pen-ok')).toBeTruthy();
});

test('a spelling Egyptians also use is right, with the usual spelling shown', () => {
  const onAnswer = vi.fn();
  renderWithApp(<QuestionView q={{ kind: 'type', phraseId: 'u1-nawwarti', show: true }} answered={false} onAnswer={onAnswer} />, { content: c });
  typeAnswer('نورتى');
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
  expect(onAnswer).toHaveBeenCalledWith(true);
  expect(screen.getByText(/Usually written/)).toBeTruthy();
});

test('a wrong letter is marked in red, with what to fix, and the joins kept', () => {
  const onAnswer = vi.fn();
  const { container } = renderWithApp(<QuestionView q={COPY} answered={false} onAnswer={onAnswer} />, { content: c });
  typeAnswer('الهمد لله');
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
  expect(onAnswer).toHaveBeenCalledWith(false);
  expect(screen.getByText(/To fix/).textContent).toContain('ح, not ه');
  // ل joins ه and ه joins م, so the red ه carries a zero-width joiner on both sides.
  expect(container.querySelector('.pen .pen-bad')!.textContent).toBe('\u200dه\u200d');
});

test('a missing letter is shown where it belongs', () => {
  const { container } = renderWithApp(<QuestionView q={COPY} answered={false} onAnswer={() => {}} />, { content: c });
  typeAnswer('الحمد له');
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
  expect(container.querySelector('.pen .pen-missing')!.textContent).toContain('ل');
  expect(screen.getByText(/To fix/).textContent).toContain('add ل');
});

test('the empty box says to tap it and type', () => {
  renderWithApp(<QuestionView q={COPY} answered={false} onAnswer={() => {}} />, { content: c });
  expect((screen.getByLabelText('Your answer in Arabic') as HTMLInputElement).placeholder).toBe('Tap here to type');
});

test("can't type: one tap swaps every typing question left for a tapping one on the same phrase", () => {
  const onFinish = vi.fn();
  const places: { queue: Q[] }[] = [];
  renderWithApp(<Practice questions={[COPY, READ, ONE_WORD]} onFinish={onFinish} onQuit={() => {}} onPlace={(p) => places.push(p)} />, { content: c });
  fireEvent.click(screen.getByRole('button', { name: "Can't type Arabic now? Tap instead" }));
  expect(screen.queryByLabelText('Your answer in Arabic')).toBeNull();
  const queue = places[places.length - 1].queue;
  expect(queue).toHaveLength(3);
  expect(queue.every((q) => q.kind !== 'type')).toBe(true);
  expect(queue.map(subjectIds)).toEqual([['u1-hamdulillah'], ['u1-hamdulillah'], ['u1-hamdulillah']]);
  expect(onFinish).not.toHaveBeenCalled(); // swapped, not skipped: she still answers it
});

test('the way out goes once she has answered', () => {
  renderWithApp(<Practice questions={[COPY]} onFinish={() => {}} onQuit={() => {}} />, { content: c });
  typeAnswer('الحمد لله');
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
  expect(screen.queryByRole('button', { name: /Tap instead/ })).toBeNull();
});

test('understanding by ear and remembering without help get their own warm words', () => {
  const listen: Q = { kind: 'listen', phraseId: 'u1-hamdulillah', options: ['Thank God (I\'m fine)', 'Hi'], answer: 0 };
  const head = (q: Q, act: () => void) => {
    const { unmount } = renderWithApp(<Practice questions={[q]} onFinish={() => {}} onQuit={() => {}} />, { content: c });
    act();
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    const text = document.querySelector('.fb-head')!.textContent;
    unmount();
    return text;
  };
  const type = (v: string) => () => fireEvent.input(screen.getByRole('textbox'), { target: { value: v } });
  expect(head(listen, () => fireEvent.click(screen.getByRole('button', { name: /^Thank God/ })))).toBe('Tamam! You got that by ear.');
  expect(head(RECALL, type('الحمد لله'))).toBe('Tamam! You remembered that yourself.');
  expect(head(COPY, type('الحمد لله'))).toBe("Tamam! That's it.");
});
