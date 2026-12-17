# Review screens, prizes and motion to the design note: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring the food-prizes branch in line with the design note "Lamma review and prizes: design note" (Claude Doc, 17 December 2026; Figma file "Lamma · redesign concepts (Dec 2026)"; Base44 prototype "Lamma prototype: review and prizes", whose `styles.js`, `Art.jsx` and `routes/index.jsx` are the reference implementation).

**Architecture:** Prize rules stay pure functions in `src/domain/prizes.ts` (and badges in `src/domain/badges.ts`), derived from saved progress, so sync and backups need no new fields except one setting. Screens get a prize sequence: after a review round, lesson or chat, the summary is followed by full-screen moments (glass full, new dish, new postcard) with one main button each. Motion follows the note's table through CSS variables and keyframes, all switched off by `prefers-reduced-motion` or the new Settings toggle (a `calm` class on the app root).

**Tech Stack:** Preact + TypeScript + Vite, Vitest (jsdom), plain CSS.

**Spec:** the design note above, with `docs/superpowers/specs/2026-12-17-review-redesign-design.md` section 6.10 for anything the note leaves open. Where they differ, the note wins (the owner's instruction: "Build the review screens, prizes and motion to it").

## Global Constraints

- Colours: keep `src/styles.css`; add tea #c8552c to #e07a45, table rim #c9a15a and top #e9d3a8, gold #e2a23b (added to the palette test).
- Easing: out `cubic-bezier(.22,1,.36,1)`, spring `cubic-bezier(.34,1.56,.64,1)`, in `cubic-bezier(.55,0,1,.45)`. Tea level 1200 ms out; cube fall 700 ms in; dish 650 ms spring; postcard flip 700 ms `cubic-bezier(.4,.2,.2,1)`.
- Nothing loops on question screens. Reduce motion (phone setting or Settings toggle): levels set instantly, items shown without motion, steam static at half opacity, falling cube not shown, rays hidden, flip is an instant swap.
- Prizes are never taken away. Every prize comes with a short Masri line: Arabic first, then transliteration (lowercase, 3 = ع, 7 = ح, 2 = ء, "el-" joined), then meaning.
- No real names anywhere in the repo: the postcard's "To:" line uses the name she typed in Settings; the cast is the made-up family (Tata and the rest).
- Nothing tappable under 44 px; teal is the only action colour.
- Commit locally only. No push, merge or publish.

## Rulings (the note's choices are placeholders for the owner to check)

1. Glass: stays XP-based. Full at GLASS_XP (40), which `streak.ts` already defines as "today's review and a lesson". No new saved field. Cost if wrong: on a day with little due, one lesson alone fills only about half.
2. Sugar cubes: one per day ever with 40+ XP, counted from `xpByDay` (never trimmed), so they are never taken away. The week's sliding count goes.
3. Mint and steam show once the glass is full (note), not after the week badge or at the streak goal.
4. Dishes by unit (note): 1 koshari, 2 ful, 3 ta'meya, 4 molokhia, 5 feteer, 6 basbousa; 7 to 10 placeholders mahshi, hawawshi, fatta, om ali. Konafa goes.
5. Postcards (note): Cairo for 50 phrases learned (new badge `learned-50`: 50 phrases with a review card), Alexandria for 7 days of tea in a row (`week`), Luxor for a whole unit at Strong (new badge `unit-strong`), Aswan for Unit 2's chat (new badge `chat-2`). The other six postcard pictures go.
6. Drinks stay (the owner asked for "special foods/drinks"; the note has none): month ahwa, strong-50 karkadeh, strong-150 'asab, strong-300 sahlab, perfect-round lamoon, welcome-back mango. The shai picture goes: the tea glass is the shai.
7. Breakfast plate (note): one per lesson whose every phrase is Strong, replacing the quarter plates. A toast on the round screen when a round makes one.
8. Tabs (note): Today, Lessons, Sufra, Settings. Today is review first; Lessons holds the next-lesson card, today's phrase and the units; the Review tab folds into Today's tea card.
9. Postcard back says "To: <her name>" from Settings, never a hard-coded name.

## Tasks

### Task 1: Prize rules to the note
Files: `src/domain/prizes.ts`, `src/domain/badges.ts`, tests beside them.
- [ ] Tests first: `dishFor(1..6)` ids koshari, ful, taameya, molokhia, feteer, basbousa; `sugarCubeCount(xpByDay)` counts days at 40+; `glassFull(xp)`; `breakfastPlates(c, p)` lists lessons all Strong; `badgePrize` maps the four postcards and six drinks; `earnedBadges` gives `learned-50` at 50 cards, `unit-strong` when any unit is all Strong, `chat-2` when u2's chat is done; `summaryPrizes` reports `{from, to, full (crossed 40 now), cubes, dish, postcards, drinks, plates (new)}`.
- [ ] Implement, run `npm test -- src/domain`, commit.

### Task 2: Motion tokens and the calm setting
Files: `src/styles.css`, `src/styles.test.ts`, `src/domain/progress.ts` (settings.calm), `src/ui/Settings.tsx`, `src/app.tsx`.
- [ ] Tests first: settings keep `calm` (default false) through load/import; Settings shows a "Reduce motion" switch that saves it; the app root gets the `calm` class.
- [ ] Easing variables and the note's keyframes; `.calm` and `prefers-reduced-motion` rules.

### Task 3: Tea glass, sugar cubes, plate and sufra art as components
Files: `src/ui/TeaGlass.tsx`, `src/ui/Art.tsx` (sugar cubes, sufra table SVG), tests.
- [ ] TeaGlass takes a level (0..1), pours from `from` after a delay, shows mint and steam when full, drops a cube with splash and dissolve when `drop`; label keeps the XP wording.

### Task 4: The round, lesson and chat summaries and the prize sequence
Files: `src/ui/Prizes.tsx`, `src/ui/Summary.tsx`, `src/ui/Review.tsx`, `src/ui/Lesson.tsx`, `src/ui/Dialogue.tsx`, tests.
- [ ] Round complete: "Your glass is filling up", glass pours, three stat tiles count up (reviewed, right first try, stronger), Masri card "shai bel-ne3na3?", Start a lesson / Done for today, plate toast.
- [ ] Glass full: mint, steam, cube drops, cube count pops, "sokkar zeyada!", "Missing a day never takes a cube away."
- [ ] New dish: rays, dish drops in, name and Arabic, one line about it, "bel-hana wel-shefa", Put it on the table (to `#/sufra/arrive/<dish>`).
- [ ] New postcard: arrives tilted, flips on tap to the greeting, "Love, Tata", stamp, "To: <name>"; collection row; Keep it.

### Task 5: The Sufra tab
Files: `src/ui/Sufra.tsx`, tests.
- [ ] Round table (rim, top, bread), ten places, dishes on plates, empty places dashed and numbered; an arriving dish lands with a gold ring; postcards row, plates and cubes tiles, drinks.

### Task 6: Today and the tabs
Files: `src/ui/Home.tsx` (Today), `src/ui/Lessons.tsx`, `src/ui/TabBar.tsx`, `src/app.tsx`, tests.
- [ ] Today: greeting with "Sabah el-kheir!", cube count top right, teal tea card (glass, state, Start review · N / Start a lesson), Your phrases (five-step bars, Strong / Growing / Due today), Your sufra card.

### Task 7: The review question
Files: `src/ui/Practice.tsx`, `src/ui/Review.tsx`, `src/ui/questions/Choice.tsx`, tests.
- [ ] Strength chip in review; feedback sheet heads "Tamam! That's it." / "Not quite." sliding up; the wrong option shakes once.

### Task 8: Checks
- [ ] `npm test`, `npm run build`, `npm run test:build`, privacy grep of the diff and commits, a phone-size browser pass with and without reduced motion.

## Review Focus

- A save from before this branch (no `calm`, old badges): loads, keeps every badge, shows no prize screen for old wins.
- A finish that earns several things at once (glass full, a dish, a postcard, a drink): each shows once, in order, and the last button goes home.
- Leaving a prize screen by the back button or a reload: nothing is lost, since the prizes are saved before the screens show.
- Reduced motion from either source: no animation runs, and every level and item is still shown.
- A unit past 10, or content without Unit 2: no dish or Aswan postcard is promised that cannot be earned.
