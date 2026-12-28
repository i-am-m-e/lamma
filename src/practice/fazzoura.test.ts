import { expect, test } from 'vitest';
import { content } from '../content';
import { AUDIENCES } from '../content/types';
import { defaultProgress, type Progress } from '../domain/progress';
import { openedFazzouras, shuffledOptions, todaysFazzoura } from './fazzoura';

const TODAY = '2026-12-28';
const [first, second] = content.fazzouras;
const withDays = (fazzouras: Progress['fazzouras'], xp = 10): Progress => ({ ...defaultProgress(), fazzouras, xpByDay: { [TODAY]: xp } });

test('there are twenty, each with a question, three choices, a story and a line to say', () => {
  expect(content.fazzouras).toHaveLength(20);
  expect(new Set(content.fazzouras.map((f) => f.id)).size).toBe(20);
  for (const f of content.fazzouras) {
    expect(f.topic && f.ask && f.story, f.id).toBeTruthy();
    expect(new Set(f.options).size, f.id).toBe(3);
    expect(f.say.ar, f.id).toMatch(/[\u0600-\u06ff]/);
    expect(f.say.tr && f.say.en, f.id).toBeTruthy();
    expect(AUDIENCES, f.id).toContain(f.say.to);
    expect(f.source.name, f.id).toBeTruthy();
    expect(f.source.url, f.id).toMatch(/^https:\/\/\S+$/);
    if (f.recipe) expect(f.recipe.name && /^https:\/\/\S+$/.test(f.recipe.url), f.id).toBeTruthy();
  }
});

test('the ones with a video say what it is, whether to listen or watch, and have a YouTube id', () => {
  const videos = content.fazzouras.flatMap((f) => f.videos);
  expect(videos.filter((v) => v.verb === 'Listen')).toHaveLength(5);
  expect(videos.filter((v) => v.verb === 'Watch')).toHaveLength(8);
  for (const v of videos) {
    expect(v.title, v.youtube).toBeTruthy();
    expect(v.youtube, v.title).toMatch(/^[\w-]{11}$/);
  }
  expect(new Set(videos.map((v) => v.youtube)).size).toBe(videos.length);
});

test("today's waits until she has done something today", () => {
  expect(todaysFazzoura(content, withDays({}, 0), TODAY)).toBeNull();
  expect(todaysFazzoura(content, withDays({}), TODAY)).toEqual({ fazzoura: first, opened: false });
});

test('one a day: the one opened today stays, and tomorrow brings the next', () => {
  const p = withDays({ [first.id]: TODAY });
  expect(todaysFazzoura(content, p, TODAY)).toEqual({ fazzoura: first, opened: true });
  expect(todaysFazzoura(content, { ...p, xpByDay: { '2026-12-29': 5 } }, '2026-12-29')).toEqual({ fazzoura: second, opened: false });
});

test('none is offered once all are opened', () => {
  const all = Object.fromEntries(content.fazzouras.map((f) => [f.id, '2026-12-01']));
  expect(todaysFazzoura(content, withDays(all), TODAY)).toBeNull();
});

test('the collection has the newest first and skips ids the app no longer has', () => {
  const p = withDays({ [first.id]: '2026-12-26', [second.id]: '2026-12-27', gone: '2026-12-25' });
  expect(openedFazzouras(content, p).map((f) => f.id)).toEqual([second.id, first.id]);
});

test('the right answer moves around, and stays put for one riddle', () => {
  const places = content.fazzouras.map((f) => shuffledOptions(f).indexOf(f.options[0]));
  expect(new Set(places)).toEqual(new Set([0, 1, 2]));
  for (const f of content.fazzouras) expect(shuffledOptions(f)).toEqual(shuffledOptions(f));
});
