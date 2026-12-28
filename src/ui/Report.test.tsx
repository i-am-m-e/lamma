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
const mail = () => decodeURIComponent(screen.getByRole('link', { name: 'Open my email' }).getAttribute('href')!);

beforeEach(() => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...defaultProgress(), settings: { ...defaultProgress().settings, welcomed: true, name: 'Zanzibar' } }));
  localStorage.setItem('lamma.account', JSON.stringify({ username: 'secretuser', token: 't' }));
  resetProgressCache();
});
afterEach(() => {
  cleanup();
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

test('it opens a box first, which says nothing is sent yet, and Cancel closes it', () => {
  open('#/lessons');
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(button());
  const box = screen.getByRole('dialog', { name: 'Report a problem' });
  expect(box.textContent).toMatch(/Nothing is sent until you press send/);
  expect(mail()).toContain(`mailto:${CONTACT}`);
  fireEvent.click(within(box).getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).toBeNull();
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

test('the name and the username are never in it', () => {
  open('#/');
  fireEvent.click(button());
  expect(mail()).not.toMatch(/Zanzibar|secretuser/i);
});

test('without an email app, the details can be copied', async () => {
  const writeText = vi.fn(async (_: string) => {});
  Object.assign(navigator, { clipboard: { writeText } });
  open('#/lessons');
  fireEvent.click(button());
  fireEvent.click(screen.getByRole('button', { name: 'Copy the details instead' }));
  await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/Copied/));
  expect(writeText.mock.calls[0][0]).toContain('Page: Lessons');
  expect(screen.getByRole('status').textContent).toContain(CONTACT);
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
