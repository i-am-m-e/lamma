import type { Unit } from '../content/types';
import type { Progress } from './progress';
import { LESSON_XP } from './streak';

export const PERFECT_BONUS = 5;
export const RUN_BONUS = 2;
export const RUN_LENGTH = 5;

export function lessonXp(r: { mistakes: number; bestRun: number }) {
  const base = LESSON_XP;
  const perfect = r.mistakes === 0 ? PERFECT_BONUS : 0;
  const runs = RUN_BONUS * Math.floor(r.bestRun / RUN_LENGTH);
  return { total: base + perfect + runs, base, perfect, runs };
}

/** Clearing today's review, once a day. */
export const ALL_CLEAR_XP = 10;

/** One review round: 1 XP per 2 questions, plus the run bonus lessons get. */
export function reviewRoundXp(questions: number, bestRun: number) {
  const base = Math.ceil(questions / 2);
  const runs = RUN_BONUS * Math.floor(bestRun / RUN_LENGTH);
  return { total: base + runs, base, perfect: 0, runs };
}

export const LEVELS: { xp: number; title: string; titleAr: string }[] = [
  { xp: 0, title: 'Guest', titleAr: 'ضيفة' },
  { xp: 60, title: 'Dear guest', titleAr: 'ضيفة عزيزة' },
  { xp: 150, title: "Everyone's favourite", titleAr: 'حبيبة الكل' },
  { xp: 300, title: 'Bint el-balad', titleAr: 'بنت البلد' },
  { xp: 500, title: 'One of the family', titleAr: 'من العيلة' },
  { xp: 800, title: 'Speaks Egyptian', titleAr: 'بتتكلم مصري' },
  { xp: 1200, title: 'The funny one', titleAr: 'دمها خفيف' },
  { xp: 1700, title: 'Sitt el-kol', titleAr: 'ست الكل' },
  { xp: 2300, title: 'Ostaza', titleAr: 'أستاذة' },
  { xp: 3000, title: 'True Egyptian', titleAr: 'مصرية أصيلة' },
  // Past Unit 2, about a level a fortnight at her pace. Titles to be checked by her partner.
  { xp: 3700, title: 'Nour el-beit', titleAr: 'نور البيت' },
  { xp: 4500, title: 'Sweet talker', titleAr: 'لسانها حلو' },
  { xp: 5400, title: "The family's pride", titleAr: 'فخر العيلة' },
  { xp: 6400, title: 'Bint Masr', titleAr: 'بنت مصر' },
  { xp: 7500, title: 'Heart of the family', titleAr: 'قلب العيلة' },
  { xp: 8700, title: 'Zay el-3asal', titleAr: 'زي العسل' },
  { xp: 10_000, title: 'Kebeeret el-3eila', titleAr: 'كبيرة العيلة' },
];

export function level(totalXp: number) {
  let i = 0;
  while (i + 1 < LEVELS.length && totalXp >= LEVELS[i + 1].xp) i++;
  const here = LEVELS[i];
  const next = LEVELS[i + 1];
  return {
    n: i + 1,
    title: here.title,
    titleAr: here.titleAr,
    into: totalXp - here.xp,
    span: next ? next.xp - here.xp : 0,
  };
}

export function totalXp(p: Progress): number {
  return Object.values(p.xpByDay).reduce((sum, xp) => sum + xp, 0);
}

/** 1 = all lessons done; 2 = and the dialogue; 3 = and every phrase remembered (box ≥ 3, a stability of 7+ days). */
export function unitStars(unit: Unit, p: Progress): 0 | 1 | 2 | 3 {
  if (!unit.lessons.every((l) => l.id in p.lessonsDone)) return 0;
  if (unit.dialogue && !(unit.dialogue.id in p.dialoguesDone)) return 1;
  const ids = unit.lessons.flatMap((l) => l.phraseIds);
  const remembered = ids.every((id) => (p.cards[id]?.box ?? 0) >= 3);
  if (remembered) return 3;
  return unit.dialogue ? 2 : 1;
}
