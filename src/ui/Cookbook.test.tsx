import { fireEvent, screen, within } from '@testing-library/preact';
import { beforeAll, expect, test, vi } from 'vitest';
import { parseRoute } from '../app';
import { content } from '../content';
import { COOKBOOK } from '../domain/cookbook';
import { defaultProgress, type Progress } from '../domain/progress';
import { CookbookScreen } from './Cookbook';
import { SufraScreen } from './Sufra';
import { renderWithApp } from './testing';

beforeAll(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});

const TODAY = '2026-12-28';
const show = (ui: preact.ComponentChildren, change: Partial<Progress> = {}) =>
  renderWithApp(ui, { content, today: TODAY, progress: { ...defaultProgress(), ...change } });
const koshari = COOKBOOK.find((d) => d.id === 'koshari')!;

test('the addresses', () => {
  expect(parseRoute('#/cookbook')).toEqual({ name: 'cookbook' });
  expect(parseRoute('#/cookbook/koshari')).toEqual({ name: 'cookbook', dish: 'koshari' });
});

test('the page lists every dish, the ones cooked, and the achievements', () => {
  show(<CookbookScreen />, { cooked: { koshari: '2026-12-20' } });
  expect(screen.getByRole('heading', { level: 1, name: `1 of ${COOKBOOK.length} cooked` })).toBeTruthy();
  const dishes = within(screen.getByRole('list', { name: 'Dishes' })).getAllByRole('link');
  expect(dishes).toHaveLength(COOKBOOK.length);
  expect(dishes[0].getAttribute('href')).toBe('#/cookbook/koshari');
  expect(dishes[0].textContent).toContain('Cooked 20 December');
  expect(dishes[1].textContent).not.toContain('Cooked');
  const steps = within(screen.getByRole('list', { name: 'Achievements' })).getAllByRole('listitem');
  expect(steps[0].textContent).toContain('Earned');
  expect(steps[1].textContent).toContain('Cook 5 dishes');
});

test('a dish links to its recipe, and is collected only after she says yes', () => {
  const app = show(<CookbookScreen dish="koshari" />);
  expect(screen.getByRole('heading', { level: 1, name: /Koshari/ })).toBeTruthy();
  const link = screen.getByRole('link', { name: /recipe/i });
  expect(link.getAttribute('href')).toBe(koshari.recipe.url);
  expect(link.getAttribute('target')).toBe('_blank');
  expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  fireEvent.click(screen.getByRole('button', { name: 'I cooked it!' }));
  expect(app.progress().cooked).toEqual({});
  fireEvent.click(screen.getByRole('button', { name: 'Not yet' }));
  fireEvent.click(screen.getByRole('button', { name: 'I cooked it!' }));
  fireEvent.click(screen.getByRole('button', { name: 'Yes, add it' }));
  expect(app.progress().cooked).toEqual({ koshari: TODAY });
  expect(app.progress().xpByDay).toEqual({});
  const done = screen.getByRole('status');
  expect(done.textContent).toContain('teslam edek!');
  expect(done.textContent).toContain('First dish');
  expect(screen.queryByRole('button', { name: 'I cooked it!' })).toBeNull();
});

test('a dish cooked before shows its day', () => {
  show(<CookbookScreen dish="koshari" />, { cooked: { koshari: '2026-12-20' } });
  expect(screen.getByText('Cooked 20 December')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'I cooked it!' })).toBeNull();
});

test('an unknown dish goes to the list', () => {
  show(<CookbookScreen dish="pizza" />);
  expect(screen.getByRole('list', { name: 'Dishes' })).toBeTruthy();
});

test('the sufra leads to the cookbook', () => {
  show(<SufraScreen />, { cooked: { ful: '2026-12-20' } });
  const link = screen.getByRole('link', { name: /Cookbook/ });
  expect(link.getAttribute('href')).toBe('#/cookbook');
  expect(link.textContent).toContain(`1 of ${COOKBOOK.length}`);
});
