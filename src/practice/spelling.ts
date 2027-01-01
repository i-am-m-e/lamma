// Spelling practice: which letter, long or short, and reading the family's messages. Everything is made
// from the recorded phrases and chats, so there is always a clip to hear.
import { lineClipId, lookupGloss, phraseClipId } from '../content/load';
import { CHARACTER_IDS, type Character, type CharacterId, type Content } from '../content/types';
import { shuffle } from './rng';

type Rand = () => number;

export type SpellKind = 'letters' | 'vowels' | 'messages';
export const SPELL_KINDS: readonly SpellKind[] = ['letters', 'vowels', 'messages'];

export interface SpellQ {
  kind: 'spell';
  /** rule: a question on how the language works (practice/grammar.ts). */
  task: 'letter' | 'long' | 'who' | 'read' | 'rule';
  /** The clip it plays; different for every question in a round, so it also names the question. */
  clip: string;
  /** The whole phrase, shown with the answer. */
  shown: { ar: string; tr: string; en: string };
  /** letter, long: what it practises, for the scores. */
  skill?: string;
  /** letter, long: the word asked about, rightly spelled, and what it means. */
  word?: string;
  gloss?: string;
  /** letter: which letter of the word is missing. */
  gap?: number;
  /** rule: the question itself. */
  ask?: string;
  /** who: who she is writing to. read: who wrote it. */
  who?: CharacterId;
  /** who, read: the message as people text it. */
  text?: string;
  options: string[];
  answer: number;
  /** One line on why, shown with the answer. */
  why?: string;
}

/** How one skill is going: times asked, and how often she misses it lately (0 to 1). */
export interface SpellScore {
  n: number;
  miss: number;
}
export type SpellScores = Record<string, SpellScore>;

export const ROUND = 10;

/** Letters that sound alike in Masri. ق is said as a catch in the throat, so its twin is أ, not ك. */
export const LETTER_PAIRS: { skill: string; letters: [string, string] }[] = [
  { skill: 'letter-s', letters: ['س', 'ص'] },
  { skill: 'letter-t', letters: ['ت', 'ط'] },
  { skill: 'letter-d', letters: ['د', 'ض'] },
  { skill: 'letter-h', letters: ['ه', 'ح'] },
  { skill: 'letter-q', letters: ['أ', 'ق'] },
];

const LETTER_WHY: Record<string, string> = {
  س: 'س is the light "s".',
  ص: 'ص is the heavy "s". It makes the vowels around it sound deeper.',
  ت: 'ت is the light "t".',
  ط: 'ط is the heavy "t". It makes the vowels around it sound deeper.',
  د: 'د is the light "d".',
  ض: 'ض is the heavy "d". It makes the vowels around it sound deeper.',
  ه: 'ه is the soft "h", as in English.',
  ح: 'ح is the strong, breathy "h" from the throat.',
  أ: 'أ is the catch in the throat, written as it sounds.',
  ق: 'ق is written here, but Egyptians say it as a catch in the throat, like أ.',
};

const VOWEL_SKILL: Record<string, string> = { ا: 'long-a', و: 'long-w', ي: 'long-y' };

/** What a skill practises, to name the ones she finds hard. */
export const SKILL_LETTERS: Record<string, string[]> = {
  ...Object.fromEntries(LETTER_PAIRS.map((p) => [p.skill, p.letters])),
  ...Object.fromEntries(Object.entries(VOWEL_SKILL).map(([letter, skill]) => [skill, [letter]])),
};

const ACCENTS = /[\u064b-\u0652\u0670\u0640]/g;

/** Without accents. */
export const bare = (ar: string): string => ar.replace(ACCENTS, '');

/** As people text it: no accents, no hamza on an alef, ه for ة, no commas, a new line for a full stop. */
export function textStyle(ar: string): string {
  return bare(ar)
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[،,]/g, '')
    .split(/\./)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

/** The English without who it is said to: "Careful! (to a girl)" → "Careful!". */
export const plainEnglish = (en: string): string =>
  en.replace(/\s*\([^()]*\bto an? (?:woman|man|group|girl|boy)\b[^()]*\)\s*$/, '').trim();

const wordsOf = (ar: string): string[] =>
  bare(ar)
    .split(/\s+/)
    .map((w) => w.replace(/[؟?،,.!]+/g, ''))
    .filter(Boolean);

/** Every word in the recorded phrases, with the ids of the phrases it is in. */
function recordedWords(c: Content): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const p of Object.values(c.phrases)) {
    for (const w of new Set(wordsOf(p.ar))) out.set(w, [...(out.get(w) ?? []), p.id]);
  }
  return out;
}

/** Asked more the more she misses it; one never asked sits in between. */
const weight = (s: SpellScore | undefined): number => 0.5 + 3 * (s?.miss ?? 0.5);

function weighted<T>(items: T[], w: (t: T) => number, rand: Rand): T {
  let at = rand() * items.reduce((sum, t) => sum + w(t), 0);
  for (const t of items) if ((at -= w(t)) < 0) return t;
  return items[items.length - 1];
}

/** One thing that could be asked: a word, under a skill and one of its two sides. */
interface Item {
  skill: string;
  side: string;
  word: string;
  make: (phraseId: string, rand: Rand) => SpellQ;
}

/**
 * A round of words. The skill is chosen by how often she misses it, spread over the round; then the side
 * asked least so far (ص as often as س), so always picking the common one never works.
 */
function wordRound(items: Item[], words: Map<string, string[]>, scores: SpellScores, rand: Rand): SpellQ[] {
  const out: SpellQ[] = [];
  const asked = new Map<string, number>();
  const usedWords = new Set<string>();
  const usedPhrases = new Set<string>();
  const times = (k: string) => asked.get(k) ?? 0;
  const free = (i: Item) => !usedWords.has(i.word) && words.get(i.word)!.some((id) => !usedPhrases.has(id));
  while (out.length < ROUND) {
    const open = items.filter(free);
    if (!open.length) break;
    const skills = [...new Set(open.map((i) => i.skill))];
    const skill = weighted(skills, (s) => weight(scores[s]) / (1 + times(s)), rand);
    const mine = open.filter((i) => i.skill === skill);
    const sides = shuffle([...new Set(mine.map((i) => i.side))], rand).sort((a, b) => times(a) - times(b));
    const item = shuffle(mine.filter((i) => i.side === sides[0]), rand)[0];
    const phraseId = shuffle(words.get(item.word)!.filter((id) => !usedPhrases.has(id)), rand)[0];
    out.push(item.make(phraseId, rand));
    asked.set(skill, times(skill) + 1);
    asked.set(item.side, times(item.side) + 1);
    usedWords.add(item.word);
    usedPhrases.add(phraseId);
  }
  return shuffle(out, rand);
}

function phraseParts(c: Content, id: string, word: string): Pick<SpellQ, 'clip' | 'shown' | 'word' | 'gloss'> {
  const { ar, tr, en, unit } = c.phrases[id];
  return { clip: phraseClipId(id), shown: { ar, tr, en }, word, gloss: lookupGloss(c, word, unit)?.en };
}

function letterItems(c: Content, words: Map<string, string[]>): Item[] {
  const items: Item[] = [];
  for (const word of words.keys()) {
    const letters = [...word];
    for (const { skill, letters: pair } of LETTER_PAIRS) {
      for (const letter of pair) {
        // A ه at the end of a word isn't said, so it can't be heard.
        const gaps = letters.flatMap((l, i) => (l === letter && !(l === 'ه' && i === letters.length - 1) ? [i] : []));
        if (!gaps.length) continue;
        items.push({
          skill,
          side: letter,
          word,
          make: (id, rand) => ({
            kind: 'spell',
            task: 'letter',
            ...phraseParts(c, id, word),
            skill,
            gap: gaps[Math.floor(rand() * gaps.length)],
            options: [...pair],
            answer: pair.indexOf(letter),
            why: LETTER_WHY[letter],
          }),
        });
      }
    }
  }
  return items;
}

function vowelItems(c: Content, words: Map<string, string[]>): Item[] {
  return c.spelling
    .filter((w) => words.has(w.right) && VOWEL_SKILL[w.letter])
    .map((w) => ({
      skill: VOWEL_SKILL[w.letter],
      side: w.long ? 'long' : 'short',
      word: w.right,
      make: (id, rand) => {
        const options = shuffle([w.right, w.wrong], rand);
        return {
          kind: 'spell',
          task: 'long',
          ...phraseParts(c, id, w.right),
          skill: VOWEL_SKILL[w.letter],
          options,
          answer: options.indexOf(w.right),
          why: w.long ? `The vowel is long, so ${w.letter} is written.` : `The vowel is short, so there is no ${w.letter}.`,
        };
      },
    }));
}

/** The word that tells two ways of saying a phrase apart: "ashoofak" in "ashoofak bokra". */
function tellingWord(tr: string, other: string): string {
  const b = other.split(' ');
  return (tr.split(' ').find((w, i) => w !== b[i]) ?? tr).replace(/[?!.,]+$/, '');
}

/** Lines spelled the same to a woman and a man, each with someone to send it to. */
function sendQuestions(c: Content, rand: Rand): SpellQ[] {
  const people = CHARACTER_IDS.filter((id) => id !== 'me' && c.cast[id] && !c.cast[id].stranger).map((id) => c.cast[id]);
  const out: SpellQ[] = [];
  const pairs = Object.values(c.phrases).flatMap((f) => {
    if (f.to !== 'f') return [];
    const m = (f.forms ?? []).map((id) => c.phrases[id]).find((p) => p?.to === 'm' && bare(p.ar) === bare(f.ar) && p.tr !== f.tr);
    return m ? [{ f, m }] : [];
  });
  const seen = new Set<string>();
  // Turn about, so a round is never all women or all men.
  let next: 'f' | 'm' = rand() < 0.5 ? 'f' : 'm';
  for (const pair of shuffle(pairs, rand)) {
    const text = textStyle(pair.f.ar);
    if (seen.has(text)) continue;
    const p = pair[next];
    const child = /(girl|boy)\)/.test(p.en);
    const fits = people.filter((x) => x.gender === next && !!x.child === child);
    if (!fits.length) continue;
    const to: Character = shuffle(fits, rand)[0];
    seen.add(text);
    const what = child ? (next === 'f' ? 'girl' : 'boy') : next === 'f' ? 'woman' : 'man';
    const options = shuffle([pair.f.tr, pair.m.tr], rand);
    out.push({
      kind: 'spell',
      task: 'who',
      clip: phraseClipId(p.id),
      shown: { ar: p.ar, tr: p.tr, en: p.en },
      who: to.id,
      text,
      options,
      answer: options.indexOf(p.tr),
      why: `${to.name} is a ${what}, so it's "${tellingWord(p.tr, pair[next === 'f' ? 'm' : 'f'].tr)}".`,
    });
    next = next === 'f' ? 'm' : 'f';
  }
  return out;
}

/** The family's own chat lines, to read for meaning. */
function readQuestions(c: Content, rand: Rand): SpellQ[] {
  const lines = c.units.flatMap((u) =>
    (u.dialogue?.lines ?? [])
      .filter((l) => l.speaker !== 'me' && wordsOf(l.ar).length >= 2)
      .map((l) => ({ ...l, clip: lineClipId(u.dialogue!.id, l.id), en: plainEnglish(l.en) })),
  );
  return shuffle(lines, rand).flatMap((l) => {
    const text = textStyle(l.ar);
    // Wrong meanings of about the same length, so length gives nothing away.
    const others = new Map(lines.filter((o) => textStyle(o.ar) !== text && o.en !== l.en).map((o) => [o.en, Math.abs(o.en.length - l.en.length)]));
    const near = [...others].sort((a, b) => a[1] - b[1]).slice(0, 10).map(([en]) => en);
    if (near.length < 3) return [];
    const options = shuffle([l.en, ...shuffle(near, rand).slice(0, 3)], rand);
    const q: SpellQ = {
      kind: 'spell',
      task: 'read',
      clip: l.clip,
      shown: { ar: l.ar, tr: l.tr, en: l.en },
      who: l.speaker,
      text,
      options,
      answer: options.indexOf(l.en),
    };
    return [q];
  });
}

/** A round of one practice. */
export function buildSpelling(kind: SpellKind, c: Content, scores: SpellScores, rand: Rand): SpellQ[] {
  if (kind === 'messages') {
    const send = sendQuestions(c, rand).slice(0, ROUND / 2);
    return shuffle([...send, ...readQuestions(c, rand).slice(0, ROUND - send.length)], rand);
  }
  const words = recordedWords(c);
  return wordRound(kind === 'letters' ? letterItems(c, words) : vowelItems(c, words), words, scores, rand);
}

/** Scores after a round. `firstTry` is by clip. Recent answers count most, so a skill she has learned fades. */
export function scoreSpelling(scores: SpellScores, qs: SpellQ[], firstTry: Record<string, boolean>): SpellScores {
  const out = { ...scores };
  for (const q of qs) {
    if (!q.skill || !(q.clip in firstTry)) continue;
    const old = out[q.skill] ?? { n: 0, miss: 0.5 };
    out[q.skill] = { n: old.n + 1, miss: 0.75 * old.miss + (firstTry[q.clip] ? 0 : 0.25) };
  }
  return out;
}

/** The skills of one practice she finds hardest, worst first, once there is enough to go on. */
export function hardest(kind: SpellKind, scores: SpellScores): string[] {
  const prefix = kind === 'letters' ? 'letter-' : kind === 'vowels' ? 'long-' : '-';
  return Object.keys(scores)
    .filter((k) => k.startsWith(prefix) && k in SKILL_LETTERS && scores[k].n >= 3 && scores[k].miss > 0.4)
    .sort((a, b) => scores[b].miss - scores[a].miss);
}
