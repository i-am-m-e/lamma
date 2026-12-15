import { fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { expect, test, vi } from 'vitest';
import { defaultProgress, exportProgress, type Progress } from '../domain/progress';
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
