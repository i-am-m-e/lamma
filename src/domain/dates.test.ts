import { expect, test } from 'vitest';
import { addDays, daysBetween, localDay, weekKey } from './dates';

test('tests run in Mountain Time (npm test sets TZ)', () => {
  expect(process.env.TZ).toBe('America/Edmonton');
});

test('localDay uses the local calendar day, not UTC', () => {
  // 02:30 UTC on the 15th is 7:30 pm on the 14th in Alberta.
  expect(localDay(new Date('2026-12-15T02:30:00Z'))).toBe('2026-12-14');
});

test('addDays crosses month, year and DST boundaries', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDays('2026-03-08', 1)).toBe('2026-03-09');
  expect(addDays('2026-11-01', 1)).toBe('2026-11-02');
  expect(addDays('2026-01-10', -10)).toBe('2025-12-31');
});

test('weekKey gives the ISO week (weeks start Monday)', () => {
  expect(weekKey('2026-12-14')).toBe('2026-W51'); // Monday
  expect(weekKey('2026-12-13')).toBe('2026-W50'); // Sunday
  expect(weekKey('2027-01-01')).toBe('2026-W53'); // Friday in the last week of 2026
});

test('daysBetween counts calendar days, across months, years and DST', () => {
  expect(daysBetween('2026-12-14', '2026-12-16')).toBe(2);
  expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
  expect(daysBetween('2027-03-13', '2027-03-15')).toBe(2);
  expect(daysBetween('2026-12-16', '2026-12-14')).toBe(-2);
});
