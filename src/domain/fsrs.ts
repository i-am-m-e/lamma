/**
 * FSRS-6, the Free Spaced Repetition Scheduler, with its published default parameters (the py-fsrs
 * reference implementation). A phrase's memory is its stability (days until the chance of
 * remembering it falls to 90%) and its difficulty (1–10). Same-day reviews never reach this module:
 * only the first answer of a day counts, so FSRS-6's same-day formula isn't needed.
 */

export const W: readonly number[] = [
  0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614,
  0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542,
];
/** A phrase is due when her chance of remembering it drops to this. */
export const RETENTION = 0.9;
export const MAX_INTERVAL = 365;
const MIN_STABILITY = 0.001;
const DECAY = -W[20];
const FACTOR = 0.9 ** (1 / DECAY) - 1;

/** 1 Again (wrong), 2 Hard, 3 Good (right), 4 Easy. Lamma only uses 1 and 3. */
export type Rating = 1 | 2 | 3 | 4;

export interface Memory {
  s: number;
  d: number;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Her chance of remembering, `elapsedDays` after the last review. */
export function retrievability(elapsedDays: number, s: number): number {
  return (1 + (FACTOR * Math.max(0, elapsedDays)) / s) ** DECAY;
}

/** Whole days until the chance drops to RETENTION, from 1 to MAX_INTERVAL. */
export function intervalFor(s: number): number {
  const days = (s / FACTOR) * (RETENTION ** (1 / DECAY) - 1);
  return clamp(Math.round(days), 1, MAX_INTERVAL);
}

const rawDifficulty = (g: Rating) => W[4] - Math.exp(W[5] * (g - 1)) + 1;

export function initialDifficulty(g: Rating): number {
  return clamp(rawDifficulty(g), 1, 10);
}

export function initialMemory(g: Rating): Memory {
  return { s: Math.max(W[g - 1], MIN_STABILITY), d: initialDifficulty(g) };
}

function nextDifficulty(d: number, g: Rating): number {
  const damped = d + (-W[6] * (g - 3) * (10 - d)) / 9;
  return clamp(W[7] * rawDifficulty(4) + (1 - W[7]) * damped, 1, 10);
}

function nextStability(s: number, d: number, r: number, g: Rating): number {
  if (g === 1) {
    const forgot = W[11] * d ** -W[12] * ((s + 1) ** W[13] - 1) * Math.exp((1 - r) * W[14]);
    return Math.max(Math.min(forgot, s / Math.exp(W[17] * W[18])), MIN_STABILITY);
  }
  const hard = g === 2 ? W[15] : 1;
  const easy = g === 4 ? W[16] : 1;
  return s * (1 + Math.exp(W[8]) * (11 - d) * s ** -W[9] * (Math.exp((1 - r) * W[10]) - 1) * hard * easy);
}

/** The memory after an answer `elapsedDays` after the last review: stability first, from the old difficulty. */
export function nextMemory(m: Memory, elapsedDays: number, g: Rating): Memory {
  const r = retrievability(elapsedDays, m.s);
  return { s: nextStability(m.s, m.d, r, g), d: nextDifficulty(m.d, g) };
}
