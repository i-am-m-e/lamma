# Lamma Release 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Lamma's first release to GitHub Pages:
- the app shell
- Units 1–2 with dialogues and VoiceTut audio
- question types 1–6 and 10
- spaced review, streak and progress
- the content check screen

**Architecture:**
- **App:** a static Preact + TypeScript single-page app built by Vite. It is installable and works offline via a service worker.
- **Content:** YAML files in `content/`, parsed in the browser with js-yaml.
- **Audio:** MP3 clips pre-generated on the Mac by a Python script that runs VoiceTut and reads the same YAML.
- **Progress:** lives in `localStorage` on the phone.

**Tech Stack:**
- Node 24, Vite, Preact, TypeScript, js-yaml
- Vitest + @testing-library/preact + jsdom for tests
- vite-plugin-pwa and @vite-pwa/assets-generator for offline support and icons
- @fontsource for offline fonts
- Python 3.15 in `~/.virtualenvs/voicetut` (voicetut-tts, soundfile, pyyaml, pytest)
- GitHub Actions → GitHub Pages

**Spec:** `docs/superpowers/specs/2026-12-14-lamma-design.md`. Release 1 is section 7.11 step 1.

## Global Constraints

- **Public repo, privacy:** no real names of the learner or family, and no hometown, in any file, clip or commit. Use only the made-up cast:
  - Tata (mom)
  - Khalto Samia (maternal aunt)
  - Dina and Salma (women cousins), Karim (man cousin)
  - Hany (brother) and Mai (his wife)
  - Farida and Youssef (children)
- **The learner's name** is never in content or audio. It is only an on-device setting.
- **Hosting:** GitHub Pages at `https://i-am-m-e.github.io/lamma/`, so the Vite `base` is `/lamma/`. Every asset URL must include the base.
- **Offline:** works offline after the first load, including every audio clip. It is installable from Safari's "Add to Home Screen" (standalone display, apple-touch-icon).
- **Clip ids:**
  - `p/<phraseId>` for phrases
  - `d/<dialogueId>/<lineId>` for dialogue lines
  - Files are `public/audio/<clipId>.<speed>.mp3`, with speed `n` (natural, VoiceTut speed 0.9) or `s` (slow, 0.7).
- **Text and helper spelling:**
  - Arabic leads. Below it is the Franco-Arabic helper (3 = ع, 7 = ح, 2 = ء/ق-as-glottal-stop; kh, gh, sh), then the English.
  - Every phrase is tagged with who it's for: `f` / `m` / `pl` / `self` / `any`.
  - The learner's own forms are feminine.
- **Never include:** hearts/lives, leaderboards, ads, push notifications, or any Duolingo / Masri Lingo names, art or look.
- **Dates:** all dates are the phone's *local* calendar day as `YYYY-MM-DD`, never UTC.
- **XP:** goal 20 XP/day.
  - A lesson is 20 XP, +5 if perfect, +2 per 5-in-a-row run reached.
  - A review session is 10 XP, a dialogue 15 XP.
- **Game layer and learning principles:** spec section 7.12. Levels, unit stars 0–3, in-lesson run counter, celebration summary; retrieval, spacing, interleaving, production, explanatory feedback.

## Review Focus

1. **Time zone.** A learner in Mountain Time practising at 7 pm must get credit for *today*. UTC would roll over to tomorrow. Test in Task 2 (`localDay` with TZ=America/Edmonton).
2. **Corrupt or old saved progress** (garbage, wrong version, missing fields). Expect the app to start with defaults merged in, not a blank screen. Test in Task 2.
3. **A bad backup file on import** (not JSON, or the wrong shape). Expect the current progress to be kept, with a readable error. Test in Task 2, with the UI in Task 6.
4. **Offline audio.** Every clip referenced by the content must exist on disk *and* be in the service-worker precache. Tests in Task 5 (files exist) and Task 10 (precache list).
5. **Audio that won't play.** iOS refuses playback without a tap, or a file is missing. Expect `play()` to resolve `false` instead of throwing, the lesson to continue, and a listen question to still be answerable by replaying. Test in Task 4.

---

## File Structure

```
lamma/
  content/cast.yaml                 cast: id, name, ar, gender, child, voice
  content/units/u1.yaml, u2.yaml    lessons → phrases, glossary, dialogue
  public/audio/**.mp3               generated clips
  public/audio/manifest.json        clipId → {n: hash, s: hash}
  scripts/make_audio.py             clip planning + VoiceTut generation
  scripts/test_make_audio.py        pytest
  src/content/types.ts              all content types
  src/content/load.ts               parse YAML → Content; validateContent
  src/content/index.ts              the app's loaded Content (import.meta.glob)
  src/domain/dates.ts               local day math
  src/domain/srs.ts                 Leitner cards
  src/domain/streak.ts              XP, goal, streak with weekly skip day
  src/domain/progress.ts            Progress type, load/save/export/import
  src/practice/rng.ts               seeded random + shuffle
  src/practice/questions.ts         Q union + builders
  src/practice/session.ts           Session (requeue wrong once)
  src/audio/clips.ts                clipUrl, clip ids
  src/audio/player.ts               play() that never throws
  src/state.ts                      useProgress() hook, persistence
  src/app.tsx, src/main.tsx         hash router
  src/ui/*.tsx                      screens and components
  src/styles.css
  .github/workflows/deploy.yml
```

---

### Task 1: Project scaffold + content model and validation

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `.gitignore`, `README.md`, `src/main.tsx` (placeholder render), `src/content/types.ts`, `src/content/load.ts`
- Test: `src/content/load.test.ts`, fixture `src/content/__fixtures__/mini.yaml`, `src/content/__fixtures__/cast.yaml`

**Interfaces:**
- Produces (`types.ts`):
  - `type CharacterId = 'me'|'tata'|'samia'|'dina'|'salma'|'karim'|'hany'|'mai'|'farida'|'youssef'`
  - `type Audience = 'f'|'m'|'pl'|'self'|'any'`
  - `interface Character { id: CharacterId; name: string; ar: string; gender: 'f'|'m'; child?: boolean; voice: string }`
  - `interface Phrase { id: string; unit: number; lesson: number; ar: string; tr: string; en: string; to: Audience; by: CharacterId /* default 'me' */; forms?: string[]; replies?: string[]; note?: string; voiceText?: string }`
  - `interface Lesson { id: string /* 'u1l1' */; unit: number; n: number; title: string; phraseIds: string[] }`
  - `interface DialogueLine { id: string; speaker: CharacterId; ar: string; tr: string; en: string; voiceText?: string; wrong?: {ar: string; tr: string}[] }`. `wrong` only appears on lines whose speaker is `'me'`.
  - `interface DialogueQuestion { q: string; options: string[]; answer: number }`
  - `interface Dialogue { id: string; unit: number; title: string; lines: DialogueLine[]; questions: DialogueQuestion[] }`
  - `interface GlossEntry { ar: string; tr: string; en: string }`
  - `interface Unit { n: number; title: string; titleAr: string; lessons: Lesson[]; dialogue?: Dialogue; glossary: GlossEntry[] }`
  - `interface Content { cast: Record<CharacterId, Character>; units: Unit[]; phrases: Record<string, Phrase>; glossary: Map<string, GlossEntry> }`
- Produces (`load.ts`):
  - `buildContent(castYaml: string, unitYamls: string[]): Content`
  - `validateContent(c: Content, clipIndex?: Set<string>): string[]`, which returns human-readable problems (empty = valid)
  - `normalizeArabic(s: string): string`, which strips tashkeel, tatweel and punctuation and unifies أإآ→ا and ى→ي. It is used for glossary keys and lookups.

**YAML shape** (unit file). Phrase `unit`/`lesson` come from position. `by` defaults to `me`:
```yaml
n: 1
title: The greeting round
titleAr: السلام والكلام
lessons:
  - title: Arriving
    phrases:
      - { id: u1-ezzayek, ar: إزيك؟, tr: ezzayek?, en: How are you? (to a woman), to: f, forms: [u1-ezzayak, u1-ezzayoko] }
glossary:
  - { ar: إزيك, tr: ezzayek, en: how are you (to a woman) }
dialogue: { id: u1-dlg, title: ..., lines: [...], questions: [...] }
```

- [ ] **Step 1:** `git init -b main` in `~/Projects/lamma`. Scaffold Vite + Preact + TS and add the dev dependencies (vitest, jsdom, @testing-library/preact, js-yaml, @types/js-yaml). In `vite.config.ts`, set `base: '/lamma/'` and `test.environment: 'jsdom'`. Add the `.gitignore` (node_modules, dist). In the `README.md`, put the privacy rule from the spec at the top.
- [ ] **Step 2: Write the failing tests** in `load.test.ts`, using the fixtures (2 lessons, a forms group f/m/pl, one reply link, a dialogue):

```ts
test('buildContent fills unit/lesson/by defaults', () => {
  const c = buildContent(castYaml, [miniYaml]);
  expect(c.phrases['u1-ezzayek']).toMatchObject({ unit: 1, lesson: 1, by: 'me', to: 'f' });
  expect(c.units[0].lessons[1].id).toBe('u1l2');
});
test('valid fixture has no problems', () => expect(validateContent(buildContent(castYaml, [miniYaml]))).toEqual([]));
test('flags duplicate ids, one-way forms, unknown reply/speaker, missing fields', () => {
  // each mutation of the fixture yields a problem string containing the offending id
});
test('flags wrong[] on a non-me line and dialogue answer index out of range', ...);
test('with clipIndex, flags every phrase/line missing p/<id> or d/<dlg>/<line>', ...);
test('normalizeArabic: "إزيّك؟" and "ازيك" match', () =>
  expect(normalizeArabic('إزيّك؟')).toBe(normalizeArabic('ازيك')));
```

- [ ] **Step 3:** Run `npx vitest run src/content`. Expected: FAIL (module not found).
- [ ] **Step 4:** Implement `buildContent`, `validateContent` and `normalizeArabic`. Validation covers:
  - unique ids
  - non-empty `ar`, `tr`, `en`
  - `to` in Audience
  - forms groups are symmetric (if A lists B, B lists A)
  - `replies` and `speaker` refer to existing ids
  - `wrong` only on `me` lines, with exactly 2 entries
  - `answer` within `options`
  - the clip check, when `clipIndex` is given
- [ ] **Step 5:** Run `npx vitest run`. Expected: PASS. Also run `npx tsc --noEmit` with no errors.
- [ ] **Step 6:** Commit `chore: scaffold Lamma; content model and validation`. The design spec and this plan go into this first commit too.

### Task 2: Dates, spaced review, streak, saved progress

**Files:**
- Create: `src/domain/dates.ts`, `src/domain/srs.ts`, `src/domain/streak.ts`, `src/domain/progress.ts`
- Test: `src/domain/*.test.ts`

**Interfaces:**
- `localDay(d?: Date): string`, `addDays(day: string, n: number): string`, `weekKey(day: string): string`. `weekKey` gives the ISO week as `'2026-W51'`.
- `INTERVALS = [1, 3, 7, 14, 30, 60]`, the days until next review for boxes 1..6.
- `interface Card { box: number; due: string; seen: number; wrong: number }`
- `introduce(today: string): Card` gives box 1, due tomorrow.
- `grade(card: Card, correct: boolean, today: string): Card`:
  - correct → box `min(box+1, 6)`, due `today + INTERVALS[newBox-1]`
  - wrong → box 1, due tomorrow, `wrong+1`
  - `seen+1` either way
- `dueIds(cards: Record<string, Card>, today: string): string[]` returns cards due on or before today, sorted by due date, then box.
- `GOAL_XP = 20`, `LESSON_XP = 20`, `REVIEW_XP = 10`, `DIALOGUE_XP = 15`
- `streak(xpByDay: Record<string, number>, today: string): { count: number; todayDone: boolean; skipDays: string[] }`:
  - Counts back from yesterday (plus today if done).
  - A day below goal is forgiven as a skip day only if no other day in the same ISO week was forgiven. Otherwise the streak stops there.
  - A forgiven day doesn't add to the count.
- `interface Settings { name: string; helper: 'always'|'tap'|'off'; speed: 'n'|'s'; sfx: boolean; speaking: boolean }`. Defaults: `''`, `'always'`, `'n'`, `true`, `true`.
- `interface Flag { wrong?: boolean; soundsOff?: boolean; note?: string }`
- `interface Progress { version: 1; lessonsDone: Record<string,string>; dialoguesDone: Record<string,string>; cards: Record<string, Card>; xpByDay: Record<string, number>; settings: Settings; flags: Record<string, Flag> }`
- `STORAGE_KEY = 'lamma.v1'`
- `defaultProgress(): Progress`
- `loadProgress(s: Storage): Progress` never throws. It merges known fields over the defaults.
- `saveProgress(s: Storage, p: Progress): void`
- `exportProgress(p: Progress): string`
- `importProgress(json: string): Progress | { error: string }`
- `addXp(p: Progress, xp: number, today: string): Progress`
- **Game layer:**
  - `lessonXp(r: { mistakes: number; bestRun: number }): { total: number; base: number; perfect: number; runs: number }`, where base = 20, perfect = 5 if `mistakes === 0`, runs = `2 * floor(bestRun / 5)`.
  - `LEVELS: { xp: number; title: string; titleAr: string }[]`, 10 levels with thresholds `[0, 60, 150, 300, 500, 800, 1200, 1700, 2300, 3000]` and family-themed titles (Guest/ضيفة … through to One of the family/من العيلة and beyond).
  - `level(totalXp: number): { n: number; title: string; titleAr: string; into: number; span: number }`. Levels are 1-based. `into` is the XP past this level's threshold; `span` is the XP to the next level (0 at max).
  - `totalXp(p: Progress): number`, the sum of `xpByDay`.
  - `unitStars(unit: Unit, p: Progress): 0|1|2|3`:
    - 1 = all lessons done
    - 2 = also `dialoguesDone[unit.dialogue.id]`
    - 3 = also every phrase of the unit has a card with `box >= 3`
    - a unit without a dialogue goes straight from 1 to the box check

- [ ] **Step 1: Write the failing tests:**

```ts
test('localDay uses local calendar day', () => {
  // run file with TZ=America/Edmonton (set in vitest config env for this file via process.env.TZ before Date use)
  expect(localDay(new Date('2026-12-15T02:30:00Z'))).toBe('2026-12-14'); // 7:30 pm Mountain
});
test('grade: right moves up a box, wrong resets to box 1 due tomorrow', ...);
test('dueIds returns only due cards, oldest first', ...);
test('streak: 3 done days + today done = 4', ...);
test('streak: one missed day in a week is forgiven and listed in skipDays', ...);
test('streak: second missed day in the same ISO week ends the streak', ...);
test('streak: today not yet done does not break it', ...);
test('loadProgress: garbage, wrong version, or missing settings → defaults merged, no throw', () => {
  for (const raw of ['{', '"x"', '{"version":7}', '{"version":1,"cards":{}}']) { /* fake Storage */ expect(loadProgress(fake(raw)).settings.helper).toBe('always'); }
});
test('importProgress rejects non-JSON and wrong shape with an error message', ...);
test('export → import round-trips', ...);
test('lessonXp: 0 mistakes + run 12 → 20+5+4 = 29; 2 mistakes + run 4 → 20', ...);
test('level: 0 → 1 Guest; 59 → 1; 60 → 2 with into 0, span 90; 3000+ → 10 with span 0', ...);
test('unitStars: none done 0; all lessons 1; + dialogue 2; + every phrase box>=3 → 3; one phrase box 2 → 2', ...);
```

- [ ] **Step 2:** Run `TZ=America/Edmonton npx vitest run src/domain`. Expected: FAIL.
- [ ] **Step 3:** Implement the four modules. Use local `Date` getters only. Do day math by building dates at local noon, so DST changes can't shift the day.
- [ ] **Step 4:** Run `TZ=America/Edmonton npx vitest run src/domain`. Expected: PASS. Make `npm test` set `TZ=America/Edmonton`.
- [ ] **Step 5:** Commit `feat: dates, Leitner review, streak with weekly skip day, saved progress`.

### Task 3: Practice questions and lesson session

**Files:**
- Create: `src/practice/rng.ts`, `src/practice/questions.ts`, `src/practice/session.ts`
- Test: `src/practice/*.test.ts`. Use the Task 1 fixture, extended to about 8 phrases per lesson if needed.

**Interfaces:**
- Consumes: `Content`, `Lesson`, `Phrase` from Task 1.
- `mulberry32(seed: number): () => number`, `shuffle<T>(a: T[], rand: () => number): T[]`
- The `Q` union:
  - `{kind:'listen'|'read'; phraseId; options: string[] /*English*/; answer: number}`
  - `{kind:'toArabic'; phraseId; options: string[] /*phraseIds*/; answer}`
  - `{kind:'whoTo'; target: WhoToTarget; options: string[] /*phraseIds of one forms group*/; answer}`
  - `{kind:'match'; phraseIds: string[]}` (4–5 ids)
  - `{kind:'build'; phraseId; tiles: string[]; answer: string[]}`
  - `{kind:'reply'; promptId; options: string[] /*phraseIds*/; answer}`
- `interface WhoToTarget { label: string; audience: 'f'|'m'|'pl' }`
- `whoToTargets(c: Content): WhoToTarget[]`:
  - each non-`me` cast member → its gender
  - plus the pairs "Farida and Youssef" and "Hany and Mai" → `pl`
- `buildLessonQuestions(lesson: Lesson, c: Content, knownIds: string[], rand): Q[]`
- `buildReviewQuestions(ids: string[], c: Content, rand): Q[]`, at most 15.
- `tokens(ar: string): string[]` splits on whitespace and strips trailing ؟ ، . ! from each token.
- `checkBuild(q: Extract<Q,{kind:'build'}>, picked: string[]): boolean`
- `class Session`:
  - `constructor(qs: Q[])`
  - `current(): Q | null`
  - `answer(correct: boolean): void`. A wrong answer re-queues that question at the end, once.
  - `done(): boolean`
  - `run(): number` is the current right-in-a-row count, reset by a wrong answer. `bestRun(): number`. `mistakes(): number` counts wrong answers, requeues included.
  - `firstTry(): Record<string, boolean>`, keyed by phraseId. For `match`, each id is true unless that pair was missed. For `whoTo`, the key is the answer's phraseId. For `reply`, it's the correct option's phraseId.

**Rules for `buildLessonQuestions`:**
- Return 8–12 questions.
- Every phrase in the lesson appears in at least one question.
- **Interleaving:** add 1–2 questions on `knownIds[0..1]` (the caller passes due phrases first, then the rest it knows). They count toward the 8–12 and are graded like any phrase.
- `whoTo` only for phrases in a forms group whose members cover the target's audience.
- `reply` only for phrases with `replies`. The options are the correct reply plus 2 distractors.
- `build` only for phrases with ≥2 tokens. The tiles are the answer tokens plus up to 2 distractor tokens drawn from other phrases.
- At most one `match` question, and only if ≥4 phrases are available.
- Distractors are drawn from the same unit first, then from `knownIds`.
- Options are unique, and `answer` indexes the correct one.
- The same seed gives the same questions.

- [ ] **Step 1: Write the failing tests:**

```ts
test('every lesson phrase is covered; 8–12 questions', ...);
test('options unique and answer points at the correct item for every choice kind', ...);
test('whoTo: target Khalto Samia → answer is the to:f form; Farida and Youssef → to:pl', ...);
test('reply questions only for phrases with replies; correct option is in replies', ...);
test('build: checkBuild true for exact token order, false for swapped tokens; ignores ؟', ...);
test('same seed → identical questions', ...);
test('interleaving: with knownIds [a,b,c], questions include a and b but not c; with [] none from outside the lesson', ...);
test('Session run/bestRun/mistakes: R R W R → run 1, bestRun 2, mistakes 1', ...);
test('Session: wrong answer requeues once; firstTry records false; done after requeue answered', ...);
test('buildReviewQuestions caps at 15 and uses only given ids', ...);
```

- [ ] **Step 2:** Run `npm test -- src/practice`. Expected: FAIL.
- [ ] **Step 3:** Implement. Pick question kinds per phrase in rotation (listen, read, toArabic, build), then add whoTo/reply/match where eligible, then shuffle with `rand`.
- [ ] **Step 4:** Run `npm test -- src/practice`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: question builders and lesson session`.

### Task 4: Audio pipeline (Mac) and player (phone)

**Files:**
- Create: `scripts/make_audio.py`, `scripts/test_make_audio.py`, `src/audio/clips.ts`, `src/audio/player.ts`
- Test: `src/audio/player.test.ts`, `scripts/test_make_audio.py`

**Interfaces:**
- **Python:**
  - `plan_clips(content_dir: Path) -> list[Clip]`, where `Clip = (clip_id, text, voice)`:
    - `text` = `voiceText` or `ar`
    - `voice` = the cast's `voice` for the phrase's `by` (default `me`) or the line's `speaker`
  - `run(content_dir, out_dir, synth, speeds={'n':0.9,'s':0.7}, retries=3) -> Report`:
    - writes `out_dir/<clip_id>.<speed>.mp3`
    - updates `out_dir/manifest.json` with `{clip_id: {speed: sha1(text|voice|speed)}}`
    - skips clips whose hash is unchanged and whose file exists
    - deletes MP3s that are no longer planned
    - `Report` has `made`, `skipped`, `removed` and `failed` lists
  - CLI: `python scripts/make_audio.py [--dry-run]`. It loads VoiceTut once, uses `synth = lambda text, voice, speed: wav ndarray`, and writes MP3 via `soundfile.write(path, wav, sr, format='MP3')`. It exits non-zero if anything failed.
- **JS:**
  - `clipUrl(clipId: string, speed: 'n'|'s'): string` returns `` `${import.meta.env.BASE_URL}audio/${clipId}.${speed}.mp3` ``
  - `phraseClip(id) = 'p/'+id`
  - `lineClip(dlgId, lineId) = 'd/'+dlgId+'/'+lineId`
  - `play(clipId: string, speed: 'n'|'s'): Promise<boolean>` stops any current clip. It resolves `false` on load or play rejection and never throws.

- [ ] **Step 1:** In the voicetut venv, run `~/.virtualenvs/voicetut/bin/pip install pytest` (pyyaml is already present). Check that MP3 writing works: `~/.virtualenvs/voicetut/bin/python -c "import soundfile as sf, numpy as np; sf.write('/tmp/x.mp3', np.zeros(16000, 'float32'), 16000, format='MP3'); print('ok')"`. Expected: `ok`. If it fails, `brew install ffmpeg` and encode through it instead.
- [ ] **Step 2: Write the failing tests.** Python (with a fake `synth`) and JS:

```python
def test_plan_uses_voiceText_and_cast_voice(tmp_content): ...
def test_run_makes_two_speeds_then_skips_unchanged(tmp_content, tmp_path): ...
def test_changed_text_regenerates_only_that_clip(...): ...
def test_removed_phrase_deletes_its_files(...): ...
def test_failing_synth_retries_then_reports_failed(...): ...
```
```ts
test('clipUrl includes base /lamma/', () => expect(clipUrl('p/u1-x','s')).toBe('/lamma/audio/p/u1-x.s.mp3'));
test('play resolves false when HTMLAudioElement.play rejects', async () => { /* stub Audio */ expect(await play('p/x','n')).toBe(false); });
```

- [ ] **Step 3:** Run `~/.virtualenvs/voicetut/bin/python -m pytest scripts -q` and `npm test -- src/audio`. Expected: FAIL.
- [ ] **Step 4:** Implement both. The CLI prints progress as `[12/170] p/u1-ezzayek n`.
- [ ] **Step 5:** Run both test commands. Expected: PASS.
- [ ] **Step 6:** Commit `feat: audio pipeline (VoiceTut → MP3) and safe player`.

### Task 5: Units 1–2 content and their audio

**Files:**
- Create: `content/cast.yaml`, `content/units/u1.yaml`, `content/units/u2.yaml`, `src/content/index.ts`, `public/audio/**`
- Test: `src/content/real.test.ts`

**Interfaces:**
- Consumes: `buildContent` and `validateContent` (Task 1), `plan_clips`/CLI (Task 4).
- `src/content/index.ts` exports `content: Content`, built from `import.meta.glob('/content/**/*.yaml', { query: '?raw', import: 'default', eager: true })`.

**Cast voices** (VoiceTut speakers, adjustable after listening):

| Character | Voice |
|---|---|
| me | Yasmin |
| tata | Hanan |
| samia (name "Khalto Samia") | Mariam |
| mai | Sarah |
| dina | Rana |
| salma | Yara |
| hany | Mohammed |
| karim | Hassan |
| farida | Hadeer |
| youssef | Ali |

**Unit 1, "The greeting round"** (spec 7.3):
1. Arriving: ezzayek/ezzayak/ezzayoko, 3amla eh / 3amel eh / 3amleen eh, el-7amdulillah, ana kwayesa, ahlan / ahlan wa sahlan.
2. The welcome: nawwarti → da nourek / nourak; wa7ashtini (to f/m/pl) and its reply; eh el-akhbar? → kollo tamam.
3. Asking after people: "w Tata 3amla eh?", "w el-awlad?", "kollohom kwayesin", sallemi/sallem 3ala…
4. Leaving: lazem amshi, ma3a s-salama → allah ysallemek/ki, tesba7i/tesba7 3ala kheir → w enti/enta men ahlo, shokran 3ala kol 7aga.

Dialogue: arriving at Tata's for lunch. Tata, Hany and Farida; 10–14 lines; at least 3 learner lines, each with 2 wrong options; 3–4 questions.

**Unit 2, "The family"**:
1. Who's who: mama, baba, akh, okht, khalto, 3ammo, teta, gedo, ibn/bint khala, mrat akh (sister-in-law).
2. My/your/her: akhuya, akhook, akhooki, akhooha; ommi, ommak, ommek, ommaha (and the same pattern with other family words).
3. Asking about family: 3andek/3andak ekhwat?, meen da / di?, da Hany akhuh, ismaha eh?
4. Describing people: kbir/kbira, soghayar/soghayara, 7elw/7elwa, shabah…, by-yeshtaghal / betheshtaghal eh?

Dialogue: looking at family photos with Khalto Samia. Same requirements as Unit 1.

Each lesson has 6–9 phrases. Every phrase that differs by audience has its full forms group (f/m/pl, or the ones that exist). Each unit's glossary covers every word in its multi-word phrases and dialogue lines.

- [ ] **Step 1: Write the failing test** `real.test.ts`:

```ts
test('real content validates', () => expect(validateContent(content)).toEqual([]));
test('units 1–2: 4 lessons each, 6–9 phrases per lesson', ...);
test('each unit has a dialogue: 10–14 lines, ≥3 me-lines with 2 wrong options, 3–4 questions', ...);
test('every multi-word phrase/line word is in the glossary (normalizeArabic)', ...);
test('privacy: no file under content/ contains a name outside the made-up cast list', () => {
  // the allowed-names list is the cast + Arabic common nouns; a denylist of real names is NOT stored in the repo.
  // check instead: every capitalised Latin word in tr/en fields is in {cast names, Tata, Khalto, Allah, Ramadan, Eid, English sentence-initial words}
});
test('every phrase and line has both audio files on disk', () => { /* fs check of public/audio/<clip>.{n,s}.mp3 via validateContent(content, clipIndexFromDisk) */ });
```

- [ ] **Step 2:** Run `npm test -- src/content/real`. Expected: FAIL.
- [ ] **Step 3:** Write `cast.yaml`, `u1.yaml` and `u2.yaml`, following the topics above and the Global Constraints.
- [ ] **Step 4:** Run `npm test -- src/content/real`. Expected: only the audio test fails.
- [ ] **Step 5:** Run `~/.virtualenvs/voicetut/bin/python scripts/make_audio.py` in the background. Expected: about 170–220 clips at about 5 seconds each, exit 0, `failed: []`.
- [ ] **Step 6:** Run `npm test`. Expected: all PASS. Send 4 sample clips (one per voice used) to her partner.
- [ ] **Step 7:** Commit `content: units 1–2 with dialogues and audio`.

### Task 6: App shell: progress state, router, home, settings

**Files:**
- Create: `src/state.ts`, `src/app.tsx`, `src/ui/Home.tsx`, `src/ui/TeaGlass.tsx`, `src/ui/Settings.tsx`, `src/styles.css`
- Modify: `src/main.tsx`
- Test: `src/ui/Home.test.tsx`, `src/ui/Settings.test.tsx`

**Interfaces:**
- `useProgress(): [Progress, (update: (p: Progress) => Progress) => void]`. It saves on every update.
- **Routes** (hash):
  - `#/` home
  - `#/lesson/:lessonId`
  - `#/review`
  - `#/dialogue/:unitN`
  - `#/settings`
  - `#/check`
- **`nextLesson(c: Content, p: Progress): Lesson | null`** returns the first lesson not in `lessonsDone`, in unit order.
- **Home:**
  - title "لمّة Lamma", plus "Ahlan, {name}" if a name is set
  - the tea glass filled to `min(xpToday / GOAL_XP, 1)`, with the streak count
  - the level: number, Arabic and English title, and a bar for `into/span`
  - 0–3 stars per unit from `unitStars`
  - Continue (next lesson)
  - Review · N due
  - the unit list, with a dot per lesson and the dialogue
  - Settings link
- **Settings:** the `Settings` fields. Plus:
  - export, which downloads `lamma-backup-YYYY-MM-DD.json`
  - import, via a file input with the error shown inline
  - Content check link
  - reset, which asks for confirmation
- **Style:**
  - original and warm: a sand/terracotta palette, light and dark via `prefers-color-scheme`
  - Arabic in Noto Naskh Arabic, Latin in Nunito, both via @fontsource (bundled, so they work offline)
  - large tap targets, iPhone safe areas

- [ ] **Step 1: Write the failing tests:**

```tsx
test('Home shows Continue for u1l1 on fresh progress and 0 due', ...);
test('Home shows level 2 title when total XP is 60, and 2 stars for a unit with all lessons + dialogue done', ...);
test('Home shows "Ahlan, Sam" when name set; no name text otherwise', ...);
test('Settings import of bad file shows error and keeps progress', ...);
test('Settings reset requires confirm', ...);
```

- [ ] **Step 2:** Run `npm test -- src/ui`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test`. Expected: PASS. Then run `npm run dev` and look at it in the browser pane at 390×844. The home screen should render with no console errors.
- [ ] **Step 5:** Commit `feat: app shell, home, settings`.

### Task 7: Phrase cards, lessons, review

**Files:**
- Create: `src/ui/Arabic.tsx`, `src/ui/sfx.ts`, `src/ui/PhraseCard.tsx`, `src/ui/Lesson.tsx`, `src/ui/Summary.tsx`, `src/ui/questions/Choice.tsx`, `src/ui/questions/Match.tsx`, `src/ui/questions/Build.tsx`
- Test: `src/ui/Lesson.test.tsx`, `src/ui/Arabic.test.tsx`

**Interfaces:**
- **Consumes:** `buildLessonQuestions`, `buildReviewQuestions`, `Session`, `checkBuild` (Task 3); `play`, `phraseClip` (Task 4); `introduce`, `grade`, `dueIds`, `addXp` and the XP constants (Task 2); `useProgress` (Task 6).
- **`<Arabic text tr? helperMode />`:**
  - renders the text RTL; each word is a button
  - tapping a word shows a popover with the `GlossEntry` (looked up via `normalizeArabic`), or nothing if there's no entry
  - the helper is always visible, shown on tap, or hidden, per the setting
- **`<PhraseCard phrase />`:**
  - shows the Arabic, the helper, the English, and a "to a woman / to a man / to a group / you about yourself" badge
  - shows the whole forms group side by side
  - play and slow buttons
  - a "sounds off" flag (writes `flags['p/'+id].soundsOff`). Stars come in release 2 with the Phrasebook.
  - the play button uses `settings.speed`; slow always plays `s`
- **Lesson flow:**
  - intro cards for the lesson's phrases
  - then the questions:
    - `Choice` handles listen, read, toArabic, whoTo and reply. listen and reply auto-play on show and have a replay button.
    - `Match` and `Build` handle their own kinds.
  - after each answer: green/red feedback with the correct answer and its audio
  - then the `Summary`
- **During a lesson:** a progress bar, and the run counter ("5 in a row!") at 5 and 10. `chime(ok)` plays after each answer. Wrong-answer feedback includes the phrase's `note` when it has one.
- **Celebration summary:** XP counts up as base + perfect + runs from `lessonXp`, plus accuracy (first-try correct / questions) and best run.
- **On finish:**
  - set `lessonsDone[id] = today`
  - for each phrase, `introduce` if new, otherwise `grade` by `firstTry`
  - `addXp(lessonXp({ mistakes, bestRun }).total)`
  - the known list passed to `buildLessonQuestions` is `dueIds(...)` first, then the other ids in `cards`
- **Review (`#/review`):** runs `buildReviewQuestions(dueIds(...))` with no intro cards. It grades each card and adds `REVIEW_XP`. With nothing due it shows "Nothing due — come back tomorrow" and a Home button.
- The seed is `Date.now()`.
- **Sound effects:** `src/ui/sfx.ts` exports `chime(ok: boolean): void`, a short WebAudio tone for right or wrong. It is silent when `settings.sfx` is false and never throws.

- [ ] **Step 1: Write the failing tests:**

```tsx
test('completing u1l1 with no mistakes marks it done, creates a card per phrase due tomorrow, adds 25+ XP', ...);
test('summary shows perfect bonus only when there were no mistakes', ...);
test('a wrong answer shows the correct answer and the question returns at the end', ...);
test('Arabic: tapping a glossary word shows its meaning; unknown word shows nothing', ...);
test('helper mode "tap" hides Latin until tapped; "off" never shows it', ...);
test('review with nothing due shows the empty message', ...);
```

- [ ] **Step 2:** Run `npm test -- src/ui`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test`. Expected: PASS. Then in the browser pane at 390×844, play through lesson u1l1 and confirm all 7 question kinds render, audio plays on tap, and Build tiles read right-to-left.
- [ ] **Step 5:** Commit `feat: phrase cards, lessons, review`.

### Task 8: Unit dialogues

**Files:**
- Create: `src/ui/Dialogue.tsx`
- Test: `src/ui/Dialogue.test.tsx`

**Interfaces:**
- **Consumes:** `Dialogue` (Task 1), `<Arabic>` (Task 7), `play`/`lineClip` (Task 4), `addXp`/`DIALOGUE_XP` (Task 2).
- **Three phases:**
  1. Read and listen: chat bubbles. Learner lines sit on the right, the family on the left with the speaker's name. Each line has play/slow and tap-word. A "Play all" button plays the lines in order.
  2. Questions: the `DialogueQuestion`s as multiple choice.
  3. Your turn: replay from the top. At each `me` line, three options appear (the real line plus 2 `wrong`, shuffled). Picking one shows right/wrong, then the real line plays and the dialogue continues.
- **On finish:** `dialoguesDone[dlg.id] = today`, plus `DIALOGUE_XP`.

- [ ] **Step 1: Write the failing tests:**

```tsx
test('phase 1 lists every line with the speaker name for non-me lines', ...);
test('your-turn offers exactly 3 options at each me line and continues after a pick', ...);
test('finishing marks dialogue done and adds 15 XP', ...);
```

- [ ] **Step 2:** Run `npm test -- src/ui/Dialogue`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test`. Expected: PASS. Then check the Unit 1 dialogue in the browser pane.
- [ ] **Step 5:** Commit `feat: unit dialogues with your-turn replay`.

### Task 9: Content check and flags

**Files:**
- Create: `src/ui/ContentCheck.tsx`, `src/ui/notes.ts`
- Test: `src/ui/notes.test.ts`, `src/ui/ContentCheck.test.tsx`

**Interfaces:**
- **Consumes:** `content`, `useProgress`, `play`.
- **Flag keys are clip ids:** `p/<phraseId>` and `d/<dialogueId>/<lineId>`.
- **`notesText(c: Content, flags: Record<string, Flag>): string`** produces plain text grouped by unit. One line per flagged item:

  `u1-ezzayek | إزيك؟ | ezzayek? | ARABIC WRONG, SOUNDS OFF | note: …`

  Dialogue lines use `u1-dlg/l03`. With no flags it returns `No flags.`
- **Screen:**
  - every unit's phrases and dialogue lines, each with play, slow, "Arabic is wrong" toggle, "sounds off" toggle and a note field
  - a "Copy my notes" button that uses `navigator.clipboard.writeText(notesText(...))`
  - when the clipboard fails, a textarea fallback with the text selected

- [ ] **Step 1: Write the failing tests:**

```ts
test('notesText lists flagged phrase and dialogue line in the exact format, grouped by unit', ...);
test('notesText with no flags → "No flags."', ...);
```
```tsx
test('toggling "sounds off" writes flags["p/<id>"].soundsOff', ...);
```

- [ ] **Step 2:** Run `npm test -- src/ui/notes src/ui/ContentCheck`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: content check with flags and copyable notes`.

### Task 10: Offline install, icons, deploy

**Files:**
- Create: `public/icon.svg`, `pwa-assets.config.ts`, `.github/workflows/deploy.yml`, `src/pwa.test.ts`
- Modify: `vite.config.ts`, `index.html`

**Interfaces:**
- **`vite-plugin-pwa`:**
  - `registerType: 'autoUpdate'`
  - manifest: name `Lamma`, short_name `Lamma`, `start_url: '/lamma/'`, `scope: '/lamma/'`, `display: 'standalone'`, theme and background colours from `styles.css`
  - workbox `globPatterns: ['**/*.{js,css,html,svg,png,woff2,mp3,json}']`, `maximumFileSizeToCacheInBytes: 5_000_000`
- **Icon:** an original tea glass + "لمّة" SVG. @vite-pwa/assets-generator makes the PNGs and the apple-touch-icon. `index.html` gets `apple-mobile-web-app-capable` and the `apple-touch-icon` link.
- **Workflow:** on push to `main`, Node 24, then `npm ci && npm test && npm run build`, then upload `dist` and deploy with `actions/deploy-pages`.

- [ ] **Step 1: Write the failing test** `src/pwa.test.ts`. It runs after `npm run build` (script `test:build`). It reads `dist/sw.js` and asserts that every `p/` and `d/` clip from `content` at both speeds appears in the precache list, along with the `index.html` and font files.
- [ ] **Step 2:** Run `npm run build && npm run test:build`. Expected: FAIL (no service worker).
- [ ] **Step 3:** Add the PWA config, icons, meta tags and workflow.
- [ ] **Step 4:** Run `npm run build && npm run test:build`. Expected: PASS.
- [ ] **Step 5:** Run `npm run preview` and look in the browser pane at 390×844. The manifest should load, the service worker should be active, and after switching offline in devtools JS, a lesson should still play its audio.
- [ ] **Step 6:** Run the privacy check before publishing: `git log -p | grep -iE "<each real name, typed at the prompt, not saved>"`. Expected: no output. Then commit `feat: offline install and Pages deploy`.
- [ ] **Step 7:** Publish:
  - `gh repo create i-am-m-e/lamma --public --source . --push`
  - `gh api -X POST repos/i-am-m-e/lamma/pages -f build_type=workflow`
  - Wait for the workflow (`gh run watch`).

  Expected: `https://i-am-m-e.github.io/lamma/` loads in the browser pane at iPhone size, and a lesson plays audio.
- [ ] **Step 8:** Hand over to her partner, with:
  - the link
  - "Add to Home Screen" steps
  - a request to go through Content check for Units 1–2 and paste back "Copy my notes"
  - the note that the learner gets the link only after the fixes
