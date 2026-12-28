import { fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, expect, test, vi } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { ContentCheck } from './ContentCheck';
import { notesText } from './notes';
import { renderWithApp } from './testing';

const c = buildContent(castYaml, [miniYaml]);

afterEach(() => vi.unstubAllGlobals());

const row = (id: string) => screen.getByRole('group', { name: id });

test('toggling "sounds off" writes flags["p/<id>"].soundsOff', () => {
  const app = renderWithApp(<ContentCheck />, { content: c });
  const sounds = within(row('u1-ezzayek')).getByRole('checkbox', { name: 'Sounds off' });
  fireEvent.click(sounds);
  expect(app.progress().flags['p/u1-ezzayek']).toEqual({ soundsOff: true });
  fireEvent.click(sounds);
  expect(app.progress().flags['p/u1-ezzayek'].soundsOff).toBe(false);
});

test('"Arabic is wrong" and the note are saved per item, dialogue lines included', () => {
  const app = renderWithApp(<ContentCheck />, { content: c });
  fireEvent.click(within(row('u1-dlg/l02')).getByRole('checkbox', { name: 'Arabic is wrong' }));
  fireEvent.input(within(row('u1-hamdulillah')).getByRole('textbox', { name: 'Note' }), { target: { value: 'too fast' } });
  expect(app.progress().flags['d/u1-dlg/l02']).toEqual({ wrong: true });
  expect(app.progress().flags['p/u1-hamdulillah']).toEqual({ note: 'too fast' });
});

test('every phrase and dialogue line is listed with play and slow buttons', () => {
  renderWithApp(<ContentCheck />, { content: c });
  for (const id of ['u1-ezzayek', 'u1-ezzayak', 'u1-ezzayoko', 'u1-hamdulillah', 'u1-nawwarti', 'u1-da-nourek', 'u1-dlg/l01', 'u1-dlg/l02']) {
    expect(within(row(id)).getByRole('button', { name: 'Play' })).toBeTruthy();
    expect(within(row(id)).getByRole('button', { name: 'Play slowly' })).toBeTruthy();
  }
});

test('"Copy my notes" copies the notes text', async () => {
  const writeText = vi.fn(() => Promise.resolve());
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
  const app = renderWithApp(<ContentCheck />, { content: c });
  fireEvent.click(within(row('u1-ezzayek')).getByRole('checkbox', { name: 'Sounds off' }));
  fireEvent.click(screen.getByRole('button', { name: 'Copy my notes' }));
  expect(writeText).toHaveBeenCalledWith(notesText(c, app.progress().flags));
  await waitFor(() => expect(screen.getByText('Copied.')).toBeTruthy());
});

test('when the clipboard refuses, the notes appear in a box to copy by hand', async () => {
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: () => Promise.reject(new Error('denied')) } });
  renderWithApp(<ContentCheck />, { content: c });
  fireEvent.click(screen.getByRole('button', { name: 'Copy my notes' }));
  const box = (await screen.findByRole('textbox', { name: 'Your notes' })) as HTMLTextAreaElement;
  expect(box.value).toBe('No flags.');
});

const withSpelling = buildContent(castYaml, [miniYaml], undefined, 'long:\n  مبروك: مبرك\nshort:\n  كله: كوله\n');

test('the spelling words are listed too, and a flagged one is in the notes', () => {
  const app = renderWithApp(<ContentCheck />, { content: withSpelling });
  const word = row('Spelling: مبروك');
  expect(word.textContent).toContain('مبرك');
  expect(within(word).queryByRole('button', { name: 'Play' })).toBeNull();
  fireEvent.click(within(word).getByRole('checkbox', { name: 'Spelling is wrong' }));
  fireEvent.input(within(row('Spelling: كله')).getByRole('textbox', { name: 'Note' }), { target: { value: 'both fine' } });
  expect(app.progress().flags['s/مبروك']).toEqual({ wrong: true });
  const notes = notesText(withSpelling, app.progress().flags);
  expect(notes).toBe('Spelling words\nمبروك | not مبرك | SPELLING WRONG\nكله | not كوله | note: both fine');
  expect(screen.getByText('2 flagged')).toBeTruthy();
});

test('buttons jump to each unit and to the spelling words', () => {
  const seen: string[] = [];
  Element.prototype.scrollIntoView = function () {
    seen.push(this.textContent ?? '');
  };
  renderWithApp(<ContentCheck />, { content: withSpelling });
  const jump = within(screen.getByRole('navigation', { name: 'Jump to' }));
  fireEvent.click(jump.getByRole('button', { name: 'Unit 1' }));
  fireEvent.click(jump.getByRole('button', { name: 'Spelling words' }));
  expect(seen).toEqual([expect.stringMatching(/^Unit 1: /), 'Spelling words']);
});
