import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { beforeEach, expect, test, vi } from 'vitest';
import { defaultProgress, exportProgress, type Progress } from '../domain/progress';
import type { Sync, SyncState, UseCodeResult } from '../sync/sync';
import { recorded } from '../audio/recorded';
import { KITCHEN, kitchenClips } from '../practice/kitchen';
import { foldSettings, openSettings, Settings } from './Settings';

// Each test starts from a freshly opened Lamma: every section folded.
beforeEach(foldSettings);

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

test('a backup restored after a reset is kept by the next save online', async () => {
  const { now } = setup({ ...defaultProgress(), resetAt: '2026-12-15T21:00:00.000Z' });
  const backup = JSON.stringify({ ...defaultProgress(), lessonsDone: { u1l1: '2026-12-01' } });
  fireEvent.change(screen.getByLabelText('Import a backup'), { target: { files: [new File([backup], 'b.json')] } });
  await waitFor(() => expect(screen.getByText('Progress restored from the backup.')).toBeTruthy());
  expect(now().lessonsDone).toEqual({ u1l1: '2026-12-01' });
  expect(now().resetAt).toBe('2026-12-15T21:00:00.000Z');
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
  expect(now().resetAt).toMatch(/^\d{4}-\d\d-\d\dT/); // so the online copy doesn't bring it all back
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
    deleteCopy: vi.fn(async (): Promise<'deleted' | 'busy' | 'offline'> => 'deleted'),
    resume: vi.fn(async () => {}),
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

test('the online copy can be deleted, after a question that says what stays', async () => {
  const sync = fakeSync();
  withSync(sync);
  fireEvent.click(screen.getByRole('button', { name: 'Delete my online copy' }));
  const ask = screen.getByRole('group', { name: 'Confirm deleting the online copy' });
  expect(ask.textContent).toMatch(/stays on this phone/);
  expect(ask.textContent).toMatch(/can't be undone/);
  expect(sync.deleteCopy).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Keep it' }));
  expect(screen.queryByRole('group', { name: 'Confirm deleting the online copy' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Delete my online copy' }));
  fireEvent.click(screen.getByRole('button', { name: 'Delete it' }));
  await waitFor(() => expect(sync.deleteCopy).toHaveBeenCalledTimes(1));
});

test.each([
  ['busy', "It couldn't be deleted right now. Please try again later."],
  ['offline', "Couldn't reach the internet. Try again when you're connected."],
] as const)('a deletion that fails (%s) says so', async (why, text) => {
  withSync({ ...fakeSync(), deleteCopy: vi.fn(async () => why) });
  fireEvent.click(screen.getByRole('button', { name: 'Delete my online copy' }));
  fireEvent.click(screen.getByRole('button', { name: 'Delete it' }));
  expect((await screen.findByRole('alert')).textContent).toBe(text);
});

test('with the copy deleted, it says saving is off and offers to turn it on, make an account or sign in', async () => {
  const sync = fakeSync({ code: '', savedAt: null, status: 'stopped' });
  withSync(sync);
  expect(screen.getByText('Saving online is off. Your progress is only on this phone.')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Make an account' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Sign in' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Use a code|Delete my online copy|Copy/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Save online again' }));
  await waitFor(() => expect(sync.resume).toHaveBeenCalled());
});

test('Settings links to the privacy note and says the voices are computer-made', () => {
  withSync(fakeSync());
  expect(screen.getByRole('link', { name: 'Privacy' }).getAttribute('href')).toBe('#/privacy');
  expect(screen.getByText(/voices are computer-made/)).toBeTruthy();
});

// ---------------------------------------------------------------- accounts

test('not signed in, it offers to make an account or sign in', () => {
  withSync(fakeSync());
  expect(screen.getByRole('link', { name: 'Make an account' }).getAttribute('href')).toBe('#/account/new');
  expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe('#/account/signin');
});

test('signed in, it shows the account and Sign out in place of the code', async () => {
  const signOut = withSync(fakeSync({ username: 'dina_k', code: '' }));
  expect(document.querySelector('.signed-in')!.textContent).toBe('Signed in as dina_k');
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

// ---------------------------------------------------------------- sections

const SECTIONS = ['Name and account', 'Lessons', 'Sound and motion', 'Backup and reset', 'Help and about'];
const section = (title: string) =>
  screen.getByRole('heading', { name: title, hidden: true }).closest('details') as HTMLDetailsElement;
const line = (title: string) => section(title).querySelector('summary small')!.textContent;
function toggle(title: string, open = true) {
  const d = section(title);
  d.open = open;
  fireEvent(d, new Event('toggle'));
}

test('Settings is folded into sections, all closed at first', () => {
  withSync(fakeSync());
  expect([...document.querySelectorAll('details > summary h2')].map((h) => h.textContent)).toEqual(SECTIONS);
  expect(SECTIONS.map((t) => section(t).open)).toEqual(SECTIONS.map(() => false));
});

test('each setting is in the section its name promises', () => {
  withSync(fakeSync());
  const has = (title: string, ...texts: string[]) => texts.forEach((t) => expect(section(title).textContent).toContain(t));
  has('Name and account', 'Your name', 'olive-tram-lantern-4821', 'Make an account', 'Delete my online copy');
  has('Lessons', 'Latin-letter helper', 'Audio speed', 'Typing questions');
  has('Sound and motion', 'Sound effects', 'Reduce motion');
  has('Backup and reset', 'Export a backup', 'Import a backup', 'Reset progress');
  has('Help and about', 'computer-made', 'Share feedback', 'Privacy', 'Checking mode');
});

test('a folded section says how it is set, so there is no need to open it to check', () => {
  setup();
  expect(line('Lessons')).toBe('Latin letters always, slow audio');
  expect(line('Sound and motion')).toBe('Sound effects on, full motion');
  cleanup();
  const p = defaultProgress();
  p.settings = { ...p.settings, helper: 'tap', speed: 'n', typing: true, sfx: false, calm: true };
  setup(p);
  expect(line('Lessons')).toBe('Latin letters on tap, natural audio, typing');
  expect(line('Sound and motion')).toBe('Sound effects off, reduced motion');
});

test.each<[string, Partial<SyncState>]>([
  ['Sign in or use a progress code', {}],
  ['Signed in as dina_k', { username: 'dina_k', code: '' }],
  ['Please sign in again', { username: 'dina_k', code: '', status: 'signed-out' }],
  ['Sign in to keep going', { status: 'retired' }],
  ['Saving online is off', { status: 'stopped', code: '' }],
  ['Your name', { status: 'off', code: '' }],
])('the account section says "%s"', (text, state) => {
  withSync(fakeSync(state));
  expect(line('Name and account')).toBe(text);
});

test('the account section opens by itself when a sign-in is needed', () => {
  withSync(fakeSync({ username: 'dina_k', code: '', status: 'signed-out' }));
  expect(section('Name and account').open).toBe(true);
  cleanup();
  foldSettings();
  withSync(fakeSync({ status: 'retired' }));
  expect(section('Name and account').open).toBe(true);
});

test('an open section is still open on coming back to Settings, and a closed one stays closed', () => {
  withSync(fakeSync());
  toggle('Help and about');
  toggle('Lessons');
  toggle('Lessons', false);
  cleanup();
  withSync(fakeSync());
  expect(SECTIONS.filter((t) => section(t).open)).toEqual(['Help and about']);
});

test('a link elsewhere can open the section it is about', () => {
  openSettings('account');
  withSync(fakeSync());
  expect(SECTIONS.filter((t) => section(t).open)).toEqual(['Name and account']);
});

test("the kitchen's music can be turned down, up or off", () => {
  const before = new Set(recorded);
  for (const d of KITCHEN) kitchenClips(d.id).forEach((id) => recorded.add(id));
  try {
    const { now } = setup();
    const slider = screen.getByLabelText('Music volume') as HTMLInputElement;
    expect(slider.value).toBe('50');
    fireEvent.input(slider, { target: { value: '20' } });
    expect(now().settings.musicVolume).toBeCloseTo(0.2);
    fireEvent.click(screen.getByLabelText(/^Music in Tata's Kitchen/));
    expect(now().settings.music).toBe(false);
  } finally {
    recorded.clear();
    before.forEach((id) => recorded.add(id));
  }
});

test('with the music off there is no volume to set', () => {
  const before = new Set(recorded);
  for (const d of KITCHEN) kitchenClips(d.id).forEach((id) => recorded.add(id));
  try {
    const p = defaultProgress();
    p.settings = { ...p.settings, music: false };
    setup(p);
    expect(screen.queryByLabelText('Music volume')).toBeNull();
  } finally {
    recorded.clear();
    before.forEach((id) => recorded.add(id));
  }
});

test("until the kitchen opens, Settings doesn't mention its music", () => {
  const before = new Set(recorded);
  recorded.clear();
  try {
    setup();
    expect(screen.queryByLabelText(/^Music in Tata's Kitchen/)).toBeNull();
  } finally {
    before.forEach((id) => recorded.add(id));
  }
});
