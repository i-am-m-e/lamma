import { fireEvent, render, screen, waitFor } from '@testing-library/preact';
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
  fireEvent.click(screen.getByRole('button', { name: /Erase/ }));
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

test('typing questions can be turned off and on', () => {
  const { now } = setup();
  const box = screen.getByLabelText(/Typing questions/) as HTMLInputElement;
  expect(box.checked).toBe(true);
  fireEvent.click(box);
  expect(now().settings.typing).toBe(false);
});

// ---------------------------------------------------------------- progress code

function fakeSync(over: Partial<SyncState> = {}, result: UseCodeResult = 'loaded') {
  const state: SyncState = { code: 'olive-tram-lantern-4821', savedAt: '2026-12-15T21:00:00.000Z', status: 'saved', ...over };
  return {
    start: vi.fn(async () => {}),
    schedule: vi.fn(),
    useCode: vi.fn(async () => result),
    state: () => state,
    subscribe: () => () => {},
  } satisfies Sync;
}

function withSync(sync: Sync) {
  render(<Settings progress={defaultProgress()} update={vi.fn()} today="2026-12-15" sync={sync} />);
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
  const starting: SyncState = { code: '', savedAt: null, status: 'starting' };
  // The first read happens while the page draws; the code lands before it starts listening.
  const reads = [starting];
  render(<Settings progress={defaultProgress()} update={vi.fn()} today="2026-12-15" sync={{ ...sync, state: () => reads.shift() ?? saved }} />);
  expect(screen.getByText('olive-tram-lantern-4821')).toBeTruthy();
});
