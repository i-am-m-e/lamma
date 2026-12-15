# Lamma 1.1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Clean, slower audio; a first-open welcome and simpler lesson flow; the Figma look across every screen.

**Architecture:**
- The audio script gains explicit clip lengths, takes and a stray-sound check, then remakes all clips.
- The app keeps its domain, practice and offline layers. Screens are restyled around shared components (buttons, play button, lesson header, answer option) and design tokens in `styles.css`.

**Tech Stack:** Preact 11, TypeScript 7, Vite 8, Vitest 5, vite-plugin-pwa; Python 3.15 with VoiceTut/OmniVoice and librosa; lucide-preact; @fontsource Plus Jakarta Sans and Noto Sans Arabic.

**Spec:** `docs/superpowers/specs/2026-12-14-lamma-1.1-design.md`

## Global Constraints

- No real names or hometown in any file, clip or commit; the privacy grep passes them only inside a command.
- No prompt names a relative's role ("your aunt", "your uncle").
- Tests run with `TZ=America/Edmonton`; `npm test`, `npm run build`, `npm run test:build` and the scripts' pytest all pass at the end of every task that touches them.
- Nothing tappable under 44 px; main button 56 px, pinned bottom, one per screen.
- Colours, type and radii from the spec's Look section only; no new colours.
- Nothing is pushed or published without the owner's OK.

## Review Focus

- Saved progress from 1.0 (speed 'n', lesson ids u2l1..u2l4 meaning the old split) loads without crashing and keeps every card.
- A clip whose three takes all fail still ships (cleanest take) and is listed in the report; the app never shows a missing clip.
- Quitting mid-lesson after the confirm loses nothing already saved and saves nothing half-done.
- The second-tap-slow rule doesn't fire across different clips or after 4 s.
- Dialogue: tapping a wrong reply twice, or tapping while a family line is still "typing", never skips or doubles a line.

---

### Task 1: Clean audio takes

**Files:**
- Modify: `scripts/make_audio.py`
- Modify: `scripts/test_make_audio.py`
- Regenerate: `public/audio/**`
- Create: `docs/audio-report.md`

**Interfaces:**
- Produces:
  - `bursts(wav, rate) -> list[tuple[float, float]]`
  - `passes(segments, words: int) -> bool`
  - `trim(wav, rate, segments) -> np.ndarray`
  - `stretch(wav, rate, factor) -> np.ndarray`: WSOLA, pitch kept
  - `Synth = Callable[[str, str, int], tuple[np.ndarray, int]]`, taking (text, voice, seed) and making the natural take; the slow file is `stretch(natural, SLOW)`
  - `run(...)` returns a Report with `.weak: list[str]`, the clips whose takes all failed.
- Clip ids, file names and `manifest.json` keep their format.

- [ ] Step 1. Write the failing tests:
  - `test_one_clean_burst_passes`: a 0.5 s tone between silences gives 1 segment, and `passes(..., words=1)` is True.
  - `test_stray_burst_fails`: tone 0.2–0.65 s plus 0.98–1.15 s gives 2 segments, and `passes` is False for words=1 and words=3.
  - `test_trim_keeps_margins`: 0.1 s of silence stays before the speech and 0.15 s after.
  - `test_takes_retry_until_clean`: a fake synth returns a stray take for seed 1 and a clean one for seed 2; the file written is seed 2's, and the clip is not in report.weak.
  - `test_all_takes_fail_ships_cleanest_and_reports`: every seed is stray; a file is still written and the clip is in report.weak.
  - `test_stretch_keeps_pitch_and_lengthens`: a 220 Hz tone stretched by 0.65 is 1/0.65 as long (±5%) and still peaks at 220 Hz (±2%).
  - `test_slow_file_is_the_stretched_natural_take`.
  - Existing tests are adapted to the 3-argument synth.
- [ ] Step 2. Run `~/.virtualenvs/voicetut/bin/python -m pytest -q` in `scripts/`. Expected: the new tests fail.
- [ ] Step 3. Implement:
  - `bursts` uses librosa.effects.split with top_db 35, merges gaps under 0.18 s and drops blips under 0.04 s.
  - `passes`: no segment shorter than 0.3 s starts more than 0.25 s after the previous one ends; when words == 1, there is exactly one segment.
  - `voicetut_synth` computes `duration = linear_estimate × 1.05 + 0.2` (the engine's estimator with `low_threshold=None`) and seeds torch per take.
  - `stretch` is WSOLA (frame 1024, half overlap, search ±256 samples); SLOW = 0.65.
  - The fingerprint includes the factor and the pipeline version, so every clip is remade once.
- [ ] Step 4. Run pytest. Expected: all pass.
- [ ] Step 5. Remake all clips. Measure with the experiment's measure script. Expected: 0 one-word clips with 2+ bursts, and a slow/natural speech-length ratio of at least 1.5. Write `docs/audio-report.md` listing the weak clips.
- [ ] Step 6. Commit the script, tests, audio, manifest and report.

### Task 2: Content: smaller lessons, shipped ids

**Files:**
- Modify: `content/units/u1.yaml`, `content/units/u2.yaml`
- Create: `content/shipped-ids.txt`, `content/renamed.yaml`
- Modify: `src/content/load.ts`, `src/content/real.test.ts`, `src/domain/progress.ts`, `src/domain/progress.test.ts`

**Interfaces:**
- Produces:
  - `teachingItems(lesson, c): string[][]`: each item is one phrase id, or a forms set in audience order.
  - `content.renamed: Record<string, string>`
  - `migrate(p: Progress, renamed): Progress`

- [ ] Step 1. Write the failing tests in real.test.ts:
  - `every lesson teaches at most 5 cards`
  - `every shipped phrase id still exists or is renamed to one that does`
  - `no forms set is split across lessons`
  - In progress.test.ts: `migrate renames card and flag keys and keeps the newer card on a clash`.
- [ ] Step 2. Run the tests. Expected: the lesson-size test fails (u1 lesson 3 has 7 cards; u2 lessons 1, 3 and 4 have 8–9) and migrate is undefined.
- [ ] Step 3. Implement:
  - Split those lessons, keeping each forms set together and the order unchanged.
  - Write `shipped-ids.txt` from the 1.0 content and an empty `renamed.yaml`.
  - Add `teachingItems` and `migrate`; `loadProgress` applies migrate.
- [ ] Step 4. Run `npm test`. Expected: all pass. Update other tests that count lessons.
- [ ] Step 5. Commit.

### Task 3: Settings, today and the review count

**Files:**
- Modify: `src/domain/progress.ts` (+test), `src/ui/Home.tsx` (+test), `src/ui/Lesson.tsx`, `src/ui/Dialogue.tsx`, `src/audio/player.ts` (+test)

**Interfaces:**
- Produces:
  - Settings gain `checking: boolean` (default false) and `welcomed: boolean`.
  - Progress gains `seen: Record<string, true>`, for one-time hints.
  - The default speed is `'s'`, and a saved 1.0 `'n'` becomes `'s'` once.
  - `dueIn(c, p, today): string[]`
  - `playClip(clipId, speed): Promise<boolean>` with the second-tap rule: the same clip again within 4000 ms plays `'s'`.
- [ ] Step 1. Write the failing tests:
  - `home counts only due cards whose phrase exists`
  - `old saves get slow speed once and keep an explicit later choice`
  - `second tap on the same clip within 4 s plays slow`
  - `a different clip or after 4 s plays the chosen speed`
  - `lesson finished after midnight credits the day it finished` (fake timers move the clock past midnight before finishing)
- [ ] Step 2. Run the tests. Expected: they fail.
- [ ] Step 3. Implement. The finish handlers call `localDay()` themselves.
- [ ] Step 4. Run `npm test`. Expected: green.
- [ ] Step 5. Commit.

### Task 4: Look and shared components

**Files:**
- Modify: `package.json`, `src/main.tsx`, `src/styles.css`, `src/pwa.test.ts`
- Create: `src/ui/kit.tsx` (+test)

**Interfaces:**
- Produces, from `src/ui/kit.tsx`:
  - `MainButton({ label, onClick, disabled, href? })`
  - `SecondButton`
  - `PlayButton({ clip, speed?, size?: 'big'|'small', label? })`, which shows sound bars while its clip plays
  - `SpeedSwitch({ value, onChange })`
  - `LessonHeader({ step, total, onQuit })`
  - `AnswerOption({ selected, state?: 'right'|'wrong'|'dim', onClick, children })`
  - `AudienceTag({ to })`
  - `Icon` re-exports from lucide-preact
- [ ] Step 1. Write the failing tests:
  - `PlayButton shows playing state until the clip ends`
  - `MainButton is disabled and grey until enabled`
  - `AudienceTag uses the same label and class for each audience`
  - `pwa.test`: the precache has the Plus Jakarta Sans and Noto Sans Arabic woff2 files.
- [ ] Step 2. Run the tests. Expected: they fail.
- [ ] Step 3. Implement:
  - Install `lucide-preact`, `@fontsource-variable/plus-jakarta-sans` and `@fontsource-variable/noto-sans-arabic`; remove nunito and naskh.
  - Write the design tokens and component CSS, with reduced motion respected.
- [ ] Step 4. Run `npm test` and `npm run build`. Expected: green.
- [ ] Step 5. Commit.

### Task 5: Welcome, Home, tab bar

**Files:**
- Create: `src/ui/Welcome.tsx` (+test), `src/ui/TabBar.tsx`
- Modify: `src/ui/Home.tsx` (+test), `src/app.tsx`, `src/ui/Settings.tsx` (+test)

- [ ] Step 1. Write the failing tests:
  - `first open shows the welcome and Start opens lesson 1`
  - `welcome shows once`
  - `home shows one continue card with the next lesson and unit progress`
  - `done lessons are ticked and the next is highlighted`
  - `the chat is its own row`
  - `level line hidden until the first lesson is done`
  - `settings hides speaking practice`
  - `checking mode shows the content check link`
- [ ] Step 2. Run the tests. Expected: they fail.
- [ ] Step 3. Implement to the Figma Home screen (node 3:2).
- [ ] Step 4. Run `npm test`. Expected: green.
- [ ] Step 5. Commit.

### Task 6: Lesson flow and questions

**Files:**
- Modify: `src/ui/Lesson.tsx` (+test), `src/ui/PhraseCard.tsx` (+test), `src/ui/Practice.tsx`, `src/ui/questions/*.tsx`, `src/ui/Arabic.tsx` (+test)
- Modify: `src/practice/questions.ts` (+test)

**Interfaces:**
- Produces:
  - `lessonSteps(lesson, c, rand): Step[]`, where Step is `{ kind: 'teach'; ids: string[] } | { kind: 'check'; q: Q }`. That is two teaching items, then one quick question on them.
  - `quickCheck(ids, c, rand): Q | null`, a listen question on one of the ids.
- [ ] Step 1. Write the failing tests:
  - `lesson alternates two cards and one quick question`
  - `a forms set is one card with a woman/man/group switch that plays each form`
  - `no skip button`
  - `X asks to leave once started`
  - `listening hides the Arabic until answered`
  - `check is disabled until an option is picked`
  - `wrong answer panel shows the answer, plays it slowly, keeps the pick visible`
  - `first question of a kind shows its hint once`
  - `sounds off only in checking mode`
- [ ] Step 2. Run the tests. Expected: they fail.
- [ ] Step 3. Implement to Figma nodes 3:79 and 3:118.
- [ ] Step 4. Run `npm test`. Expected: green.
- [ ] Step 5. Commit.

### Task 7: Chat and lesson complete

**Files:**
- Modify: `src/ui/Dialogue.tsx` (+test), `src/ui/Summary.tsx`, `src/ui/Lesson.tsx`

- [ ] Step 1. Write the failing tests:
  - `family lines arrive one at a time and play`
  - `her reply choices sit at the bottom`
  - `a wrong reply says try another and stays marked`
  - `tapping during typing does nothing`
  - `questions follow the chat`
  - `lesson complete shows phrases, percent and chips`
  - `practise the ones I missed runs only those`
- [ ] Step 2. Run the tests. Expected: they fail.
- [ ] Step 3. Implement to Figma nodes 3:156 and 3:211.
- [ ] Step 4. Run `npm test`. Expected: green.
- [ ] Step 5. Commit.

### Task 8: Whole check

- [ ] Run `npm test && npm run build && npm run test:build`, then pytest. Expected: all exit 0.
- [ ] At 390×844 in the browser, walk through the welcome, a full lesson, the review, a chat, settings and offline mode. Expected: no console errors, and each screen matches its Figma frame.
- [ ] Run the privacy grep over the history and the working tree. Expected: no output.
