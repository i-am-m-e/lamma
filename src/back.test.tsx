import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { App } from './app';
import { up } from './back';
import { content } from './content';
import { defaultProgress, STORAGE_KEY } from './domain/progress';
import { resetProgressCache } from './state';

vi.mock('./audio/player', async (real) => ({ ...(await real<typeof import('./audio/player')>()), play: vi.fn(async () => {}) }));

const dish = 'ful';
const chat = content.groupChats.chats[0].id;
const scrolled = vi.fn();

beforeEach(() => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...defaultProgress(), settings: { ...defaultProgress().settings, welcomed: true } }));
  resetProgressCache();
  scrolled.mockClear();
  window.scrollTo = scrolled as unknown as typeof window.scrollTo;
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

const back = () => screen.getByRole('link', { name: 'Back' });
const at = (hash: string) => waitFor(() => expect(location.hash).toBe(hash));

/** Opens Lamma at the first page, then follows links to the rest. */
async function visit(first: string, ...rest: string[]) {
  location.hash = first;
  await new Promise((r) => setTimeout(r, 5));
  history.replaceState(null, ''); // as a browser opens it: the test before may still be listening
  render(<App />);
  for (const hash of rest) await follow(hash);
}
async function follow(hash: string) {
  location.hash = hash;
  await waitFor(() => expect(history.state?.from).toBeDefined());
  await new Promise((r) => setTimeout(r, 5));
}

test('every page belongs under another', () => {
  expect(up('#/grammar/el')).toBe('#/grammar');
  expect(up('#/grammar')).toBe('#/lessons');
  expect(up('#/chats/diet')).toBe('#/chats');
  expect(up('#/chats')).toBe('#/spelling');
  expect(up('#/spelling')).toBe('#/lessons');
  expect(up('#/fazzoura/today')).toBe('#/fazzoura');
  expect(up('#/cookbook/ful')).toBe('#/cookbook');
  expect(up('#/cookbook')).toBe('#/sufra');
  expect(up('#/said/u1-ezzayek')).toBe('#/said');
  expect(up('#/said')).toBe('#/sufra');
  expect(up('#/kitchen/tea')).toBe('#/kitchen');
  expect(up('#/kitchen')).toBe('#/lessons');
  expect(up('#/start/check')).toBe('#/start');
  expect(up('#/account/forgot')).toBe('#/settings');
  expect(up('#/privacy')).toBe('#/settings');
  expect(up('#/check')).toBe('#/settings');
  for (const h of ['#/phrases/3', '#/start', '#/review', '#/nope']) expect(up(h)).toBe('#/');
});

test.each(['#/spelling', '#/grammar', '#/grammar/el', '#/chats', `#/chats/${chat}`, '#/fazzoura', '#/fazzoura/today', '#/cookbook', `#/cookbook/${dish}`, '#/said', '#/said/u1-ezzayek', '#/said/nope', '#/phrases/1', '#/phrases/99', '#/start', '#/start/check', '#/privacy', '#/check', '#/review', '#/account/new', '#/account/signin', '#/account/forgot', '#/account/delete', '#/lesson/nope', '#/dialogue/99'])(
  '%s has one Back button, which goes up when Lamma was opened there',
  async (hash) => {
    await visit(hash);
    expect(back().getAttribute('href')).toBe(up(hash));
    fireEvent.click(back());
    await at(up(hash));
  },
);

test.each(['#/', '#/lessons', '#/sufra', '#/settings'])('%s is a main page, so it has none', async (hash) => {
  await visit(hash);
  expect(screen.queryByRole('link', { name: 'Back' })).toBeNull();
});

test('Back goes to the page you came from, not a fixed one', async () => {
  await visit('#/lessons', '#/fazzoura', `#/cookbook/${dish}`);
  fireEvent.click(back());
  await at('#/fazzoura');
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Fazzoura of the day' })).toBeTruthy());
  fireEvent.click(back());
  await at('#/lessons');
});

test('Back never reopens a lesson or chat you have left', async () => {
  await visit('#/', '#/lesson/u1l1', '#/fazzoura/today');
  fireEvent.click(back());
  await at('#/fazzoura');
});

test('going up and then Back keeps going up, not down again', async () => {
  await visit('#/spelling', '#/chats', '#/grammar', '#/grammar/el', '#/grammar');
  fireEvent.click(back());
  await at('#/lessons');
});

test('Back returns to the same place on a long page; a new page starts at the top', async () => {
  await visit('#/cookbook');
  Object.defineProperty(window, 'scrollY', { value: 640, configurable: true });
  const link = document.querySelector<HTMLAnchorElement>(`a[href="#/cookbook/${dish}"]`)!;
  fireEvent.click(link);
  if (location.hash !== `#/cookbook/${dish}`) await follow(`#/cookbook/${dish}`);
  await waitFor(() => expect(scrolled).toHaveBeenLastCalledWith(0, 0));
  fireEvent.click(back());
  await at('#/cookbook');
  await waitFor(() => expect(scrolled).toHaveBeenLastCalledWith(0, 640));
});
