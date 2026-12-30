import type { Content } from '../content/types';
import { daysBetween, type Day } from './dates';
import type { Progress } from './progress';
import { stageOf } from './srs';
import { glassCount, glassesOfTea } from './tea';

export interface Badge {
  id: string;
  title: string;
  /** How it's earned, for the list. */
  how: string;
}

/** What happened just now that only the screen knows. */
export interface BadgeEvents {
  /** A review round of 20 with no mistakes. */
  perfectRound?: boolean;
}

/** Glasses of tea in all, on any days: never a run of days to keep up. */
const WEEK = 7;
const MONTH = 30;
const STRONG_STEPS = [50, 150, 300];
const LEARNED_STEP = 50;
/** The unit whose chat brings the Aswan postcard (design note). */
const CHAT_UNIT = 2;
const WELCOME_BACK_ANSWERS = 50;
const WELCOME_BACK_DAYS = 3;

/** Every achievement, in the order the list shows them (design 6.8). */
export function badgeList(c: Content): Badge[] {
  return [
    { id: 'week', title: 'A week of tea', how: glassesOfTea(WEEK) },
    { id: 'month', title: 'A month of tea', how: glassesOfTea(MONTH) },
    { id: `learned-${LEARNED_STEP}`, title: `${LEARNED_STEP} phrases`, how: `Your first ${LEARNED_STEP} phrases learned` },
    ...STRONG_STEPS.map((n) => ({ id: `strong-${n}`, title: `${n} strong`, how: `${n} phrases at Strong or better` })),
    { id: 'unit-strong', title: 'A whole unit', how: 'Every phrase in a unit at Strong' },
    ...c.units.map((u) => ({ id: `unit-${u.n}`, title: `${u.title}, all strong`, how: `Every phrase in Unit ${u.n} at Strong` })),
    ...(chatOf(c)
      ? [{ id: `chat-${CHAT_UNIT}`, title: chatOf(c)!.title, how: `The chat in Unit ${CHAT_UNIT} done` }]
      : []),
    { id: 'perfect-round', title: 'Perfect round', how: 'A review round of 20 with no mistakes' },
    { id: 'welcome-back', title: 'Welcome back', how: `${WELCOME_BACK_ANSWERS} phrases reviewed in a day after ${WELCOME_BACK_DAYS}+ days away` },
  ];
}

function chatOf(c: Content) {
  return c.units.find((u) => u.n === CHAT_UNIT)?.dialogue;
}

function unitStrong(c: Content, p: Progress, unit: number): boolean {
  const ids = Object.values(c.phrases).filter((x) => x.unit === unit);
  return ids.length > 0 && ids.every((x) => stageOf(p.cards[x.id]) >= 3);
}

function cameBack(p: Progress, today: Day): boolean {
  if ((p.reviewsByDay[today] ?? 0) < WELCOME_BACK_ANSWERS) return false;
  const before = Object.keys(p.xpByDay).filter((d) => d < today && p.xpByDay[d] > 0);
  if (!before.length) return false;
  const last = before.sort()[before.length - 1];
  return daysBetween(last, today) - 1 >= WELCOME_BACK_DAYS;
}

/** Badges she has earned by now that she doesn't have yet. */
export function earnedBadges(c: Content, p: Progress, today: Day, events: BadgeEvents = {}): string[] {
  const glasses = glassCount(p.xpByDay);
  const learned = Object.keys(p.cards).filter((id) => id in c.phrases);
  const strong = learned.filter((id) => stageOf(p.cards[id]) >= 3).length;
  const units = Object.fromEntries(c.units.map((u) => [`unit-${u.n}`, unitStrong(c, p, u.n)]));
  const chat = chatOf(c);
  const met: Record<string, boolean> = {
    week: glasses >= WEEK,
    month: glasses >= MONTH,
    [`learned-${LEARNED_STEP}`]: learned.length >= LEARNED_STEP,
    ...Object.fromEntries(STRONG_STEPS.map((n) => [`strong-${n}`, strong >= n])),
    'unit-strong': Object.values(units).some(Boolean),
    ...units,
    [`chat-${CHAT_UNIT}`]: !!chat && chat.id in p.dialoguesDone,
    'perfect-round': !!events.perfectRound,
    'welcome-back': cameBack(p, today),
  };
  return badgeList(c)
    .map((b) => b.id)
    .filter((id) => met[id] && !(id in p.badges));
}

/** Saves any new badges with today's date; ones she has keep their first day. */
export function awardBadges(c: Content, p: Progress, today: Day, events: BadgeEvents = {}): { p: Progress; fresh: string[] } {
  const fresh = earnedBadges(c, p, today, events);
  if (!fresh.length) return { p, fresh };
  return { p: { ...p, badges: { ...p.badges, ...Object.fromEntries(fresh.map((id) => [id, today])) } }, fresh };
}
