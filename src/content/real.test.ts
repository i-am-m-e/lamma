import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, test } from 'vitest';
import { content as live } from './index';
import { LIVE_THROUGH } from './live';
import { buildContent, normalizeArabic, teachingItems, validateContent } from './load';
import { buildLessonQuestions, lessonSteps, subjectIds, tokens } from '../practice/questions';
import { allPaths } from '../domain/chat';
import { mulberry32 } from '../practice/rng';

const AUDIO = join(__dirname, '../../public/audio');

/** Clip ids that have both their natural and slow MP3 on disk. */
function clipsOnDisk(): Set<string> {
  const files = new Set<string>();
  const walk = (dir: string) => {
    if (!existsSync(dir)) return;
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith('.mp3')) files.add(relative(AUDIO, full));
    }
  };
  walk(AUDIO);
  const ids = new Set<string>();
  for (const f of files) {
    const m = /^(.*)\.n\.mp3$/.exec(f);
    if (m && files.has(`${m[1]}.s.mp3`)) ids.add(m[1]);
  }
  return ids;
}

const CONTENT = join(__dirname, '../../content');
const yaml = (path: string) => readFileSync(join(CONTENT, path), 'utf8');

/** Every unit written so far, live or not. */
const content = buildContent(
  yaml('cast.yaml'),
  readdirSync(join(CONTENT, 'units')).map((name) => yaml(`units/${name}`)),
  yaml('renamed.yaml'),
);
const units = content.units.filter((u) => u.n <= 20);

const shippedIds = () =>
  yaml('shipped-ids.txt')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));

describe('what is live on the site', () => {
  test('the units up to LIVE_THROUGH, in order, and nothing after them', () => {
    expect(live.units.map((u) => u.n)).toEqual(Array.from({ length: LIVE_THROUGH }, (_, i) => i + 1));
    expect(validateContent(live)).toEqual([]);
  });

  test('every unit has a can-do line for the starting-point checklist', () => {
    expect(units.filter((u) => !u.canDo).map((u) => u.n)).toEqual([]);
  });

  test('every live phrase and dialogue line has both audio files', () => {
    expect(validateContent(live, clipsOnDisk()).filter((p) => p.startsWith('missing audio'))).toEqual([]);
  });

  test('Tuesday and Saturday say that the l in their slow recordings blends away', () => {
    expect(live.phrases['u3-et-talat'].note).toBe('You\'ll hear the "l" in the slow recording. Said all together, it blends into the t: et-talat.');
    expect(live.phrases['u3-es-sabt'].note).toBe('You\'ll hear the "l" in the slow recording. Said all together, it blends into the s: es-sabt.');
    const el = live.grammar.find((t) => t.id === 'el')!;
    expect(el.sections[0].text).toMatch(/slow recording.*said all together, it blends/);
    expect(el.questions.find((q) => q.phrase === 'u3-et-talat')!.why).toMatch(/slow recording/);
  });

  test('every live phrase id is listed in shipped-ids.txt', () => {
    const shipped = new Set(shippedIds());
    expect(Object.keys(live.phrases).filter((id) => !shipped.has(id))).toEqual([]);
  });
});

describe('units 1–20 content', () => {
  test('validates with no problems (audio aside)', () => {
    expect(validateContent(content)).toEqual([]);
  });

  test('every lesson teaches 2 to 5 cards (a woman/man/group set is one card)', () => {
    expect(units.map((u) => u.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    for (const u of units) {
      for (const l of u.lessons) {
        const cards = teachingItems(l, content);
        expect(cards.length, l.id).toBeGreaterThanOrEqual(2);
        expect(cards.length, l.id).toBeLessThanOrEqual(5);
        expect(cards.flat().sort(), l.id).toEqual([...l.phraseIds].sort());
      }
    }
  });

  test('every shipped phrase id still exists, or is renamed to one that does', () => {
    const shipped = shippedIds();
    expect(shipped.length).toBeGreaterThan(0);
    for (const id of shipped) {
      const now = content.renamed[id] ?? id;
      expect(live.phrases[now], `${id} vanished: add it to content/renamed.yaml`).toBeDefined();
    }
  });

  test('every forms group sits inside one lesson', () => {
    for (const p of Object.values(content.phrases)) {
      for (const f of p.forms ?? []) {
        expect(content.phrases[f].lesson, `${p.id} ↔ ${f}`).toBe(p.lesson);
        expect(content.phrases[f].unit, `${p.id} ↔ ${f}`).toBe(p.unit);
      }
    }
  });

  test('each unit has a dialogue: 10–14 lines (16 with choices), ≥3 learner lines to pick from 3 replies, 3–4 questions', () => {
    for (const u of units) {
      const d = u.dialogue!;
      expect(d, `unit ${u.n}`).toBeDefined();
      expect(d.scene, `unit ${u.n} scene`).toMatch(/^[A-Z].{20,120}\.$/);
      const choices = d.lines.some((l) => l.or);
      for (const path of allPaths(d.lines)) {
        expect(path.length, `unit ${u.n}`).toBeGreaterThanOrEqual(10);
        expect(path.length, `unit ${u.n}`).toBeLessThanOrEqual(choices ? 16 : 14);
        const mine = path.filter((l) => l.speaker === 'me');
        expect(mine.length).toBeGreaterThanOrEqual(3);
        // Never two of her turns in a row: someone always answers what she picked.
        expect(path.every((l, i) => l.speaker !== 'me' || path[i + 1]?.speaker !== 'me'), `unit ${u.n}`).toBe(true);
      }
      for (const l of d.lines) if (l.wrong) expect(l.wrong.length + 1 + (l.or?.length ?? 0), `unit ${u.n} ${l.id}`).toBe(3);
      expect(d.questions.length).toBeGreaterThanOrEqual(3);
      expect(d.questions.length).toBeLessThanOrEqual(4);
    }
  });

  test('from Unit 13 on, a chat has choices, each with its own answer, and ends with a tip', () => {
    for (const u of units.filter((x) => x.n >= 13)) {
      const d = u.dialogue!;
      const picks = d.lines.filter((l) => l.or).flatMap((l) => [l.id, ...l.or!]);
      expect(picks.length, `unit ${u.n}`).toBeGreaterThanOrEqual(4);
      for (const id of picks) expect(d.lines.some((l) => l.after === id), `unit ${u.n}: something follows ${id}`).toBe(true);
      expect(d.tip, `unit ${u.n} tip`).toMatch(/^[A-Z].{40,200}\.$/);
    }
  });

  // A tapped word shows its own unit's meaning, so even one-word phrases need an entry.
  test("every word of a unit's phrases and dialogue lines is in that unit's glossary", () => {
    const missing: string[] = [];
    for (const u of units) {
      const gloss = new Set(u.glossary.map((g) => normalizeArabic(g.ar)));
      const check = (ar: string) => {
        for (const w of tokens(ar)) if (!gloss.has(normalizeArabic(w))) missing.push(`unit ${u.n}: ${w}`);
      };
      for (const p of Object.values(content.phrases)) if (p.unit === u.n) check(p.ar);
      for (const l of u.dialogue!.lines) check(l.ar);
    }
    expect([...new Set(missing)]).toEqual([]);
  });

  test('privacy: capitalised names in English and helper text are only the made-up cast', () => {
    const allowed = new Set([
      'Tata', 'Khalto', 'Samia', 'Dina', 'Salma', 'Karim', 'Hany', 'Mai', 'Farida', 'Youssef',
      'God', 'Allah', 'Egypt', 'Egyptian', 'Arabic', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Mom', 'Dad', 'Grandma', 'Grandpa', 'Auntie', 'Uncle', 'Ramadan', 'Eid', 'I', 'OK',
    ]);
    const texts: string[] = [];
    for (const p of Object.values(content.phrases)) texts.push(p.en, p.tr, p.note ?? '');
    for (const u of units) {
      texts.push(u.title, u.dialogue!.title, u.dialogue!.scene ?? '', u.dialogue!.tip ?? '');
      for (const l of u.dialogue!.lines) texts.push(l.en, l.tr, ...(l.wrong ?? []).map((w) => w.tr));
      for (const q of u.dialogue!.questions) texts.push(q.q, ...q.options);
      for (const g of u.glossary) texts.push(g.en, g.tr);
      for (const l of u.lessons) texts.push(l.title);
    }
    const strangers = new Set<string>();
    for (const t of texts) {
      // A capitalised word that does not start a sentence, a bracket or a quote.
      for (const m of t.matchAll(/(?<![.?!(/]\s|^|["'(\[])\b([A-Z][a-z]+)/g)) {
        if (!allowed.has(m[1])) strangers.add(m[1]);
      }
    }
    expect([...strangers]).toEqual([]);
  });

  test('every real lesson builds 8–12 questions covering all its phrases, with earlier phrases mixed in', () => {
    const learned: string[] = [];
    for (const u of units) {
      for (const lesson of u.lessons) {
        for (const seed of [1, 2, 3]) {
          const qs = buildLessonQuestions(lesson, content, learned, mulberry32(seed));
          expect(qs.length, lesson.id).toBeGreaterThanOrEqual(8);
          expect(qs.length, lesson.id).toBeLessThanOrEqual(12);
          const covered = new Set(qs.flatMap(subjectIds));
          for (const id of lesson.phraseIds) expect(covered.has(id), `${lesson.id} ${id}`).toBe(true);
        }
        learned.push(...lesson.phraseIds);
      }
    }
  });

  test('every real lesson keeps its reply, who-to and match questions within the 12, after earlier lessons', () => {
    const learned: string[] = [];
    for (const u of units) {
      for (const lesson of u.lessons) {
        const hasReply = lesson.phraseIds.some((id) => content.phrases[id].replies?.length);
        const hasGroup = lesson.phraseIds.some((id) => content.phrases[id].forms?.length);
        for (const seed of [1, 2, 3]) {
          const qs = buildLessonQuestions(lesson, content, learned, mulberry32(seed));
          const kinds = qs.map((q) => q.kind);
          expect(kinds.filter((k) => k === 'match'), lesson.id).toHaveLength(1);
          if (hasReply) expect(kinds, lesson.id).toContain('reply');
          if (hasGroup) expect(kinds, lesson.id).toContain('whoTo');
          const earlier = qs.flatMap(subjectIds).filter((id) => !lesson.phraseIds.includes(id));
          if (learned.length) expect(earlier.length, `${lesson.id}: an earlier phrase is asked`).toBeGreaterThan(0);
        }
        learned.push(...lesson.phraseIds);
      }
    }
  });

  test('the manifest on disk matches the audio files', () => {
    const manifest = JSON.parse(readFileSync(join(AUDIO, 'manifest.json'), 'utf8'));
    expect(Object.keys(manifest).length).toBe(clipsOnDisk().size);
  });
});

test('every real lesson alternates at most two cards with a quick question, and ends on one', () => {
  for (const u of content.units) {
    for (const lesson of u.lessons) {
      for (const seed of [1, 2, 3]) {
        const steps = lessonSteps(lesson, content, mulberry32(seed));
        const pattern = steps.map((s) => (s.kind === 'teach' ? 'T' : 'C')).join('');
        expect(pattern, lesson.id).toMatch(/^(TTC)*(TC)?$/);
        const taught = steps.flatMap((s) => (s.kind === 'teach' ? s.ids : []));
        expect(taught.sort(), lesson.id).toEqual([...lesson.phraseIds].sort());
      }
    }
  }
});
