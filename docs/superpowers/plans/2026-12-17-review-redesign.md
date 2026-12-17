# Review Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the six fixed review boxes with an FSRS-6 schedule, make review the first and best-rewarded thing each day, and show her the strength of what she knows.

**Architecture:** A pure FSRS-6 module (`src/domain/fsrs.ts`) feeds the card model (`src/domain/srs.ts`), which keeps the old `box`/`due` fields in step so old app copies and the sync server keep working. A new `src/practice/today.ts` picks today's list; the review screen runs it in rounds. Game rules (XP, glass, levels, badges) stay in `src/domain/`.

**Tech Stack:** Preact + TypeScript + Vite, Vitest (jsdom), `npm test` (TZ=America/Edmonton).

**Spec:** `docs/superpowers/specs/2026-12-17-review-redesign-design.md`

## Global Constraints

- Saved progress stays `version: 2`; all new fields are optional and additive. A box-only card (old app copy) is accepted at any time.
- FSRS-6 default parameters, exactly: `[0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542]`. Target retention 0.9. Intervals rounded, clamped to 1..365 days. No fuzz.
- Ratings: wrong first try = 1 (Again), right = 3 (Good). Only the first answer on a phrase each calendar day changes its schedule.
- Stages by stability: 1 Learning < 3 d ≤ 2 Growing < 21 d ≤ 3 Strong < 90 d ≤ 4 Mastered.
- Today's list: due phrases, lowest retrievability first, at most 100 Review answers a day. Rounds of 20. "Review first?" line when more than 60 wait.
- XP: review `ceil(questions / 2)` per round + 2 per 5-in-a-row + 10 All clear; lessons and dialogues unchanged; streak day at 20 XP (unchanged); glass full at 40 XP.
- Third star: every phrase in the unit has stability ≥ 7 days (equivalently `box >= 3` with box kept in step).
- Tricky: `wrong >= 3` and stage below Strong.
- Saved JSON for a 10-unit, one-year progress stays under 60,000 bytes.
- Only the made-up cast names anywhere. No new dependencies.
- Food prizes (spec 6.10) are NOT built.

## Review Focus

1. A box-only card arriving by sync after the switch: converted, never crashes, never jumps due date.
2. A phrase answered twice in one day (lesson then review, or a tricky repeat): only the first answer counts.
3. Leaving mid-round: earlier rounds stay graded and counted; the left round changes nothing.
4. Coming back after a long break with 300 due: today shows at most 100, ranked by risk.
5. Merge of two copies where one card was reviewed later but is weaker: the later review wins.

---

### Task 1: FSRS-6 core

**Files:** Create `src/domain/fsrs.ts`, `src/domain/fsrs.test.ts`

**Interfaces — Produces:**
- `export const W: readonly number[]` (the 21 defaults), `RETENTION = 0.9`, `MAX_INTERVAL = 365`
- `export type Rating = 1 | 2 | 3 | 4`
- `export interface Memory { s: number; d: number }`
- `retrievability(elapsedDays: number, s: number): number`
- `intervalFor(s: number): number` (whole days, 1..365)
- `initialMemory(g: Rating): Memory`
- `nextMemory(m: Memory, elapsedDays: number, g: Rating): Memory` (stability from the old difficulty, then difficulty)
- `initialDifficulty(g: Rating): number` (clamped; used by Task 2's conversion)

- [ ] **Step 1: Tests**, values from the Python reference of the published formulas (`toBeCloseTo(x, 4)`):
  - `retrievability(5, 5)` = 0.9; `retrievability(10, 5)` = 0.845885
  - `initialMemory(1)` = {s 0.212, d 6.4133}; `initialMemory(3)` = {s 2.3065, d 2.118104}; `intervalFor(2.3065)` = 2
  - from `initialMemory(3)`: Good after 2 → s 10.964332, d 2.111214, interval 11; Good after 11 → s 46.280217, d 2.104331, interval 46; Again after 46 → s 2.93258, d 7.389976, interval 3; Good after 1 → s 4.959883, d 7.377814; Good after 5 → s 12.415327, d 7.365665, interval 12
  - Good after 4 days (2× late) from `initialMemory(3)` → s 16.177263
  - `intervalFor(1000)` = 365; `intervalFor(0.01)` = 1
- [ ] **Step 2:** run, see them fail. **Step 3:** implement. **Step 4:** pass. **Step 5:** commit.

### Task 2: Cards on FSRS, kept compatible

**Files:** Modify `src/domain/srs.ts`, `src/domain/srs.test.ts`, `src/domain/progress.ts`, `src/domain/progress.test.ts`, `src/ui/Lesson.tsx` (gradeCards)

**Interfaces — Consumes:** Task 1. **Produces:**
- `Card { box; due; seen; wrong; s?: number; d?: number; r?: Day }`
- `memoryOf(card: Card): { s: number; d: number; r: Day }` — box-only cards: s = `INTERVALS[box-1]`, r = due − s days, d = `initialDifficulty(3) + (initialDifficulty(1) - initialDifficulty(3)) * wrong / max(seen, 1)`, clamped 1..10
- `introduce(today: Day, correct = true): Card` — FSRS first rating; seen 1, wrong 0/1
- `grade(card: Card, correct: boolean, today: Day): Card` — unchanged card when `memoryOf(card).r === today`; otherwise FSRS step; `due = today + intervalFor(s)`; `box = boxFor(s)`; s and d rounded to 2 decimals
- `boxFor(s: number): number` — largest box whose gap ≤ s, at least 1
- `stageOf(card?: Card): 0 | 1 | 2 | 3 | 4` (0 = not met)
- `isTricky(card?: Card): boolean`
- `dueIds(cards, today)` — due ≤ today, lowest retrievability today first, then id
- `newerCard(a: Card, b: Card): Card` — later `r` wins (via `memoryOf`), same day the higher s
- Progress: `reviewsByDay: Record<Day, number>`, `badges: Record<string, Day>` (defaults `{}`), sanitized; card sanitizer keeps finite `s > 0`, `d` in 1..10, `r` a day
- `gradeCards` in Lesson passes the first-try result to `introduce`

- [ ] Tests (each fails first): conversion of a box-3 card (s 7, r = due − 7, d 2.118 when never wrong); `grade` twice on one day changes nothing the second time; `grade` keeps `box` in step (s 10.96 → box 3); `dueIds` ranks an overdue weak card before a just-due strong one; `introduce(today, false)` gives s 0.212, due tomorrow; progress round-trips s/d/r and the two new records, drops bad values; a progress of 400 FSRS cards + 365 days of XP + 70 lessons + 20 badges + 7 review days serializes under 60,000 bytes; old box-only saves load unchanged.
- [ ] Commit.

### Task 3: Merging and renamed ids

**Files:** Modify `src/sync/merge.ts`, `src/sync/merge.test.ts`, `src/domain/progress.ts` (`migrate`), `src/domain/progress.test.ts`

**Interfaces — Consumes:** `newerCard`. **Produces:** `mergeProgress` uses `newerCard` for cards, `Math.max` for `reviewsByDay`, earlier day for `badges`; `migrate` uses `newerCard`.

- [ ] Tests: a later-reviewed weaker card beats an earlier stronger one; a box-only remote card vs an FSRS local card compares by converted `r`; review counts and badges merge.
- [ ] Commit.

### Task 4: Questions follow strength

**Files:** Modify `src/practice/questions.ts`, `src/practice/questions.test.ts`

**Produces:** `buildReviewQuestions(ids, c, rand, { typing, stageOf?: (id: string) => number })`, one question per id, no cap (rounds cap it). Kinds by stage: 1 → listen, read; 2 → toArabic, build, whoTo; 3–4 → type (typing on), reply (when some phrase's first reply is this phrase; the question is that prompt's reply question), build (then toArabic when typing is off). Rotate within the stage by index; fall back to the easier stages' kinds when none fit. Missing `stageOf` = stage 1 for all.

- [ ] Tests: stage 1 ids only get listen/read; stage 3 ids with typing on get type, reply or build, never listen/read; stage 3 with typing off never type; a stage-3 phrase that is some prompt's first reply can get a reply question whose answer is that phrase; fallback when a phrase can't be built.
- [ ] Commit.

### Task 5: Today's list

**Files:** Create `src/practice/today.ts`, `src/practice/today.test.ts`

**Produces:** `DAILY_LIMIT = 100`, `ROUND_SIZE = 20`, `NUDGE_AT = 60`; `todaysList(c, p, today): string[]` (dueIn ranking, sliced to `DAILY_LIMIT - (p.reviewsByDay[today] ?? 0)`); `waitingCount(c, p, today): number`; `countReviews(p, today, n): Progress` (adds, keeps only the last 7 days); `roundsOf(ids): string[][]`.

- [ ] Tests: 300 due → 100 today, the riskiest first; after 40 answered today → 60; counts prune days older than 7; rounds of 20 with a short last round.
- [ ] Commit.

### Task 6: Review in rounds

**Files:** Modify `src/ui/Lesson.tsx` (ReviewScreen moves to `src/ui/Review.tsx`), `src/domain/game.ts` (`reviewRoundXp(questions, bestRun)`, `ALL_CLEAR_XP = 10`), `src/domain/streak.ts` (`GLASS_XP = 40`); tests in `src/ui/Review.test.tsx`, `src/domain/game.test.ts`

**Produces:** `ReviewScreen` runs `roundsOf(todaysList(...))`, building each round's questions with `stageOf`. Before a round with tricky phrases, their teaching cards (PhraseCard) show first; each tricky phrase is asked again at the end of the round (only the first answer counts). At a round's end: grade its first tries, add `reviewRoundXp` (+ `ALL_CLEAR_XP` when the list is now empty), `countReviews`, then the break screen: round XP, a progress bar of done/left today, "Got stronger" (right first tries), "Now strong" (crossed into stage ≥ 3), Keep going / Done for now. The last round shows "All clear" instead of Keep going. Leaving mid-round: the leave sheet; that round changes nothing.

- [ ] Tests: two rounds of 20 from 30 due (20 + 10); finishing round 1 grades 20 and counts 20; XP `ceil(20/2)` + runs; Done for now leaves round 2 due; finishing the last round adds All clear once; a tricky phrase's card shows before the round; leaving mid-round grades nothing.
- [ ] Commit.

### Task 7: Home, glass and nudge

**Files:** Modify `src/ui/Home.tsx`, `src/ui/TeaGlass.tsx`, `src/ui/Home.test.tsx`, `src/styles.css`

**Produces:** Today's review card above the next-lesson card: "Today's review · N phrases · about M min" (M = max(1, round(N/4))), "All clear · {when the next come back}" after clearing, "Nothing due today" otherwise. NextCard shows "Review first? N waiting" when `waitingCount > NUDGE_AT`. TeaGlass fills to `GLASS_XP` with a mark at `GOAL_XP` (label says when the streak is safe). Each unit head shows "X/N strong" (stage ≥ 3 over all phrase ids in the unit) linking to `#/phrases/{n}`.

- [ ] Tests: review card above lesson; All clear text after a cleared day; nudge only above 60; unit strong count; glass label at 25 XP says the streak is safe and 15 to go.
- [ ] Commit.

### Task 8: My phrases

**Files:** Create `src/ui/Phrases.tsx`, `src/ui/Phrases.test.tsx`, `src/ui/Pips.tsx`; modify `src/app.tsx` (route `phrases`), `src/styles.css`

**Produces:** Route `{ name: 'phrases'; unit: number }` from `#/phrases/{n}`. Lists the unit's teaching items (first phrase of each item): Arabic, English, a play button, `<Pips n={stage} dim={due} />`, a "Tricky" tag. Read-only; back to Home.

- [ ] Tests: route parsing; pips per stage; due dims; tricky tag; unmet phrases show 0 pips.
- [ ] Commit.

### Task 9: Levels and badges

**Files:** Modify `src/domain/game.ts`, `src/domain/game.test.ts`; create `src/domain/badges.ts`, `src/domain/badges.test.ts`, `src/ui/Badges.tsx`; modify `src/ui/Home.tsx` (level line opens the sheet), Review/Lesson/Dialogue finish (award)

**Produces:** LEVELS extended to about 10,000 XP (titles in the same style; Arabic flagged for her partner). `BADGES` list; `earnedBadges(p, today, events: { perfectRound?: boolean; cleared?: number; daysAway?: number }): string[]` (new ids only); `awardBadges(p, today, events): { p: Progress; fresh: string[] }`. Badges: `week`, `month` (streak 7/30), `strong-50/150/300`, `unit-{n}-strong`, `perfect-round`, `welcome-back` (cleared ≥ 50 after ≥ 3 days with no XP). New badges show on the break screen and lesson summary; the sheet lists all, earned with their day.

- [ ] Tests: each badge condition; never awarded twice; existing level never drops for existing XP.
- [ ] Commit.

### Task 10: Whole-branch check

- [ ] `npm test`, `npm run build`, `npm run test:build`; privacy grep of the branch diff and its commits for real names (names passed only in the command, never written to a file) = no hits; browser check of Home → review rounds → My phrases on a mobile viewport with sync off; self-review against the spec.
