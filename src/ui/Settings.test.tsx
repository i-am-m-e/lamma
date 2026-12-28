import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { expect, test, vi } from 'vitest';
import { defaultProgress, exportProgress, type Progress } from '../domain/progress';
import type { Sync, SyncState, UseCodeResult } from '../sync/sync';
import { Settings } from './Settings';

function setup(progress: Progress = defaultProgress()) {
  let current = progress;
  const update = vi.fn((fn: (p: Progress) => Progress) => {
    current = fn(current);
  });
  render(<Settings progress={progress} update={update} today="2026-12-14" />);
  return { update, now: () => current };
}

function chooseFile(text: string) {
  const input = screen.getByLabelText(/Import a backup/) as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File([text], 'backup.json', { type: 'application/json' })] } });
}

test('changing a setting saves it', () => {
  const { update, now } = setup();
  fireEvent.input(screen.getByLabelText('Your name'), { target: { value: 'Sam' } });
  fireEvent.click(screen.getByLabelText('Off'));
  expect(update).toHaveBeenCalled();
  expect(now().settings.name).toBe('Sam');
  expect(now().settings.helper).toBe('off');
});

test('a bad backup file shows an error and keeps her progress', async () => {
  const { update } = setup();
  chooseFile('not json at all');
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.getByRole('alert').textContent).toMatch(/isn't a Lamma backup/);
  expect(update).not.toHaveBeenCalled();
});

test('a good backup file replaces progress', async () => {
  const saved = { ...defaultProgress(), lessonsDone: { u1l1: '2026-12-01' } };
  const { now } = setup();
  chooseFile(exportProgress(saved));
  await waitFor(() => expect(now().lessonsDone).toEqual({ u1l1: '2026-12-01' }));
  expect(screen.getByText(/Progress restored/)).toBeTruthy();
});

test('reset asks first, then erases progress but keeps settings', () => {
  const start = {
    ...defaultProgress(),
    lessonsDone: { u1l1: '2026-12-01' },
    settings: { ...defaultProgress().settings, name: 'Sam' },
  };
  const { update, now } = setup(start);
  fireEvent.click(screen.getByRole('button', { name: /Reset progress/ }));
  expect(update).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(update).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: /Reset progress/ }));
  localStorage.setItem('lamma.lessonPlaces', JSON.stringify({ u1l1: { v: 1, steps: [], questions: [], at: 0 } }));
  fireEvent.click(screen.getByRole('button', { name: /Erase/ }));
  expect(localStorage.getItem('lamma.lessonPlaces')).toBeNull(); // no half-done lesson carries on after a reset
  expect(now().lessonsDone).toEqual({});
  expect(now().settings.name).toBe('Sam');
});

test('the content check link shows only in checking mode', () => {
  setup();
  expect(screen.queryByRole('link', { name: /Content check/ })).toBeNull();
  const checking = defaultProgress();
  checking.settings.checking = true;
  setup(checking);
  expect(screen.getByRole('link', { name: /Content check/ }).getAttribute('href')).toBe('#/check');
});

test('speed offers Slow first, as the recommended choice, then Natural', () => {
  setup();
  const radios = screen.getAllByRole('radio', { name: /Slow|Natural/ });
  expect(radios.map((r) => r.closest('label')!.textContent)).toEqual(['Slow (recommended)', 'Natural']);
  expect((radios[0] as HTMLInputElement).checked).toBe(true);
});

test('there is no speaking practice setting yet', () => {
  setup();
  expect(screen.queryByText(/Speaking/)).toBeNull();
});

test('typing questions can be turned on and off, and choosing here answers the offer on Home', () => {
  const { now } = setup();
  const box = screen.getByRole('checkbox', { name: /Typing questions/ }) as HTMLInputElement;
  expect(box.checked).toBe(false);
  fireEvent.click(box);
  expect(now().settings).toMatchObject({ typing: true, typingAsked: true });
  cleanup();
  const later = setup(now());
  fireEvent.click(screen.getByRole('checkbox', { name: /Typing questions/ }));
  expect(later.now().settings).toMatchObject({ typing: false, typingAsked: true });
});

test('reduce motion can be turned on, to keep the glass, dishes and cards still', () => {
  const { now } = setup();
  const box = screen.getByLabelText(/Reduce motion/) as HTMLInputElement;
  expect(box.checked).toBe(false);
  fireEvent.click(box);
  expect(now().settings.calm).toBe(true);
});

// ---------------------------------------------------------------- progress code

function fakeSync(over: Partial<SyncState> = {}, result: UseCodeResult = 'loaded') {
  const state: SyncState = { code: 'olive-tram-lantern-4821', savedAt: '2026-12-15T21:00:00.000Z', status: 'saved', username: null, ...over };
  return {
    start: vi.fn(async () => {}),
    schedule: vi.fn(),
    useCode: vi.fn(async () => result),
    signUp: vi.fn(async () => ({ ok: false as const, error: 'offline' as const })),
    signIn: vi.fn(async () => ({ ok: false as const, error: 'offline' as const })),
    signOut: vi.fn(async () => null),
    deleteAccount: vi.fn(async () => ({ ok: true }) as const),
    state: () => state,
    subscribe: () => () => {},
  } satisfies Sync;
}

function withSync(sync: Sync, signOut = vi.fn(async () => {})) {
  render(<Settings progress={defaultProgress()} update={vi.fn()} today="2026-12-15" sync={sync} signOut={signOut} />);
  return signOut;
}

test('the progress code is shown with a Copy button and when it was saved', async () => {
  const writeText = vi.fn(async () => {});
  Object.assign(navigator, { clipboard: { writeText } });
  withSync(fakeSync());
  expect(screen.getByText('olive-tram-lantern-4821')).toBeTruthy();
  expect(screen.getByText(/pick up where you left off/)).toBeTruthy();
  expect(screen.getByText(/Saved online/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
  expect(writeText).toHaveBeenCalledWith('olive-tram-lantern-4821');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Copied' })).toBeTruthy());
});

test('offline, it says the progress will be saved online later', () => {
  withSync(fakeSync({ status: 'offline', savedAt: null }));
  expect(screen.getByText(/Not saved online yet/)).toBeTruthy();
});

test('with saving online off, there is no progress code', () => {
  withSync(fakeSync({ status: 'off', code: '' }));
  expect(screen.queryByText(/pick up where you left off/)).toBeNull();
});

test('loading a code from another phone asks first, then loads it', async () => {
  const sync = fakeSync();
  withSync(sync);
  fireEvent.click(screen.getByRole('button', { name: /Use a code from another phone/ }));
  fireEvent.input(screen.getByLabelText('Progress code'), { target: { value: 'Apple bear cloud 0042' } });
  fireEvent.click(screen.getByRole('button', { name: 'Load' }));
  expect(sync.useCode).not.toHaveBeenCalled();
  const ask = screen.getByRole('group', { name: 'Confirm loading a code' });
  expect(ask.textContent).toContain('apple-bear-cloud-0042');
  expect(ask.textContent).toContain('olive-tram-lantern-4821');
  fireEvent.click(screen.getByRole('button', { name: 'Load it' }));
  await waitFor(() => expect(screen.getByText(/Welcome back/)).toBeTruthy());
  expect(sync.useCode).toHaveBeenCalledWith('apple-bear-cloud-0042');
});

test('a code with nothing saved says so', async () => {
  withSync(fakeSync({}, 'not-found'));
  fireEvent.click(screen.getByRole('button', { name: /Use a code from another phone/ }));
  fireEvent.input(screen.getByLabelText('Progress code'), { target: { value: 'apple-bear-cloud-0042' } });
  fireEvent.click(screen.getByRole('button', { name: 'Load' }));
  fireEvent.click(screen.getByRole('button', { name: 'Load it' }));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/No progress found/));
});

test('a mistyped code is caught before anything is loaded', () => {
  const sync = fakeSync();
  withSync(sync);
  fireEvent.click(screen.getByRole('button', { name: /Use a code from another phone/ }));
  fireEvent.input(screen.getByLabelText('Progress code'), { target: { value: 'apple bear' } });
  fireEvent.click(screen.getByRole('button', { name: 'Load' }));
  expect(screen.getByRole('alert').textContent).toMatch(/three words and four numbers/);
  expect(screen.queryByRole('group', { name: 'Confirm loading a code' })).toBeNull();
  expect(sync.useCode).not.toHaveBeenCalled();
});

test('a code that arrives while Settings is opening still shows', () => {
  const sync = fakeSync();
  const saved = sync.state();
  const starting: SyncState = { code: '', savedAt: null, status: 'starting', username: null };
  // The first read happens while the page draws; the code lands before it starts listening.
  const reads = [starting];
  render(<Settings progress={defaultProgress()} update={vi.fn()} today="2026-12-15" sync={{ ...sync, state: () => reads.shift() ?? saved }} />);
  expect(screen.getByText('olive-tram-lantern-4821')).toBeTruthy();
});

// ---------------------------------------------------------------- accounts

test('not signed in, it offers to make an account or sign in', () => {
  withSync(fakeSync());
  expect(screen.getByRole('link', { name: 'Make an account' }).getAttribute('href')).toBe('#/account/new');
  expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe('#/account/signin');
});

test('signed in, it shows the account and Sign out in place of the code', async () => {
  const signOut = withSync(fakeSync({ username: 'dina_k', code: '' }));
  expect(screen.getByText('Signed in as dina_k')).toBeTruthy();
  expect(screen.getByText(/Saved online/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Use a code/ })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Make an account' })).toBeNull();
  expect(screen.getByRole('link', { name: 'Delete account' }).getAttribute('href')).toBe('#/account/delete');
  fireEvent.click(screen.getByRole('button', { name: 'Sign out…' }));
  const ask = screen.getByRole('group', { name: 'Confirm signing out' });
  expect(ask.textContent).toMatch(/progress stays/);
  expect(ask.classList.contains('calm')).toBe(true); // not the red warning box: nothing is lost
  expect(signOut).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
  await waitFor(() => expect(signOut).toHaveBeenCalled());
});

test('a sign-in the store no longer takes asks to sign in again', () => {
  withSync(fakeSync({ username: 'dina_k', code: '', status: 'signed-out' }));
  expect(screen.getByRole('alert').textContent).toMatch(/Please sign in again/);
  expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe('#/account/signin');
});

test('a retired code says its progress now belongs to an account', () => {
  withSync(fakeSync({ status: 'retired' }));
  expect(screen.getByRole('alert').textContent).toBe('This progress now belongs to an account. Sign in to keep going.');
  expect(screen.getByRole('link', { name: 'Sign in' })).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Make an account' })).toBeNull();
});
