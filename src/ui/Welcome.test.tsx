import { fireEvent, screen } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { defaultProgress } from '../domain/progress';
import { needsWelcome } from '../app';
import { renderWithApp } from './testing';
import { Welcome } from './Welcome';

const c = buildContent(castYaml, [miniYaml]);

afterEach(() => {
  location.hash = '';
});

test('first open: the welcome explains the three steps and Start opens lesson 1', () => {
  const app = renderWithApp(<Welcome />, { content: c });
  for (const step of ['Hear it', 'Practise it', 'Review it']) expect(screen.getByText(step)).toBeTruthy();
  fireEvent.input(screen.getByLabelText(/What should we call you/), { target: { value: ' Sam ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Start the first lesson' }));
  expect(app.progress().settings.welcomed).toBe(true);
  expect(app.progress().settings.name).toBe('Sam');
  expect(location.hash).toBe('#/lesson/u1l1');
});

test('the name is optional', () => {
  const app = renderWithApp(<Welcome />, { content: c });
  fireEvent.click(screen.getByRole('button', { name: 'Start the first lesson' }));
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
});

test('with saving online off, there is no progress-code link', () => {
  renderWithApp(<Welcome codes={false} />, { content: c });
  expect(screen.queryByRole('link', { name: /Already learning/ })).toBeNull();
});
