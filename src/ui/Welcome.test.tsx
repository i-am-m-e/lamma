import { cleanup, fireEvent, screen } from '@testing-library/preact';
import { afterEach, expect, test, vi } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { defaultProgress } from '../domain/progress';
import { needsWelcome } from '../app';
import { foldSettings, Settings } from './Settings';
import { renderWithApp } from './testing';
import { Welcome } from './Welcome';

const c = buildContent(castYaml, [miniYaml]);

afterEach(() => {
  location.hash = '';
});

test('first open: the welcome says what Lamma is for, and Ready goes to the starting choices', () => {
  const app = renderWithApp(<Welcome />, { content: c });
  expect(screen.getByText(/so you can join in at the table/)).toBeTruthy();
  fireEvent.input(screen.getByLabelText(/What should we call you/), { target: { value: ' Sam ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Ready to start? Yalla!' }));
  expect(app.progress().settings.welcomed).toBe(true);
  expect(app.progress().settings.name).toBe('Sam');
  expect(location.hash).toBe('#/start');
});

test('it says the voices are computer-made, and links to the privacy note', () => {
  renderWithApp(<Welcome />, { content: c });
  expect(screen.getByText(/voices are computer-made/)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Privacy' }).getAttribute('href')).toBe('#/privacy');
});

test('the name is optional', () => {
  const app = renderWithApp(<Welcome />, { content: c });
  fireEvent.click(screen.getByRole('button', { name: 'Ready to start? Yalla!' }));
  expect(app.progress().settings.welcomed).toBe(true);
  expect(app.progress().settings.name).toBe('');
});

test('the welcome shows once, and only in place of Home', () => {
  const fresh = defaultProgress();
  const welcomed = { ...fresh, settings: { ...fresh.settings, welcomed: true } };
  expect(needsWelcome({ name: 'home' }, fresh)).toBe(true);
  expect(needsWelcome({ name: 'home' }, welcomed)).toBe(false);
  expect(needsWelcome({ name: 'lesson', id: 'u1l1' }, fresh)).toBe(false);
  expect(needsWelcome({ name: 'settings' }, fresh)).toBe(false);
});

test('someone already learning on another phone is pointed to signing in or their progress code', () => {
  renderWithApp(<Welcome codes />, { content: c });
  const link = screen.getByRole('link', { name: /Already learning/ });
  expect(link.getAttribute('href')).toBe('#/settings');
  expect(link.textContent).toBe('Already learning on another phone? Sign in or use a code');
  link.addEventListener('click', (e) => e.preventDefault());
  fireEvent.click(link);
  cleanup();
  renderWithApp(<Settings progress={defaultProgress()} update={vi.fn()} today="2026-12-15" />, { content: c });
  expect([...document.querySelectorAll('details[open] h2')].map((h) => h.textContent)).toEqual(['Name and account']);
  foldSettings();
});

test('with saving online off, there is no progress-code link', () => {
  renderWithApp(<Welcome codes={false} />, { content: c });
  expect(screen.queryByRole('link', { name: /Already learning/ })).toBeNull();
});
