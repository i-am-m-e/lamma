import { load } from 'js-yaml';
import {
  AUDIENCES,
  CHARACTER_IDS,
  type Character,
  type CharacterId,
  type Content,
  type Dialogue,
  type Fazzoura,
  type GlossEntry,
  type Lesson,
  type Phrase,
  type GrammarTopic,
  type GroupChats,
  KitchenLine,
  type SpellWord,
  type Unit,
} from './types';

// Arabic tashkeel (harakat, shadda, sukun, tanween), superscript alef and tatweel.
const TASHKEEL = /[ً-ٰٟـ]/g;
const PUNCTUATION = /[؟?،,.!:;"'«»()\-]/g;

/** A spelling-insensitive key for looking Arabic words up in the glossary. */
export function normalizeArabic(s: string): string {
  return s
    .replace(TASHKEEL, '')
    .replace(PUNCTUATION, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .trim();
}

/** A word's meaning: from its own unit's glossary first, else the earliest unit that has it. */
export function lookupGloss(content: Content, word: string, unit?: number): GlossEntry | undefined {
  const key = normalizeArabic(word);
  const own = content.units.find((u) => u.n === unit)?.glossary.find((g) => normalizeArabic(g.ar) === key);
  return own ?? content.glossary.get(key);
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : v == null ? '' : String(v);
}

function list(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

function optionalIds(v: unknown): string[] | undefined {
  return Array.isArray(v) ? v.map(str) : undefined;
}

/** The one letter `longer` has that `shorter` lacks, or '' when that isn't the only difference. */
function extraLetter(longer: string, shorter: string): string {
  const letters = [...longer];
  const i = letters.findIndex((_, k) => letters.filter((_l, j) => j !== k).join('') === shorter);
  return i < 0 ? '' : letters[i];
}

function spellWords(yaml: string): SpellWord[] {
  const raw = ((yaml.trim() && load(yaml)) || {}) as Record<string, Record<string, unknown> | null>;
  return (['long', 'short'] as const).flatMap((group) =>
    Object.entries(raw[group] ?? {}).map(([right, w]) => {
      const wrong = str(w);
      const long = group === 'long';
      return { right, wrong, letter: long ? extraLetter(right, wrong) : extraLetter(wrong, right), long };
    }),
  );
}

function grammarTopics(yaml: string): GrammarTopic[] {
  return list(yaml.trim() ? load(yaml) : null).map((raw) => {
    const t = raw as Record<string, unknown>;
    return {
      id: str(t.id),
      mark: str(t.mark),
      title: str(t.title),
      about: str(t.about),
      lead: str(t.lead),
      sections: list(t.sections).map((s) => {
        const { title, text, letters, examples } = s as Record<string, unknown>;
        return { title: str(title), text: str(text), letters: letters ? str(letters) : undefined, examples: list(examples).map(str) };
      }),
      questions: list(t.questions).map((q) => {
        const { phrase, word, ask, options, why } = q as Record<string, unknown>;
        return { phrase: str(phrase), word: word ? str(word) : undefined, ask: str(ask), options: list(options).map(str), why: str(why) };
      }),
    };
  });
}

function fazzouras(yaml: string): Fazzoura[] {
  return list(yaml.trim() ? load(yaml) : null).map((raw) => {
    const { id, topic, ask, options, story, say, source, recipe, videos } = raw as Record<string, unknown>;
    const line = (say ?? {}) as Record<string, unknown>;
    const from = (source ?? {}) as Record<string, unknown>;
    const cook = recipe as Record<string, unknown> | undefined;
    return {
      id: str(id),
      topic: str(topic),
      ask: str(ask),
      options: list(options).map(str),
      story: str(story),
      say: { ar: str(line.ar), tr: str(line.tr), en: str(line.en), to: AUDIENCES.find((a) => a === line.to) ?? 'any' },
      source: { name: str(from.name), url: str(from.url) },
      recipe: cook ? { name: str(cook.name), url: str(cook.url) } : undefined,
      videos: list(videos).map((v) => {
        const { verb, title, youtube } = v as Record<string, unknown>;
        return { verb: verb === 'Watch' ? 'Watch' : 'Listen', title: str(title), youtube: str(youtube) };
      }),
    };
  });
}

function groupChats(yaml: string): GroupChats {
  const raw = (yaml.trim() ? load(yaml) : {}) as Record<string, unknown>;
  return {
    habits: list(raw.habits).map((h) => {
      const { raw: seen, ar, text } = h as Record<string, unknown>;
      return { raw: str(seen), ar: str(ar), text: str(text) };
    }),
    chats: list(raw.chats).map((c) => {
      const { id, title, scene, messages, questions } = c as Record<string, unknown>;
      return {
        id: str(id),
        title: str(title),
        scene: str(scene),
        messages: list(messages).map((m) => {
          const { by, raw: typed, ar, tr, en, note } = m as Record<string, unknown>;
          return { by: str(by) as CharacterId, raw: str(typed), ar: str(ar), tr: str(tr), en: str(en), note: note ? str(note) : undefined };
        }),
        questions: list(questions).map((q) => {
          const { q: ask, about, options, why } = q as Record<string, unknown>;
          return { q: str(ask), about: about ? str(about) : undefined, options: list(options).map(str), why: str(why) };
        }),
      };
    }),
  };
}

function kitchen(yaml: string): Record<string, KitchenLine> {
  const raw = (yaml.trim() ? load(yaml) : {}) as Record<string, unknown>;
  return Object.fromEntries(
    list(raw.lines).map((l) => {
      const { id, ar, tr, en } = l as Record<string, unknown>;
      return [str(id), { ar: str(ar), tr: str(tr), en: str(en) }];
    }),
  );
}

/** Turn the cast file, one YAML file per unit and the rename map into the app's content. Never validates meaning. */
export function buildContent(castYaml: string, unitYamls: string[], renamedYaml = '', spellingYaml = '', grammarYaml = '', fazzourasYaml = '', groupChatsYaml = '', kitchenYaml = ''): Content {
  const rawCast = (load(castYaml) ?? {}) as Record<string, any>;
  const cast = {} as Record<CharacterId, Character>;
  for (const [id, c] of Object.entries(rawCast)) {
    cast[id as CharacterId] = {
      id: id as CharacterId,
      name: str(c?.name),
      ar: str(c?.ar),
      gender: c?.gender === 'm' ? 'm' : 'f',
      ...(c?.child ? { child: true } : {}),
      ...(c?.stranger ? { stranger: true } : {}),
      voice: str(c?.voice),
    };
  }

  const phrases: Record<string, Phrase> = {};
  const glossary = new Map<string, GlossEntry>();
  const units: Unit[] = [];
  const phraseOrder: Phrase[] = [];

  for (const yamlText of unitYamls) {
    const raw = (load(yamlText) ?? {}) as Record<string, any>;
    const n = Number(raw.n);
    const unit: Unit = {
      n,
      title: str(raw.title),
      titleAr: str(raw.titleAr),
      ...(raw.canDo ? { canDo: { text: str(raw.canDo.text), phrase: str(raw.canDo.phrase) } } : {}),
      lessons: [],
      glossary: [],
    };
    list(raw.lessons).forEach((rawLesson: any, i) => {
      const lessonN = i + 1;
      const phraseIds: string[] = [];
      for (const p of list(rawLesson?.phrases) as any[]) {
        const phrase: Phrase = {
          id: str(p?.id),
          unit: n,
          lesson: lessonN,
          ar: str(p?.ar),
          tr: str(p?.tr),
          en: str(p?.en),
          to: str(p?.to) as Phrase['to'],
          by: (p?.by ? str(p.by) : 'me') as CharacterId,
          ...(optionalIds(p?.forms) ? { forms: optionalIds(p.forms) } : {}),
          ...(optionalIds(p?.replies) ? { replies: optionalIds(p.replies) } : {}),
          ...(p?.note ? { note: str(p.note) } : {}),
          ...(p?.voiceText ? { voiceText: str(p.voiceText) } : {}),
        };
        phraseIds.push(phrase.id);
        phraseOrder.push(phrase);
        if (!(phrase.id in phrases)) phrases[phrase.id] = phrase;
      }
      unit.lessons.push({ id: `u${n}l${lessonN}`, unit: n, n: lessonN, title: str(rawLesson?.title), phraseIds });
    });
    for (const g of list(raw.glossary) as any[]) {
      const entry: GlossEntry = { ar: str(g?.ar), tr: str(g?.tr), en: str(g?.en) };
      unit.glossary.push(entry);
    }
    if (raw.dialogue) {
      const d = raw.dialogue;
      const dialogue: Dialogue = {
        id: str(d.id),
        unit: n,
        title: str(d.title),
        ...(d.scene ? { scene: str(d.scene) } : {}),
        lines: (list(d.lines) as any[]).map((l) => ({
          id: str(l?.id),
          speaker: str(l?.speaker) as CharacterId,
          ar: str(l?.ar),
          tr: str(l?.tr),
          en: str(l?.en),
          ...(l?.voiceText ? { voiceText: str(l.voiceText) } : {}),
          ...(Array.isArray(l?.wrong)
            ? { wrong: l.wrong.map((w: any) => ({ ar: str(w?.ar), tr: str(w?.tr) })) }
            : {}),
          ...(optionalIds(l?.or) ? { or: optionalIds(l.or) } : {}),
          ...(l?.after ? { after: str(l.after) } : {}),
        })),
        ...(d.tip ? { tip: str(d.tip) } : {}),
        questions: (list(d.questions) as any[]).map((q) => ({
          q: str(q?.q),
          options: list(q?.options).map(str),
          answer: Number(q?.answer),
        })),
      };
      unit.dialogue = dialogue;
    }
    units.push(unit);
  }

  units.sort((a, b) => a.n - b.n);
  // When units spell a word the same way, the earliest unit's meaning is the fallback.
  for (const u of units) {
    for (const entry of u.glossary) {
      const key = normalizeArabic(entry.ar);
      if (!glossary.has(key)) glossary.set(key, entry);
    }
  }
  const rawRenamed = renamedYaml.trim() ? load(renamedYaml) : null;
  const renamed: Record<string, string> = {};
  if (rawRenamed && typeof rawRenamed === 'object' && !Array.isArray(rawRenamed)) {
    for (const [from, to] of Object.entries(rawRenamed)) renamed[from] = str(to);
  }
  const content: Content = { cast, units, phrases, glossary, renamed, spelling: spellWords(spellingYaml), grammar: grammarTopics(grammarYaml), fazzouras: fazzouras(fazzourasYaml), groupChats: groupChats(groupChatsYaml), kitchen: kitchen(kitchenYaml) };
  // Duplicates are kept out of the lookup but remembered for validation.
  duplicateIds.set(content, findDuplicates(phraseOrder.map((p) => p.id)));
  return content;
}

const duplicateIds = new WeakMap<Content, string[]>();

const AUDIENCE_ORDER: Record<string, number> = { f: 0, m: 1, pl: 2 };

/** A lesson's teaching cards, in order: one phrase each, except a woman/man/group set, which is one card. */
export function teachingItems(lesson: Lesson, c: Content): string[][] {
  const inLesson = new Set(lesson.phraseIds);
  const placed = new Set<string>();
  const items: string[][] = [];
  for (const id of lesson.phraseIds) {
    if (placed.has(id)) continue;
    const set = [id, ...(c.phrases[id]?.forms ?? []).filter((f) => inLesson.has(f))];
    set.sort((a, b) => (AUDIENCE_ORDER[c.phrases[a]?.to] ?? 9) - (AUDIENCE_ORDER[c.phrases[b]?.to] ?? 9));
    for (const s of set) placed.add(s);
    items.push(set);
  }
  return items;
}

function findDuplicates(ids: string[]): string[] {
  const seen = new Set<string>();
  const dups = new Set<string>();
  for (const id of ids) (seen.has(id) ? dups : seen).add(id);
  return [...dups];
}

export function phraseClipId(id: string): string {
  return `p/${id}`;
}

export function lineClipId(dialogueId: string, lineId: string): string {
  return `d/${dialogueId}/${lineId}`;
}

/** Human-readable problems with the content. An empty list means it is valid. */
export function validateContent(c: Content, clipIndex?: Set<string>): string[] {
  const problems: string[] = [];
  const known = (id: string) => (CHARACTER_IDS as readonly string[]).includes(id) && id in c.cast;

  for (const id of duplicateIds.get(c) ?? []) problems.push(`duplicate phrase id: ${id}`);

  for (const p of Object.values(c.phrases)) {
    for (const field of ['ar', 'tr', 'en'] as const) {
      if (!p[field].trim()) problems.push(`phrase ${p.id}: empty ${field}`);
    }
    if (!(AUDIENCES as readonly string[]).includes(p.to)) problems.push(`phrase ${p.id}: unknown audience "${p.to}"`);
    if (!known(p.by)) problems.push(`phrase ${p.id}: unknown speaker "${p.by}"`);
    for (const other of p.forms ?? []) {
      const o = c.phrases[other];
      if (!o) problems.push(`phrase ${p.id}: form ${other} does not exist`);
      else if (!(o.forms ?? []).includes(p.id)) problems.push(`phrase ${p.id} lists form ${other}, but ${other} does not list ${p.id}`);
    }
    for (const r of p.replies ?? []) {
      if (!c.phrases[r]) problems.push(`phrase ${p.id}: reply ${r} does not exist`);
    }
    if (clipIndex && !clipIndex.has(phraseClipId(p.id))) problems.push(`missing audio: ${phraseClipId(p.id)}`);
  }

  for (const unit of c.units) {
    if (unit.canDo) {
      if (!unit.canDo.text.trim()) problems.push(`unit ${unit.n}: empty can-do line`);
      if (c.phrases[unit.canDo.phrase]?.unit !== unit.n) problems.push(`unit ${unit.n}: can-do phrase ${unit.canDo.phrase} is not in the unit`);
    }
    const d = unit.dialogue;
    if (!d) continue;
    const others = new Set<string>(); // second right replies: their turn's wrong reply is on the first
    const choices = new Set<string>(); // every reply at a choice so far
    for (const [i, line] of d.lines.entries()) {
      if (line.after && !choices.has(line.after)) problems.push(`dialogue ${d.id} line ${line.id}: follows from ${line.after}, which isn't an earlier choice`);
      for (const [k, id] of (line.or ?? []).entries()) {
        const other = d.lines[i + 1 + k];
        if (other?.id !== id || other.speaker !== 'me' || line.speaker !== 'me') problems.push(`dialogue ${d.id} line ${line.id}: ${id} must be the learner's line right after it`);
        others.add(id);
      }
      if (line.or) for (const id of [line.id, ...line.or]) choices.add(id);
      for (const field of ['ar', 'tr', 'en'] as const) {
        if (!line[field].trim()) problems.push(`dialogue ${d.id} line ${line.id}: empty ${field}`);
      }
      if (!known(line.speaker)) problems.push(`dialogue ${d.id} line ${line.id}: unknown speaker "${line.speaker}"`);
      if (line.speaker === 'me') {
        const need = others.has(line.id) ? 0 : line.or ? 1 : 2;
        if ((line.wrong ?? []).length !== need) problems.push(`dialogue ${d.id} line ${line.id}: this learner line needs exactly ${need} wrong options`);
      } else if (line.wrong) {
        problems.push(`dialogue ${d.id} line ${line.id}: only learner lines can have wrong options`);
      }
      if (clipIndex && !clipIndex.has(lineClipId(d.id, line.id))) problems.push(`missing audio: ${lineClipId(d.id, line.id)}`);
    }
    d.questions.forEach((q, i) => {
      if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length) {
        problems.push(`dialogue ${d.id} question ${i + 1}: answer ${q.answer} is out of range`);
      }
    });
  }
  return problems;
}
