import { fireEvent, screen } from '@testing-library/preact';
import { beforeAll, expect, test, vi } from 'vitest';
import { content } from '../content';
import { recorded } from '../audio/recorded';
import { defaultProgress, type Progress } from '../domain/progress';
import { FazzouraLink, FazzouraScreen } from './Fazzoura';
import { renderWithApp } from './testing';

beforeAll(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});

const TODAY = '2026-12-28';
const [first] = content.fazzouras;
const show = (ui: preact.ComponentChildren, change: Partial<Progress> = {}) =>
  renderWithApp(ui, { content, today: TODAY, progress: { ...defaultProgress(), xpByDay: { [TODAY]: 10 }, ...change } });

test('a guess shows the answer, the story and a line to say, and keeps it with the day', () => {
  const app = show(<FazzouraScreen today />);
  expect(screen.getByRole('heading', { name: first.ask })).toBeTruthy();
  expect(screen.queryByText(first.story)).toBeNull();
  expect(screen.queryByRole('link', { name: /Learn more/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: first.options[0] }));
  expect(screen.getByText("You got it!")).toBeTruthy();
  expect(screen.getByText(first.story)).toBeTruthy();
  expect(screen.getByText(first.say.tr)).toBeTruthy();
  expect(screen.getByText(first.say.ar)).toBeTruthy();
  expect(app.progress().fazzouras).toEqual({ [first.id]: TODAY });
  expect(app.progress().xpByDay).toEqual({ [TODAY]: 10 });
  const more = screen.getByRole('link', { name: `Learn more at ${first.source.name}, opens a new page` });
  expect(more.getAttribute('href')).toBe(first.source.url);
  expect(more.getAttribute('target')).toBe('_blank');
  expect(more.getAttribute('rel')).toBe('noopener noreferrer');
});

test('the line to say has play buttons once it is recorded, and none before', () => {
  const before = new Set(recorded);
  try {
    recorded.clear();
    const { unmount } = show(<FazzouraScreen today />, { fazzouras: { [first.id]: TODAY } });
    expect(screen.queryByRole('button', { name: /^Play/ })).toBeNull();
    unmount();
    recorded.add(`f/${first.id}`);
    show(<FazzouraScreen today />, { fazzouras: { [first.id]: TODAY } });
    expect(screen.getByRole('button', { name: `Play ${first.say.tr}` })).toBeTruthy();
    expect(screen.getByRole('button', { name: `Play ${first.say.tr} slowly` })).toBeTruthy();
  } finally {
    recorded.clear();
    before.forEach((id) => recorded.add(id));
  }
});

test('a wrong guess is gentle, still opens it, and counts nothing', () => {
  const app = show(<FazzouraScreen today />);
  fireEvent.click(screen.getByRole('button', { name: first.options[1] }));
  expect(screen.getByText('Good guess. It was:')).toBeTruthy();
  expect(screen.getByText(first.story)).toBeTruthy();
  expect(app.progress().fazzouras).toEqual({ [first.id]: TODAY });
});

test("opened earlier today: it shows the answer again, not tomorrow's riddle", () => {
  show(<FazzouraScreen today />, { fazzouras: { [first.id]: TODAY } });
  expect(screen.getByRole('heading', { name: first.ask })).toBeTruthy();
  expect(screen.getByText(first.story)).toBeTruthy();
});

test('the collection lists opened ones only, and says how to get the next', () => {
  show(<FazzouraScreen />, { fazzouras: { [first.id]: '2026-12-20' }, xpByDay: {} });
  expect(screen.getByText(first.ask)).toBeTruthy();
  expect(screen.queryByText(content.fazzouras[1].ask)).toBeNull();
  expect(screen.getByText('1 of 20 opened')).toBeTruthy();
  expect(screen.getByText(/Finish a lesson, chat or review/)).toBeTruthy();
});

test("the address for today's shows the collection while it's still closed", () => {
  show(<FazzouraScreen today />, { xpByDay: {} });
  expect(screen.queryByText(first.ask)).toBeNull();
  expect(screen.getByRole('heading', { name: 'Fazzoura of the day' })).toBeTruthy();
});

test('the link is there only while one is waiting', () => {
  const { unmount } = show(<FazzouraLink />);
  expect(screen.getByRole('link', { name: /Today's fazzoura/ }).getAttribute('href')).toBe('#/fazzoura/today');
  unmount();
  show(<FazzouraLink />, { fazzouras: { [first.id]: TODAY } });
  expect(screen.queryByRole('link')).toBeNull();
});
