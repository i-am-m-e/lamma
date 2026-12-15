import { fireEvent, screen } from '@testing-library/preact';
import { expect, test } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { PhraseCard } from './PhraseCard';
import { renderWithApp } from './testing';

const c = buildContent(castYaml, [miniYaml]);

test('shows the whole forms group with who each is for, this one marked', () => {
  renderWithApp(<PhraseCard phrase={c.phrases['u1-ezzayek']} />, { content: c });
  expect(screen.getByText('How are you? (to a woman)')).toBeTruthy();
  const forms = screen.getByRole('list', { name: 'Forms' });
  expect(forms.textContent).toMatch(/to a woman/);
  expect(forms.textContent).toMatch(/ezzayak\?.*to a man/);
  expect(forms.textContent).toMatch(/ezzayoko\?.*to a group/);
  expect(forms.querySelector('[aria-current="true"]')?.textContent).toMatch(/ezzayek/);
});

test('a phrase with no forms shows who it is for as a badge', () => {
  renderWithApp(<PhraseCard phrase={c.phrases['u1-hamdulillah']} />, { content: c });
  expect(screen.getByText('to anyone')).toBeTruthy();
  expect(screen.queryByRole('list', { name: 'Forms' })).toBeNull();
});

test('"Sounds off" flags the clip, and a second tap clears it', () => {
  const app = renderWithApp(<PhraseCard phrase={c.phrases['u1-hamdulillah']} />, { content: c });
  fireEvent.click(screen.getByRole('button', { name: /Sounds off/ }));
  expect(app.progress().flags['p/u1-hamdulillah']).toEqual({ soundsOff: true });
  fireEvent.click(screen.getByRole('button', { name: /Sounds off/ }));
  expect(app.progress().flags['p/u1-hamdulillah']).toEqual({ soundsOff: false });
});

test('has play and slow buttons', () => {
  renderWithApp(<PhraseCard phrase={c.phrases['u1-hamdulillah']} />, { content: c });
  expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Play slowly' })).toBeTruthy();
});
