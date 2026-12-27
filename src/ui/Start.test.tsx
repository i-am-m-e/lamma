import { act, fireEvent, screen } from '@testing-library/preact';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { defaultProgress } from '../domain/progress';
import { StartScreen } from './Start';
import { plainUnitYaml, renderWithApp } from './testing';

beforeAll(() => vi.stubGlobal('Audio', class extends EventTarget {}));
afterAll(() => vi.unstubAllGlobals());
afterEach(() => {
  location.hash = '';
});

const canDo = (yaml: string, text: string, phrase: string) => `${yaml}\ncanDo: { text: ${text}, phrase: ${phrase} }\n`;
const c = buildContent(castYaml, [
  canDo(miniYaml, 'Greet people', 'u1-ezzayek'),
  canDo(plainUnitYaml(2, 3), 'Use many words', 'w1'),
]);
const DAY = '2026-12-14';
const box = (name: RegExp) => screen.getByRole('checkbox', { name }) as HTMLInputElement;

test('three ways to start: from scratch, find a starting point, or see every lesson', () => {
  const app = renderWithApp(<StartScreen />, {
    content: c,
    progress: { ...defaultProgress(), settings: { ...defaultProgress().settings, startUnit: 2 } },
  });
  expect(screen.getByRole('heading', { name: 'Where would you like to start?' })).toBeTruthy();
  expect(screen.getByRole('link', { name: /Find my starting point/ }).getAttribute('href')).toBe('#/start/check');
  expect(screen.getByRole('link', { name: /See all the lessons/ }).getAttribute('href')).toBe('#/lessons');
  const scratch = screen.getByRole('link', { name: /Start from scratch/ });
  expect(scratch.getAttribute('href')).toBe('#/lesson/u1l1');
  fireEvent.click(scratch);
  expect(app.progress().settings.startUnit).toBe(1);
});

test('the checklist suggests the first unit she did not tick, and starting there is remembered', () => {
  const app = renderWithApp(<StartScreen check />, { content: c });
  expect(screen.getByRole('button', { name: 'Start with Unit 1' })).toBeTruthy();
  fireEvent.click(box(/Greet people/));
  expect(screen.getByRole('status').textContent).toContain('Many words');
  fireEvent.click(screen.getByRole('button', { name: 'Start with Unit 2' }));
  expect(location.hash).toBe('#/lesson/u2l1');
  expect(app.progress().settings.startUnit).toBe(2);
  expect(app.progress().lessonsDone).toEqual({});
  expect(app.progress().cards).toEqual({});
});

test('a gap counts: ticking a later unit still suggests the first one not ticked', () => {
  renderWithApp(<StartScreen check />, { content: c });
  fireEvent.click(box(/Use many words/));
  expect(screen.getByRole('button', { name: 'Start with Unit 1' })).toBeTruthy();
});

test('everything ticked: no unit to suggest, so it offers all the lessons', () => {
  renderWithApp(<StartScreen check />, { content: c });
  fireEvent.click(box(/Greet people/));
  fireEvent.click(box(/Use many words/));
  expect(screen.queryByRole('button', { name: /Start with/ })).toBeNull();
  expect(screen.getByRole('link', { name: 'See all the lessons' }).getAttribute('href')).toBe('#/lessons');
});

test('each line has a phrase to hear, without giving away what it means', () => {
  renderWithApp(<StartScreen check />, { content: c });
  expect(screen.getByRole('button', { name: 'Play ezzayek?' })).toBeTruthy();
  expect(screen.queryByText(/How are you/)).toBeNull();
});

test('units she has finished start ticked, and a part-done unit carries on where she was', () => {
  const { unmount } = renderWithApp(<StartScreen check />, {
    content: c,
    progress: { ...defaultProgress(), lessonsDone: { u1l1: DAY, u1l2: DAY } },
  });
  expect(box(/Greet people/).checked).toBe(true);
  unmount();
  renderWithApp(<StartScreen check />, { content: c, progress: { ...defaultProgress(), lessonsDone: { u1l1: DAY } } });
  expect(box(/Greet people/).checked).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Start with Unit 1' }));
  expect(location.hash).toBe('#/lesson/u1l2');
});

test('two quick ticks both count, even before the screen redraws', () => {
  renderWithApp(<StartScreen check />, { content: c });
  act(() => {
    box(/Greet people/).click();
    box(/Use many words/).click();
  });
  expect([box(/Greet people/).checked, box(/Use many words/).checked]).toEqual([true, true]);
});
