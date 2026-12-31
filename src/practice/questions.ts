import { normalizeArabic, teachingItems } from '../content/load';
import { CHARACTER_IDS, type CharacterId, type Content, type Lesson, type Phrase } from '../content/types';
import type { Day } from '../domain/dates';
import { dueIds, type Card } from '../domain/srs';

/** Review cards due by `today`, leaving out any whose phrase no longer exists. */
export function dueIn(c: Content, cards: Record<string, Card>, today: Day): string[] {
  return dueIds(cards, today).filter((id) => id in c.phrases);
}
import { shuffle } from './rng';
import type { SpellQ } from './spelling';

type Rand = () => number;

export interface WhoToTarget {
  label: string;
  audience: 'f' | 'm' | 'pl';
}

export type Q =
  | { kind: 'listen' | 'read'; phraseId: string; options: string[]; answer: number }
  | { kind: 'toArabic'; phraseId: string; options: string[]; answer: number }
  | { kind: 'whoTo'; target: WhoToTarget; options: string[]; answer: number }
  | { kind: 'match'; phraseIds: string[] }
  /** tileTr: each tile's word in Latin letters, or '' when the phrase's words don't line up. */
  | { kind: 'build'; phraseId: string; tiles: string[]; tileTr: string[]; answer: string[] }
  | { kind: 'reply'; promptId: string; options: string[]; answer: number }
  /**
   * Type the phrase on the Arabic keyboard: copying it (show) or from memory. With `blank`, only that word
   * (its index in tokens(ar)) is typed, the rest of the phrase shown: the step before typing it whole.
   */
  | { kind: 'type'; phraseId: string; show: boolean; blank?: number }
  /** Spelling practice only: never in a lesson or a review. */
  | SpellQ;

/** What a question set may include. */
export interface QuestionOptions {
  /** Typing questions (her setting). */
  typing?: boolean;
}

export interface ReviewOptions extends QuestionOptions {
  /** A phrase's stage, 1 Learning to 4 Mastered (srs.stageOf); without it every phrase is Learning. */
  stageOf?: (id: string) => number;
}

const MIN_QUESTIONS = 8;
const MAX_QUESTIONS = 12;
const MAX_REPLIES = 2;
const MAX_WHO_TO = 2;
const INTERLEAVED = 2;
const PAIRS: [CharacterId, CharacterId][] = [['farida', 'youssef'], ['hany', 'mai']];
const ADDRESSABLE = new Set(['f', 'm', 'pl']);
/** Longest phrase, in words, she is asked to type from memory. */
const RECALL_WORDS = 3;

const typeIt = (p: Phrase | undefined, show: boolean): Q | null =>
  p && (show || tokens(p.ar).length <= RECALL_WORDS) ? { kind: 'type', phraseId: p.id, show } : null;

/** One word of the phrase to type, the rest shown; only for phrases of two words or more. */
function typeWord(p: Phrase | undefined, rand: Rand): Q | null {
  if (!p) return null;
  const words = tokens(p.ar);
  const can = words.flatMap((w, i) => (normalizeArabic(w).length > 1 ? [i] : []));
  if (words.length < 2 || can.length === 0) return null;
  return { kind: 'type', phraseId: p.id, show: false, blank: can[Math.floor(rand() * can.length)] };
}

/** The phrases a question tests: these get graded after the session. A spelling question goes by its clip. */
export function subjectIds(q: Q): string[] {
  switch (q.kind) {
    case 'match':
      return q.phraseIds;
    case 'whoTo':
    case 'reply':
      return [q.options[q.answer]];
    case 'spell':
      return [q.clip];
    default:
      return [q.phraseId];
  }
}

export function tokens(ar: string): string[] {
  return ar
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/[؟?،,.!]+$/u, ''))
    .filter(Boolean);
}

/**
 * The Latin-letter word for each Arabic word of a phrase. A lone "w"/"wa" (and) joins the next word,
 * as و does in Arabic. When the counts still differ, every word gets '' (no guess).
 */
export function wordsInLatin(ar: string, tr: string): string[] {
  const n = tokens(ar).length;
  const words = tokens(tr);
  const joined: string[] = [];
  for (let i = 0; i < words.length; i++) {
    if (/^(w|wa)$/i.test(words[i]) && i + 1 < words.length) joined.push(`${words[i]} ${words[++i]}`);
    else joined.push(words[i]);
  }
  for (const list of [words, joined]) if (list.length === n) return list;
  return Array<string>(n).fill('');
}

export function checkBuild(q: Extract<Q, { kind: 'build' }>, picked: string[]): boolean {
  return picked.length === q.answer.length && picked.every((t, i) => t === q.answer[i]);
}

export function whoToTargets(c: Content): WhoToTarget[] {
  const people = CHARACTER_IDS.filter((id) => id !== 'me' && c.cast[id] && !c.cast[id].stranger).map((id) => ({
    label: c.cast[id].name,
    audience: c.cast[id].gender,
  }));
  const pairs = PAIRS.filter(([a, b]) => c.cast[a] && c.cast[b]).map(([a, b]) => ({
    label: `${c.cast[a].name} and ${c.cast[b].name}`,
    audience: 'pl' as const,
  }));
  return [...people, ...pairs];
}

const pick = <T>(items: readonly T[], rand: Rand): T | undefined =>
  items.length ? items[Math.floor(rand() * items.length)] : undefined;

/** Wrong options for `target`: never its other forms, never the same Arabic or English as any other option. */
function distractors(target: Phrase, c: Content, pools: string[][], n: number, rand: Rand, exclude: string[] = []): Phrase[] {
  const banned = new Set([target.id, ...(target.forms ?? []), ...exclude]);
  const seenAr = new Set([normalizeArabic(target.ar)]);
  const seenEn = new Set([target.en]);
  const out: Phrase[] = [];
  for (const pool of pools) {
    for (const id of shuffle(pool, rand)) {
      if (out.length === n) return out;
      const p = c.phrases[id];
      if (!p || banned.has(id)) continue;
      const ar = normalizeArabic(p.ar);
      if (seenAr.has(ar) || seenEn.has(p.en)) continue;
      out.push(p);
      banned.add(id);
      for (const f of p.forms ?? []) banned.add(f);
      seenAr.add(ar);
      seenEn.add(p.en);
    }
  }
  return out;
}

function choice(kind: 'listen' | 'read' | 'toArabic', p: Phrase, c: Content, pools: string[][], rand: Rand): Q | null {
  const wrong = distractors(p, c, pools, 3, rand);
  if (wrong.length === 0) return null;
  if (kind === 'toArabic') {
    const options = shuffle([p.id, ...wrong.map((w) => w.id)], rand);
    return { kind, phraseId: p.id, options, answer: options.indexOf(p.id) };
  }
  const options = shuffle([p.en, ...wrong.map((w) => w.en)], rand);
  return { kind, phraseId: p.id, options, answer: options.indexOf(p.en) };
}

/** The answer's words plus up to 2 spare ones, all from `taught`: phrases she has already met. */
function build(p: Phrase, c: Content, taught: string[], rand: Rand): Q | null {
  const answer = tokens(p.ar);
  if (answer.length < 2) return null;
  const own = new Set(answer);
  const latin = wordsInLatin(p.ar, p.tr);
  const words: [string, string][] = answer.map((t, i) => [t, latin[i]]);
  const extra: string[] = [];
  for (const id of shuffle(taught, rand)) {
    const other = c.phrases[id];
    if (!other) continue;
    const otherLatin = wordsInLatin(other.ar, other.tr);
    tokens(other.ar).forEach((t, i) => {
      if (extra.length >= 2 || own.has(t) || extra.includes(t)) return;
      extra.push(t);
      words.push([t, otherLatin[i]]);
    });
  }
  const tiles = shuffle(words, rand);
  return { kind: 'build', phraseId: p.id, tiles: tiles.map(([t]) => t), tileTr: tiles.map(([, tr]) => tr), answer };
}

function whoTo(groupIds: string[], answerId: string | null, c: Content, rand: Rand): Q | null {
  const members = groupIds.filter((id) => ADDRESSABLE.has(c.phrases[id]?.to));
  if (members.length < 2) return null;
  const answer = answerId ?? pick(members, rand)!;
  const audience = c.phrases[answer].to;
  const target = pick(whoToTargets(c).filter((t) => t.audience === audience), rand);
  if (!target) return null;
  const options = shuffle(members, rand);
  return { kind: 'whoTo', target, options, answer: options.indexOf(answer) };
}

function reply(prompt: Phrase, c: Content, pools: string[][], rand: Rand): Q | null {
  const correct = prompt.replies?.[0];
  const right = correct ? c.phrases[correct] : undefined;
  if (!right) return null;
  const learnerPools = pools.map((pool) => pool.filter((id) => c.phrases[id]?.by === 'me'));
  const wrong = distractors(right, c, [...learnerPools, ...pools], 2, rand, [prompt.id, ...(prompt.replies ?? [])]);
  if (wrong.length === 0) return null;
  const options = shuffle([right.id, ...wrong.map((w) => w.id)], rand);
  return { kind: 'reply', promptId: prompt.id, options, answer: options.indexOf(right.id) };
}

function match(candidates: string[], c: Content, rand: Rand): Q | null {
  const seenAr = new Set<string>();
  const seenEn = new Set<string>();
  const ids: string[] = [];
  for (const id of candidates) {
    const p = c.phrases[id];
    if (!p || ids.length === 5) continue;
    const ar = normalizeArabic(p.ar);
    if (seenAr.has(ar) || seenEn.has(p.en)) continue;
    seenAr.add(ar);
    seenEn.add(p.en);
    ids.push(id);
  }
  return ids.length >= 4 ? { kind: 'match', phraseIds: shuffle(ids, rand) } : null;
}

const ROTATION = ['listen', 'read', 'toArabic', 'build'] as const;
type RotKind = (typeof ROTATION)[number];

function make(kind: RotKind, p: Phrase, c: Content, pools: string[][], rand: Rand, taught: string[]): Q | null {
  return kind === 'build' ? build(p, c, taught, rand) : choice(kind, p, c, pools, rand);
}

function unitIds(c: Content, unit: number): string[] {
  return Object.values(c.phrases).filter((p) => p.unit === unit).map((p) => p.id);
}

/**
 * 8–12 questions for a lesson. The ones that make it more than flashcards go in first so the cap
 * never drops them: one match, up to two replies, up to two "who are you talking to?", and one
 * phrase learned earlier (interleaving). Then one question per new phrase (rotating kinds), the
 * ones not yet asked first, then the second earlier phrase while there is room.
 */
export function buildLessonQuestions(lesson: Lesson, c: Content, knownIds: string[], rand: Rand, { typing = true }: QuestionOptions = {}): Q[] {
  const inLesson = new Set(lesson.phraseIds);
  const interleaved = knownIds.filter((id) => !inLesson.has(id) && c.phrases[id]).slice(0, INTERLEAVED);
  const pools = [unitIds(c, lesson.unit), knownIds, Object.keys(c.phrases)];
  const taught = [...lesson.phraseIds, ...knownIds];
  const used = new Map<string, Set<string>>(); // phrase id → kinds already asked
  const asked = new Set<string>();
  const capped: Q[] = [];
  const add = (q: Q | null, id?: string, kind?: string) => {
    if (!q || capped.length >= MAX_QUESTIONS) return false;
    capped.push(q);
    for (const s of subjectIds(q)) asked.add(s);
    if (id && kind) (used.get(id) ?? used.set(id, new Set()).get(id)!).add(kind);
    return true;
  };
  const rotate = (id: string, i: number, kinds: readonly RotKind[] = ROTATION) => {
    for (let k = 0; k < kinds.length; k++) {
      const kind = kinds[(i + k) % kinds.length];
      if (add(make(kind, c.phrases[id], c, pools, rand, taught), id, kind)) return;
    }
  };

  add(match([...lesson.phraseIds, ...interleaved], c, rand));

  let replies = 0;
  for (const id of lesson.phraseIds) {
    if (replies < MAX_REPLIES && c.phrases[id].replies?.length && add(reply(c.phrases[id], c, pools, rand))) replies++;
  }

  const allowed = new Set([...lesson.phraseIds, ...interleaved]);
  const groups = new Map<string, string[]>();
  for (const id of lesson.phraseIds) {
    const forms = c.phrases[id].forms;
    if (!forms?.length) continue;
    const group = [id, ...forms].sort();
    if (group.every((g) => allowed.has(g))) groups.set(group.join('|'), group);
  }
  for (const group of [...groups.values()].slice(0, MAX_WHO_TO)) add(whoTo(group, null, c, rand));

  if (typing) add(typeIt(c.phrases[pick(lesson.phraseIds, rand)!], true));

  const earlierKinds = ROTATION.slice(0, 3);
  // The earlier phrase: one of its words typed (the whole phrase waits until it's Strong).
  if (interleaved[0] && !(typing && add(typeWord(c.phrases[interleaved[0]], rand)))) rotate(interleaved[0], 0, earlierKinds);

  const notAsked = lesson.phraseIds.filter((id) => !asked.has(id));
  const alreadyAsked = lesson.phraseIds.filter((id) => asked.has(id));
  for (const id of [...notAsked, ...alreadyAsked]) rotate(id, lesson.phraseIds.indexOf(id));

  interleaved.slice(1).forEach((id, i) => rotate(id, i + 1, earlierKinds));

  // Small lessons: ask the lesson's phrases again in kinds not used yet.
  for (let round = 0; capped.length < MIN_QUESTIONS && round < MIN_QUESTIONS; round++) {
    for (const id of lesson.phraseIds) {
      if (capped.length >= MIN_QUESTIONS) break;
      const unused = ROTATION.filter((k) => !used.get(id)?.has(k));
      const kinds = [...shuffle(unused, rand), ...shuffle(ROTATION, rand)];
      for (const kind of kinds) {
        const q = make(kind, c.phrases[id], c, pools, rand, taught);
        if (q) {
          capped.push(q);
          (used.get(id) ?? used.set(id, new Set()).get(id)!).add(kind);
          break;
        }
      }
    }
  }
  return shuffle(capped, rand);
}

type ReviewKind = 'listen' | 'read' | 'toArabic' | 'build' | 'whoTo' | 'typeWord' | 'type' | 'reply';

/** The question kinds for each stage, easiest stage first; a stage falls back to the easier ones. */
function stageKinds(typing: boolean): ReviewKind[][] {
  return [
    ['listen', 'read'],
    typing ? ['toArabic', 'build', 'whoTo', 'typeWord'] : ['toArabic', 'build', 'whoTo'],
    typing ? ['type', 'reply', 'build'] : ['reply', 'build', 'toArabic'],
  ];
}

/**
 * One question per phrase, harder as the phrase gets stronger (design 6.2): Learning phrases are
 * recognised, Growing ones produced from choices or one word typed, Strong and Mastered ones typed whole
 * or answered as a reply.
 * The kind rotates within the stage and falls back to easier ones when a phrase can't be asked that way.
 */
export function buildReviewQuestions(ids: string[], c: Content, rand: Rand, { typing = true, stageOf }: ReviewOptions = {}): Q[] {
  const stages = stageKinds(typing);
  const start = Math.floor(rand() * 6); // where the rotation starts, so each review mixes differently
  const qs: Q[] = [];
  ids.forEach((id, i) => {
    const p = c.phrases[id];
    if (!p) return;
    const level = Math.min(Math.max(stageOf?.(id) ?? 1, 1), 4);
    const own = stages[Math.min(level, 3) - 1];
    const easier = stages.slice(0, Math.min(level, 3) - 1).reverse().flat();
    const order = [...own.map((_, k) => own[(start + i + k) % own.length]), ...easier];
    for (const kind of order) {
      const q = reviewQuestion(kind, p, c, rand, ids);
      if (q) {
        qs.push(q);
        break;
      }
    }
  });
  return shuffle(qs, rand);
}

/** A typing question asked by tapping instead, on the same phrase so it's graded the same. Others stay as they are. */
export function withoutTyping(q: Q, c: Content, rand: Rand): Q {
  if (q.kind !== 'type') return q;
  return buildReviewQuestions([q.phraseId], c, rand, { typing: false, stageOf: () => 2 })[0] ?? q;
}

function reviewQuestion(kind: ReviewKind, p: Phrase, c: Content, rand: Rand, ids: string[]): Q | null {
  const pools = [unitIds(c, p.unit), Object.keys(c.phrases)];
  switch (kind) {
    case 'whoTo':
      return p.forms?.length && ADDRESSABLE.has(p.to) ? whoTo([p.id, ...p.forms], p.id, c, rand) : null;
    case 'typeWord':
      return typeWord(p, rand);
    case 'type':
      return typeIt(p, false);
    case 'reply': {
      // The phrase is the right reply to a prompt: asking for it grades this phrase.
      const prompt = Object.values(c.phrases).find((x) => x.replies?.[0] === p.id);
      return prompt ? reply(prompt, c, pools, rand) : null;
    }
    default:
      return make(kind, p, c, pools, rand, ids);
  }
}

/** One step of a lesson before the practice round: a new card, or a quick question. */
export type Step = { kind: 'teach'; ids: string[] } | { kind: 'check'; q: Q };

/** A quick listening question on one of `ids`, with wrong options from the lesson first. */
export function quickCheck(ids: string[], lesson: Lesson, c: Content, rand: Rand): Q | null {
  const id = pick(ids, rand);
  if (!id || !c.phrases[id]) return null;
  return choice('listen', c.phrases[id], c, [lesson.phraseIds, unitIds(c, lesson.unit), Object.keys(c.phrases)], rand);
}

/** Two new cards, then a quick question on them; repeated until every card is taught. */
export function lessonSteps(lesson: Lesson, c: Content, rand: Rand): Step[] {
  const items = teachingItems(lesson, c);
  const steps: Step[] = [];
  for (let i = 0; i < items.length; i += 2) {
    const pair = items.slice(i, i + 2);
    for (const ids of pair) steps.push({ kind: 'teach', ids });
    const q = quickCheck(pair.flat(), lesson, c, rand);
    if (q) steps.push({ kind: 'check', q });
  }
  return steps;
}
