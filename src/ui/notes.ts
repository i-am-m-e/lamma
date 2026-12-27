import { lineClipId, phraseClipId } from '../content/load';
import type { Content, SpellWord, Unit } from '../content/types';
import type { Flag } from '../domain/progress';

export interface CheckItem {
  /** The flag key, which is also the clip id: p/<phraseId> or d/<dialogueId>/<lineId>. */
  key: string;
  /** How the item is named in her notes: the phrase id, or <dialogueId>/<lineId>. */
  label: string;
  ar: string;
  tr: string;
  en: string;
  /** Who says it, for dialogue lines. */
  speaker?: string;
}

/** Every phrase (in lesson order) and dialogue line of each unit. */
export function checkItems(c: Content): { unit: Unit; items: CheckItem[] }[] {
  return c.units.map((unit) => {
    const items: CheckItem[] = [];
    for (const lesson of unit.lessons) {
      for (const id of lesson.phraseIds) {
        const p = c.phrases[id];
        items.push({ key: phraseClipId(id), label: id, ar: p.ar, tr: p.tr, en: p.en });
      }
    }
    const dlg = unit.dialogue;
    for (const line of dlg?.lines ?? []) {
      items.push({
        key: lineClipId(dlg!.id, line.id),
        label: `${dlg!.id}/${line.id}`,
        ar: line.ar,
        tr: line.tr,
        en: line.en,
        speaker: line.speaker === 'me' ? 'You' : c.cast[line.speaker]?.name,
      });
    }
    return { unit, items };
  });
}

/** The flag key of a word in "Long or short?". It has no clip of its own. */
export const spellKey = (w: SpellWord): string => `s/${w.right}`;

const isSet = (f: Flag | undefined): f is Flag => !!f && (!!f.wrong || !!f.soundsOff || !!f.note?.trim());

function noteLine(parts: string[], f: Flag, wrong = 'ARABIC WRONG'): string {
  const marks = [f.wrong && wrong, f.soundsOff && 'SOUNDS OFF'].filter(Boolean);
  const note = f.note?.replace(/\s+/g, ' ').trim();
  return [...parts, ...(marks.length ? [marks.join(', ')] : []), ...(note ? [`note: ${note}`] : [])].join(' | ');
}

/** Her flags as plain text to paste into a message, one line per flagged item, grouped by unit. */
export function notesText(c: Content, flags: Record<string, Flag>): string {
  const groups: string[] = [];
  const known = new Set<string>();
  for (const { unit, items } of checkItems(c)) {
    const lines: string[] = [];
    for (const it of items) {
      known.add(it.key);
      const f = flags[it.key];
      if (isSet(f)) lines.push(noteLine([it.label, it.ar, it.tr], f));
    }
    if (lines.length) groups.push([`Unit ${unit.n}: ${unit.title}`, ...lines].join('\n'));
  }
  const words: string[] = [];
  for (const w of c.spelling) {
    const key = spellKey(w);
    known.add(key);
    const f = flags[key];
    if (isSet(f)) words.push(noteLine([w.right, `not ${w.wrong}`], f, 'SPELLING WRONG'));
  }
  if (words.length) groups.push(['Spelling words', ...words].join('\n'));
  const other = Object.keys(flags)
    .filter((k) => !known.has(k) && isSet(flags[k]))
    .sort()
    .map((k) => noteLine([k], flags[k]));
  if (other.length) groups.push(['Other', ...other].join('\n'));
  return groups.length ? groups.join('\n\n') : 'No flags.';
}
