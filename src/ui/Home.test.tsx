import { render, screen } from '@testing-library/preact';
import { expect, test } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { defaultProgress, type Progress } from '../domain/progress';
import { Home, nextLesson } from './Home';

const c = buildContent(castYaml, [miniYaml]);
const TODAY = '2026-12-14';

function withProgress(change: Partial<Progress>): Progress {
  return { ...defaultProgress(), ...change };
}

test('fresh progress: Continue goes to the first lesson and nothing is due', () => {
  render(<Home content={c} progress={defaultProgress()} today={TODAY} />);
  expect(screen.getByRole('link', { name: /Continue/ }).getAttribute('href')).toBe('#/lesson/u1l1');
  expect(screen.getByRole('link', { name: /Review/ }).textContent).toMatch(/0 due/);
});

test('nextLesson skips lessons already done, and is null when all are done', () => {
  expect(nextLesson(c, withProgress({ lessonsDone: { u1l1: TODAY } }))?.id).toBe('u1l2');
  expect(nextLesson(c, withProgress({ lessonsDone: { u1l1: TODAY, u1l2: TODAY } }))).toBeNull();
});

test('shows the level from total XP and the stars for each unit', () => {
  const p = withProgress({
    xpByDay: { '2026-12-10': 40, '2026-12-11': 20 },
    lessonsDone: { u1l1: TODAY, u1l2: TODAY },
    dialoguesDone: { 'u1-dlg': TODAY },
  });
  render(<Home content={c} progress={p} today={TODAY} />);
  expect(screen.getByText('Dear guest')).toBeTruthy();
  expect(screen.getByText('ضيفة عزيزة')).toBeTruthy();
  expect(screen.getByLabelText('2 of 3 stars')).toBeTruthy();
});

test('cards due today are counted on the Review button', () => {
  const p = withProgress({
    cards: {
      'u1-ezzayek': { box: 2, due: '2026-12-13', seen: 1, wrong: 0 },
      'u1-ezzayak': { box: 2, due: '2026-12-14', seen: 1, wrong: 0 },
      'u1-ezzayoko': { box: 2, due: '2026-12-15', seen: 1, wrong: 0 },
    },
  });
  render(<Home content={c} progress={p} today={TODAY} />);
  expect(screen.getByRole('link', { name: /Review/ }).textContent).toMatch(/2 due/);
});

test('greets her by name only when a name is set', () => {
  const { unmount } = render(<Home content={c} progress={defaultProgress()} today={TODAY} />);
  expect(screen.queryByText(/Ahlan/)).toBeNull();
  unmount();
  const named = withProgress({ settings: { ...defaultProgress().settings, name: 'Sam' } });
  render(<Home content={c} progress={named} today={TODAY} />);
  expect(screen.getByText('Ahlan, Sam')).toBeTruthy();
});

test("the tea glass shows today's share of the goal and the streak", () => {
  const p = withProgress({ xpByDay: { '2026-12-13': 20, '2026-12-14': 10 } });
  render(<Home content={c} progress={p} today={TODAY} />);
  expect(screen.getByLabelText("Today: 10 of 20 XP. Streak: 1 day")).toBeTruthy();
});

test('the review count leaves out cards for phrases that no longer exist', () => {
  const p = withProgress({
    cards: {
      'u1-ezzayek': { box: 2, due: '2026-12-13', seen: 1, wrong: 0 },
      'u1-removed-phrase': { box: 2, due: '2026-12-13', seen: 1, wrong: 0 },
    },
  });
  render(<Home content={c} progress={p} today={TODAY} />);
  expect(screen.getByRole('link', { name: /Review/ }).textContent).toMatch(/1 due/);
});
