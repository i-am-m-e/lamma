import { expect, test } from 'vitest';
import { content as c } from '../content';
import { toGo, upNext } from './next';
import { defaultProgress, type Progress } from './progress';

const unit = (n: number) => c.units.find((u) => u.n === n)!;
const done = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, '2026-12-14']));
const allOf = (n: number) => unit(n).lessons.map((l) => l.id);
const at = (lessons: string[], chats: number[] = [], startUnit = 1): Progress => {
  const p = defaultProgress();
  return { ...p, settings: { ...p.settings, startUnit }, lessonsDone: done(...lessons), dialoguesDone: done(...chats.map((n) => unit(n).dialogue!.id)) };
};

test('the unit she is in comes first: its next lesson, and what its dish still needs', () => {
  const [first, second] = unit(8).lessons;
  expect(upNext(c, at([first.id]), 8)).toEqual({
    unit: 8,
    lessons: unit(8).lessons.length - 1,
    chat: true,
    title: second.title,
    href: `#/lesson/${second.id}`,
  });
});

test('with the lessons done, the chat is next', () => {
  expect(upNext(c, at(allOf(8)), 8)).toEqual({ unit: 8, lessons: 0, chat: true, title: unit(8).dialogue!.title, href: '#/dialogue/8' });
});

test('a finished unit hands on to the first unfinished one from where she started, then to what she skipped', () => {
  expect(upNext(c, at(allOf(3), [3], 3), 3)?.unit).toBe(4);
  const later = c.units.filter((u) => u.n >= 3).map((u) => u.n);
  expect(upNext(c, at(later.flatMap(allOf), later, 3), c.units.at(-1)!.n)?.unit).toBe(1);
});

test('nothing is next once every lesson and chat is done', () => {
  const all = c.units.map((u) => u.n);
  expect(upNext(c, at(all.flatMap(allOf), all), 1)).toBeUndefined();
});

test('what is left, in words', () => {
  expect(toGo({ lessons: 1, chat: true })).toBe('One lesson and a chat to go.');
  expect(toGo({ lessons: 4, chat: true })).toBe('Four lessons and a chat to go.');
  expect(toGo({ lessons: 2, chat: false })).toBe('Two lessons to go.');
  expect(toGo({ lessons: 0, chat: true })).toBe('Just the chat to go.');
});
