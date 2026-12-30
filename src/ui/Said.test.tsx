import { fireEvent, screen, within } from '@testing-library/preact';
import { existsSync } from 'node:fs';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { defaultProgress, type Progress } from '../domain/progress';
import { SaidScreen } from './Said';
import { renderWithApp } from './testing';

beforeAll(() => vi.stubGlobal('Audio', class extends EventTarget {}));
afterAll(() => vi.unstubAllGlobals());

const c = buildContent(castYaml, [miniYaml]);
const TODAY = '2026-12-30';
const met = { box: 1, due: '2026-12-31', seen: 1, wrong: 0 };
const make = (over: Partial<Progress> = {}): Progress => ({ ...defaultProgress(), cards: { 'u1-ezzayek': met, 'u1-hamdulillah': met }, ...over });
const open = (id?: string, progress = make()) => renderWithApp(<SaidScreen id={id} />, { content: c, progress, today: TODAY });
const phrase = c.phrases['u1-ezzayek'];

test('she picks from the phrases she has learned, and only those', () => {
  open();
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Which one did you say?');
  const links = within(screen.getByRole('main')).getAllByRole('link').filter((a) => a.getAttribute('href')!.startsWith('#/said/'));
  expect(links.map((a) => a.getAttribute('href')).sort()).toEqual(['#/said/u1-ezzayek', '#/said/u1-hamdulillah']);
});

test('a search finds a phrase by its meaning, its helper letters or its Arabic', () => {
  open();
  const box = screen.getByRole('searchbox', { name: 'Find a phrase' });
  const found = () => [...document.querySelectorAll('a[href^="#/said/"]')].map((a) => a.getAttribute('href'));
  for (const words of [phrase.en.slice(0, 6).toUpperCase(), phrase.tr, phrase.ar]) {
    fireEvent.input(box, { target: { value: words } });
    expect(found()).toContain('#/said/u1-ezzayek');
  }
  fireEvent.input(box, { target: { value: 'zzzz' } });
  expect(found()).toEqual([]);
  expect(screen.getByText('No phrase like that yet.')).toBeTruthy();
});

test('with nothing learned yet it says what to do, kindly', () => {
  open(undefined, make({ cards: {} }));
  expect(screen.getByText('Your first lesson will put phrases here.')).toBeTruthy();
  expect(screen.queryByRole('searchbox')).toBeNull();
});

test('opening a phrase saves nothing until she says yes; then a gold-rimmed glass is hers, with no points', () => {
  const app = open('u1-ezzayek');
  expect(app.progress().said).toEqual({});
  expect(document.querySelector('img[src*="keepsake-glass"]')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Yes, I said it' }));
  expect(app.progress().said).toEqual({ 'u1-ezzayek': TODAY });
  expect(app.progress().xpByDay).toEqual({});
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('You said it for real');
  expect(document.querySelector('img[src*="keepsake-glass"]')).toBeTruthy();
  expect(screen.getByText('A gold-rimmed glass for your tray.')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Put it on your tray' }).getAttribute('href')).toBe('#/sufra');
  expect(document.body.textContent).not.toMatch(/XP|prove|sure/i);
});

test('one already on the tray keeps its first day', () => {
  const app = open('u1-ezzayek', make({ said: { 'u1-ezzayek': '2026-12-20' } }));
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('You said it for real');
  expect(screen.getByText(/On your tray since/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Yes, I said it' })).toBeNull();
  expect(app.progress().said).toEqual({ 'u1-ezzayek': '2026-12-20' });
});

test("a phrase that isn't there, or that she hasn't learned, goes back to the list", () => {
  open('nope');
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Which one did you say?');
});

test('the glass has its picture', () => {
  expect(existsSync('public/art/keepsake-glass.webp')).toBe(true);
});
