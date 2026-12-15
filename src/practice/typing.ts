/**
 * Marks what she typed against a phrase, letter by letter, like a teacher's red pen. Forgiving where
 * Egyptians write a word either way: vowel marks, punctuation, extra spaces, the alef forms, final ى/ي,
 * and ة/ه at the end of a word count as right ("near" when the letter differs).
 */

export interface Mark {
  kind: 'ok' | 'near' | 'wrong' | 'missing' | 'extra';
  /** The letter she typed (not on 'missing'). */
  typed?: string;
  /** The letter the phrase has (not on 'extra'). */
  want?: string;
}

export interface TypingResult {
  /** Nothing to fix. */
  ok: boolean;
  /** Right, and spelled the usual way. */
  exact: boolean;
  /** She typed Latin letters: the keyboard isn't on Arabic. */
  latin: boolean;
  marks: Mark[];
  /** One short instruction per kind of change, e.g. "ح, not ه", "add ي", "drop a space". */
  fixes: string[];
}

const MARKS = /[ً-ْٰـ]/g; // vowel marks, small alef, tatweel
const PUNCTUATION = /[؟?،,؛;.!:«»"'()]/g;
const ALEF = new Set(['ا', 'أ', 'إ', 'آ', 'ٱ']);
/** Letters that never join the letter after them; ء joins nothing. */
const NO_FORWARD_JOIN = new Set(['ء', 'ا', 'أ', 'إ', 'آ', 'ٱ', 'د', 'ذ', 'ر', 'ز', 'و', 'ؤ', 'ة']);
const ARABIC_LETTER = /^[ء-ي]$/;

function clean(s: string): string[] {
  // NFKC first: a one-character لا ligature becomes ل + ا, and ا + a hamza mark becomes أ.
  return [...s.normalize('NFKC').replace(MARKS, '').replace(PUNCTUATION, '').replace(/\s+/g, ' ').trim()];
}

function near(typed: string, want: string, wantEndsWord: boolean): boolean {
  if (ALEF.has(typed) && ALEF.has(want)) return true;
  const pair = new Set([typed, want]);
  if (pair.has('ى') && pair.has('ي')) return true;
  return wantEndsWord && pair.has('ة') && pair.has('ه');
}

const label = (c: string) => (c === ' ' ? 'a space' : c);

function fix(m: Mark): string | null {
  switch (m.kind) {
    case 'wrong':
      return `${label(m.want!)}, not ${label(m.typed!)}`;
    case 'missing':
      return `add ${label(m.want!)}`;
    case 'extra':
      return `drop ${label(m.typed!)}`;
    default:
      return null;
  }
}

export function checkTyping(typed: string, target: string): TypingResult {
  const a = clean(typed);
  const t = clean(target);
  const latin = /[A-Za-z]/.test(typed);
  const same = (i: number, j: number): 'ok' | 'near' | null =>
    a[i] === t[j] ? 'ok' : near(a[i], t[j], j + 1 === t.length || t[j + 1] === ' ') ? 'near' : null;

  // Edit distance, then walk back to read off one mark per letter.
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: t.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= t.length; j++) {
      d[i][j] = Math.min(d[i - 1][j - 1] + (same(i - 1, j - 1) ? 0 : 1), d[i - 1][j] + 1, d[i][j - 1] + 1);
    }
  }
  const marks: Mark[] = [];
  let i = a.length;
  let j = t.length;
  while (i > 0 || j > 0) {
    const s = i > 0 && j > 0 ? same(i - 1, j - 1) : null;
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (s ? 0 : 1)) {
      marks.push({ kind: s ?? 'wrong', typed: a[i - 1], want: t[j - 1] });
      i--;
      j--;
    } else if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
      marks.push({ kind: 'extra', typed: a[i - 1] });
      i--;
    } else {
      marks.push({ kind: 'missing', want: t[j - 1] });
      j--;
    }
  }
  marks.reverse();

  const ok = !latin && a.length > 0 && marks.every((m) => m.kind === 'ok' || m.kind === 'near');
  const fixes = [...new Set(marks.map(fix).filter((f): f is string => f !== null))];
  return { ok, exact: ok && marks.every((m) => m.kind === 'ok'), latin, marks, fixes };
}

/** Whether two letters connect in writing, so colouring them apart needs joiners to keep the join. */
export function joins(a: string, b: string): boolean {
  return ARABIC_LETTER.test(a) && ARABIC_LETTER.test(b) && !NO_FORWARD_JOIN.has(a) && b !== 'ء';
}
