import { screen, within } from '@testing-library/preact';
import { expect, test } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { dishFor } from '../domain/prizes';
import { NewBadges } from './Badges';
import { Summary } from './Summary';
import { renderWithApp } from './testing';

const content = buildContent(castYaml, [miniYaml]);
const none = { from: 10, to: 30, full: false, cubes: 0, postcards: [], drinks: [], plates: [] };
const chat = { unit: 1, lessons: 1, chat: true, title: 'The welcome', href: '#/lesson/u1l2' };
type Props = Parameters<typeof Summary>[0];
const summary = (over: Partial<Props> = {}) =>
  renderWithApp(<Summary title="Lesson complete" xp={20} accuracy={1} bestRun={4} xpToday={30} prizes={none} next={chat} {...over} />, { content });

test('a finish opens warmly: Mabrook, and Tata is proud', () => {
  const { container } = summary();
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Mabrook! مبروك!');
  expect(screen.getByText('Lesson complete')).toBeTruthy();
  const tata = screen.getByRole('group', { name: 'Tata says' });
  expect(within(tata).getByText('shatra!')).toBeTruthy();
  expect(tata.querySelector('img')!.getAttribute('src')).toMatch(/art\/face-tata\.webp$/);
  // The numbers come after the warm part, never before it.
  const order = [...container.querySelectorAll('.glass-stage, h1, .tata-says, .dish-near, .btn-pair, .stat-tiles')].map((e) => e.classList[0] ?? e.tagName);
  expect(order).toEqual(['glass-stage', 'H1', 'tata-says', 'dish-near', 'btn-pair', 'stat-tiles']);
});

test('one dish is nearly ready, with what it still needs and a hint of what comes next', () => {
  summary();
  const dish = screen.getByRole('region', { name: 'Koshari' });
  expect(within(dish).getByRole('heading').textContent).toBe('Koshari is nearly ready');
  expect(within(dish).getByText('One lesson and a chat to go.')).toBeTruthy();
  expect(within(dish).getByText('Next time: The welcome')).toBeTruthy();
});

test('a dish with more than two steps to go is cooking, not nearly ready', () => {
  summary({ next: { ...chat, lessons: 4 } });
  expect(screen.getByRole('heading', { name: 'Koshari is cooking' })).toBeTruthy();
  expect(screen.getByText('Four lessons and a chat to go.')).toBeTruthy();
});

test('when the finish itself wins a dish, no other dish crowds it', () => {
  summary({ prizes: { ...none, unit: 1, dish: dishFor(1) } });
  expect(screen.queryByRole('region', { name: 'Koshari' })).toBeNull();
});

test('stopping is as easy as carrying on: the two buttons are a pair', () => {
  summary();
  const stop = screen.getByRole('link', { name: 'Done for now' });
  const more = screen.getByRole('link', { name: 'One more' });
  expect(stop.getAttribute('href')).toBe('#/');
  expect(more.getAttribute('href')).toBe('#/lesson/u1l2');
  expect(stop.parentElement).toBe(more.parentElement);
});

test('with nothing left to do next, it simply ends', () => {
  summary({ next: undefined });
  expect(screen.queryByRole('link', { name: 'One more' })).toBeNull();
  expect(screen.getByRole('link', { name: 'Done for now' }).getAttribute('href')).toBe('#/');
});

test('a finish that won something offers See what you earned, and she can still stop', () => {
  summary({ prizes: { ...none, to: 40, full: true, cubes: 1, unit: 1, dish: dishFor(1) } });
  expect(screen.getByRole('button', { name: 'See what you earned' })).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'One more' })).toBeNull();
  expect(screen.getByRole('link', { name: 'Done for now' }).getAttribute('href')).toBe('#/');
});

test('the summary pours the glass from before to after, and says how full it is without any streak', () => {
  const { container } = summary({ glasses: 3 });
  expect(screen.getByRole('img', { name: "Today's glass: 30 of 40 XP. 3 glasses of tea so far" })).toBeTruthy();
  expect(screen.getByText("Today's glass: 30 of 40 XP")).toBeTruthy();
  expect(container.textContent).not.toMatch(/streak|in a row/i);
});

test('the numbers come as small tiles that say their values', () => {
  summary();
  expect(screen.getByLabelText('4 best run')).toBeTruthy();
  expect(screen.getByLabelText('100% correct')).toBeTruthy();
  expect(screen.getByLabelText('20 XP')).toBeTruthy();
});

test('a new achievement comes as its drink or postcard, with its Masri line', () => {
  renderWithApp(<NewBadges ids={['month', 'week']} />, { content });
  const fresh = screen.getByRole('region', { name: 'New achievements' });
  expect(within(fresh).getByText('A month of tea')).toBeTruthy();
  expect(within(fresh).getByRole('img', { name: 'Ahwa' }).getAttribute('src')).toMatch(/art\/drink-ahwa\.webp$/);
  expect(within(fresh).getByText('2ahwa mazboot?')).toBeTruthy();
  expect(within(fresh).getByRole('img', { name: 'Alexandria' })).toBeTruthy();
});
