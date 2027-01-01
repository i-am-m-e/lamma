import { expect, test } from 'vitest';
import type { DialogueLine } from '../content/types';
import { allPaths, chatPath, repliesAt } from './chat';

const line = (id: string, speaker: DialogueLine['speaker'], extra: Partial<DialogueLine> = {}): DialogueLine => ({
  id,
  speaker,
  ar: id,
  tr: id,
  en: id,
  ...extra,
});

const lines = [
  line('l01', 'tata'),
  line('l02', 'me', { or: ['l03'], wrong: [{ ar: 'x', tr: 'x' }] }),
  line('l03', 'me'),
  line('l04', 'tata', { after: 'l02' }),
  line('l05', 'tata', { after: 'l03' }),
  line('l06', 'me', { wrong: [{ ar: 'y', tr: 'y' }, { ar: 'z', tr: 'z' }] }),
  line('l07', 'tata', { after: 'l03' }),
];
const ids = (picks: string[]) => chatPath(lines, new Set(picks)).map((l) => l.id);

test('a chat goes the way of the reply she picks, and lines that follow from the other one are left out', () => {
  expect(ids(['l02'])).toEqual(['l01', 'l02', 'l04', 'l06']);
  expect(ids(['l03'])).toEqual(['l01', 'l03', 'l05', 'l06', 'l07']);
});

test('before she picks, the first reply stands in', () => {
  expect(ids([])).toEqual(['l01', 'l02', 'l04', 'l06']);
});

test('a chat without choices is every line, in order', () => {
  const plain = [lines[0], lines[5]];
  expect(chatPath(plain, new Set())).toEqual(plain);
});

test('the right replies at a turn: one, or both of a choice', () => {
  expect(repliesAt(lines, lines[1]).map((l) => l.id)).toEqual(['l02', 'l03']);
  expect(repliesAt(lines, lines[5]).map((l) => l.id)).toEqual(['l06']);
});

test('every way through a chat', () => {
  expect(allPaths(lines).map((p) => p.map((l) => l.id).join(' '))).toEqual(['l01 l02 l04 l06', 'l01 l03 l05 l06 l07']);
  expect(allPaths([lines[0], lines[5]])).toHaveLength(1);
});
