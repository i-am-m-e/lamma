import { expect, test } from 'vitest';
import { dueIds, grade, introduce, type Card } from './srs';

const card = (box: number, due = '2026-12-14', seen = 3, wrong = 0): Card => ({ box, due, seen, wrong });

test('a new phrase starts in box 1, due tomorrow', () => {
  expect(introduce('2026-12-14')).toEqual({ box: 1, due: '2026-12-15', seen: 0, wrong: 0 });
});

test('a right answer moves the card up a box and spaces it further out', () => {
  expect(grade(card(1), true, '2026-12-15')).toEqual({ box: 2, due: '2026-12-18', seen: 4, wrong: 0 });
  expect(grade(card(3), true, '2026-12-15')).toEqual({ box: 4, due: '2026-12-29', seen: 4, wrong: 0 });
});

test('the top box stays the top box, 60 days out', () => {
  expect(grade(card(6), true, '2026-12-15')).toMatchObject({ box: 6, due: '2027-02-13' });
});

test('a wrong answer sends the card back to box 1, due tomorrow', () => {
  expect(grade(card(4), false, '2026-12-15')).toEqual({ box: 1, due: '2026-12-16', seen: 4, wrong: 1 });
});

test('dueIds lists only due cards, oldest first, then lowest box', () => {
  const cards = {
    a: card(2, '2026-12-14'),
    b: card(3, '2026-12-10'),
    c: card(1, '2026-12-15'),
    d: card(1, '2026-12-10'),
  };
  expect(dueIds(cards, '2026-12-14')).toEqual(['d', 'b', 'a']);
});
