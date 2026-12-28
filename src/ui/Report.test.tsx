import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { App } from '../app';
import { content } from '../content';
import { defaultProgress, STORAGE_KEY } from '../domain/progress';
import { CONTACT } from '../report';
import { resetProgressCache } from '../state';

vi.mock('../audio/player', async (real) => ({ ...(await real<typeof import('../audio/player')>()), play: vi.fn(async () => {}) }));

function open(hash: string) {
  location.hash = hash;
  return render(<App />);
}
const button = () => screen.getByRole('button', { name: 'Report a problem' });
const mail = () => decodeURIComponent(screen.getByRole('link', { name: 'Use my own email instead' }).getAttribute('href')!);
const words = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'What went wrong?' });
const address = () => screen.getByRole<HTMLInputElement>('textbox', { name: /Your email/ });
const type = (el: HTMLElement, value: string) => fireEvent.input(el, { target: { value } });
const sendButton = () => screen.getByRole<HTMLButtonElement>('button', { name: /^Send/ });

/** The store's answer to a report; every other call gets nothing. */
let answer: () => Promise<Response>;
const store = vi.fn(async (url: string, _init?: RequestInit) => (url.endsWith('/v1/report') ? answer() : new Response(null, { status: 404 })));
const sent = () => store.mock.calls.filter(([url]) => url.endsWith('/v1/report')).map(([, init]) => JSON.parse(String(init!.body)));

beforeEach(() => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...defaultProgress(), settings: { ...defaultProgress().settings, welcomed: true, name: 'Zanzibar' } }));
  localStorage.setItem('lamma.account', JSON.stringify({ username: 'secretuser', token: 't' }));
  resetProgressCache();
  answer = async () => new Response(null, { status: 204 });
  vi.stubGlobal('fetch', store);
});
afterEach(() => {
  cleanup();
  store.mockClear();
  vi.unstubAllGlobals();
  localStorage.clear();
  location.hash = '';
});

test.each(['#/', '#/lessons', '#/sufra', '#/cookbook', '#/cookbook/ful', '#/spelling', '#/grammar', '#/chats', '#/fazzoura', '#/settings', '#/privacy', '#/phrases/1', '#/start', '#/account/new', '#/review', '#/check'])(
  '%s has a Report a problem button',
  (hash) => {
    open(hash);
    fireEvent.click(button());
    expect(mail()).toContain(`(${hash})`);
  },
);

test('it opens a box first, sends nothing by itself, and Cancel closes it', () => {
  open('#/lessons');
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(button());
  const box = screen.getByRole('dialog', { name: 'Report a problem' });
  expect(sendButton().disabled).toBe(true);
  expect(mail()).toContain(`mailto:${CONTACT}`);
  fireEvent.click(within(box).getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(sent()).toEqual([]);
});

test('her words are sent from inside Lamma, with the page and what is showing', async () => {
  open('#/lesson/u1l1');
  fireEvent.click(screen.getAllByRole('button', { name: 'Report a problem' })[0]);
  type(words(), '  The clip says the wrong word.  ');
  fireEvent.click(sendButton());
  await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/Thank you/));
  const lesson = content.units[0].lessons[0];
  expect(sent()).toHaveLength(1);
  expect(sent()[0]).toEqual({
    page: `Unit 1, lesson 1: ${lesson.title}`,
    message: 'The clip says the wrong word.',
    details: expect.stringContaining(content.phrases[lesson.phraseIds[0]].ar),
  });
  expect(screen.queryByRole('textbox')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('the box shows exactly what goes with it', async () => {
  open('#/lessons');
  fireEvent.click(button());
  const shown = screen.getByRole('dialog').querySelector('details pre')!.textContent;
  type(words(), 'Hm');
  fireEvent.click(sendButton());
  await waitFor(() => expect(sent()).toHaveLength(1));
  expect(sent()[0].details).toBe(shown);
});

test('her email address goes only if she adds it, and a mistyped one is caught first', async () => {
  open('#/lessons');
  fireEvent.click(button());
  type(words(), 'Hm');
  type(address(), 'mai at example');
  fireEvent.click(sendButton());
  expect(screen.getByRole('alert').textContent).toMatch(/email/);
  expect(sent()).toEqual([]);
  type(address(), 'mai@example.com');
  expect(screen.queryByRole('alert')).toBeNull();
  fireEvent.click(sendButton());
  await waitFor(() => expect(sent()).toHaveLength(1));
  expect(sent()[0].replyTo).toBe('mai@example.com');
});

test('tapping Send twice sends once', async () => {
  let go = (_: Response) => {};
  answer = () => new Promise((r) => (go = r));
  open('#/lessons');
  fireEvent.click(button());
  type(words(), 'Hm');
  fireEvent.click(sendButton());
  await waitFor(() => expect(sendButton().disabled).toBe(true));
  fireEvent.click(sendButton());
  go(new Response(null, { status: 204 }));
  await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/Thank you/));
  expect(sent()).toHaveLength(1);
});

test.each([
  ['there is no connection', () => Promise.reject(new Error('offline')), /couldn't be sent/],
  ['the mail did not go', async () => new Response('{"error":"unsent"}', { status: 502 }), /couldn't be sent/],
  ['it is not set up', async () => new Response('{"error":"off"}', { status: 503 }), /couldn't be sent/],
  ['there were too many today', async () => new Response('{"error":"wait"}', { status: 429 }), /too many/i],
])('when %s, her words stay and go into her own email', async (_, reply, says) => {
  answer = reply as never;
  open('#/lessons');
  fireEvent.click(button());
  type(words(), 'The clip is silent.');
  fireEvent.click(sendButton());
  await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(says));
  expect(words().value).toBe('The clip is silent.');
  expect(mail()).toContain('The clip is silent.');
  expect(mail()).toContain('Page: Lessons');
});

test('in a lesson it names the lesson, the step and the phrase showing', () => {
  open('#/lesson/u1l1');
  const [first] = screen.getAllByRole('button', { name: 'Report a problem' });
  fireEvent.click(first);
  const lesson = content.units[0].lessons[0];
  expect(mail()).toContain(`Unit 1, lesson 1: ${lesson.title}`);
  expect(mail()).toMatch(/Step: 1 of \d+/);
  expect(mail()).toContain(content.phrases[lesson.phraseIds[0]].ar);
});

test('the name and the username are never in it', async () => {
  open('#/');
  fireEvent.click(button());
  expect(mail()).not.toMatch(/Zanzibar|secretuser/i);
  type(words(), 'Hm');
  fireEvent.click(sendButton());
  await waitFor(() => expect(sent()).toHaveLength(1));
  expect(JSON.stringify(sent())).not.toMatch(/Zanzibar|secretuser/i);
  expect(new Headers(store.mock.calls.find(([url]) => url.endsWith('/v1/report'))![1]!.headers).get('authorization')).toBeNull();
});

test('when it can\'t be sent and there is no email app, it can be copied, words and all', async () => {
  const writeText = vi.fn(async (_: string) => {});
  Object.assign(navigator, { clipboard: { writeText } });
  answer = () => Promise.reject(new Error('offline'));
  open('#/lessons');
  fireEvent.click(button());
  expect(screen.queryByRole('button', { name: 'Copy it instead' })).toBeNull();
  type(words(), 'The clip is silent.');
  fireEvent.click(sendButton());
  fireEvent.click(await screen.findByRole('button', { name: 'Copy it instead' }));
  await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/Copied/));
  expect(writeText.mock.calls[0][0]).toMatch(/^The clip is silent\.\n[\s\S]*Page: Lessons/);
  expect(screen.getByRole('status').textContent).toContain(CONTACT);
});

test('Share feedback in Settings sends her words, her device and the version, and nothing about the page', async () => {
  open('#/settings');
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Share feedback' }));
  const box = screen.getByRole('dialog', { name: 'Share feedback' });
  expect(sendButton().disabled).toBe(true);
  type(screen.getByRole('textbox', { name: 'What would you like to say?' }), ' I love the riddles. ');
  const shown = box.querySelector('details pre')!.textContent!;
  fireEvent.click(sendButton());
  await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/Thank you/));
  expect(sent()).toEqual([{ kind: 'feedback', message: 'I love the riddles.', details: shown }]);
  expect(shown).toMatch(/^Device: .+\nLamma version: .+$/);
  expect(JSON.stringify(sent())).not.toMatch(/Zanzibar|secretuser|settings/i);
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('feedback that can\'t be sent stays, and goes into her own email', async () => {
  answer = () => Promise.reject(new Error('offline'));
  open('#/settings');
  fireEvent.click(screen.getByRole('button', { name: 'Share feedback' }));
  type(screen.getByRole('textbox', { name: 'What would you like to say?' }), 'More riddles please.');
  type(address(), 'mai@example.com');
  fireEvent.click(sendButton());
  await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/couldn't be sent/));
  expect(sent()[0].replyTo).toBe('mai@example.com');
  expect(mail()).toMatch(new RegExp(`^mailto:${CONTACT}\\?subject=Lamma feedback&body=More riddles please\\.`));
  expect(mail()).not.toMatch(/problem|Page:/);
});

test('Report a problem in Settings still opens its own box', () => {
  open('#/settings');
  fireEvent.click(button());
  expect(screen.getByRole('dialog', { name: 'Report a problem' })).toBeTruthy();
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
});

test('going to another page closes the box, so it never describes the page before', async () => {
  open('#/lessons');
  fireEvent.click(button());
  expect(screen.getByRole('dialog')).toBeTruthy();
  location.hash = '#/settings';
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy());
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(button());
  expect(mail()).toContain('Page: Settings (#/settings)');
});
