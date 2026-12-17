# Review redesign: remembering for months, and wanting to come back

Date: 2026-12-17. Status: being built overnight on the branch `review-redesign` (local only), because
her partner asked for the work to keep going while he sleeps; he reads this in the morning and can
change any of it before anything is published. Builds on the main design
(`2026-12-14-lamma-design.md`, sections 7.7 and 7.12), which this replaces where they differ.

## 1. Why

Her partner asked for "a review mechanism that's robust and built on an evidence-based approach that we
gamify". The point of Lamma is that she can talk with the family, so what matters is that she still
knows a phrase months after its lesson, and that reviewing is the daily habit rather than an extra.

She studies **15–30 minutes a day, sometimes more** (her partner's words). Units 3–10 are coming next,
which takes her from about 80 phrases to about 400, so review has to keep working at five times the
size.

## 2. What exists today, and what's wrong with it

Today (`src/domain/srs.ts`, `src/practice/questions.ts`, `src/domain/game.ts`, `src/domain/streak.ts`):

- Six fixed boxes: a phrase comes back after 1, 3, 7, 14, 30, then 60 days. Right moves it up a box;
  wrong sends it back to box 1, due tomorrow. Lesson answers grade phrases she already had.
- Review runs up to 15 due phrases, one question each, the question kind rotating by position.
- A review earns 10 XP, a lesson 20 (+5 perfect, +2 per 5-in-a-row), a dialogue 15. The tea glass
  fills at 20 XP, and a day with 20 XP counts for the streak (one free skip day a week). Ten levels,
  the last at 3,000 XP. Unit stars: the third when every phrase is in box 3 or higher.

Weak spots:

1. **The game rewards new lessons over review** (20 XP against 10), the opposite of what keeps
   phrases remembered.
2. **One miss wipes a well-known phrase** back to day 1.
3. **Questions don't get harder as she learns**: a phrase known for a month can still get "pick the
   meaning" (recognition) instead of "type it" (production).
4. **A pile after a break**: at 400 phrases, a few missed days leave a discouraging due count, and
   Review stops at 15 with no sense of the rest.
5. **Phrases she keeps missing get no special help.**
6. **Levels run out**: at her pace she would reach the last level long before Unit 10.

## 3. Goals, non-goals, anti-goals

**Goals**

- Each phrase comes back just before she is likely to forget it, aiming for about 9 in 10 remembered.
- A miss lowers a phrase's strength instead of wiping it; a late review she still gets right counts
  for more.
- Questions move from recognising a phrase to producing it as it gets stronger.
- Review is the first thing on Home each day, sized to the day, and worth at least as much XP as a
  lesson.
- She can see her memory: how strong each phrase is, what got stronger today.
- Coming back after a break feels manageable.
- Her current progress carries over with nothing lost, on the phone and on the sync server.

**Non-goals (this project)**

- New units (they come next, on top of this), Listen mode, the full Phrasebook (search, starring),
  Stats, the pronunciation check.
- Reviewing dialogue lines as their own items.
- Training the schedule's parameters on her own answers (possible later, once there are months of
  them).

**Anti-goals** (would make it a failure even if it works)

- Timers, countdowns, leaderboards, lives or hearts: pressure tends to put beginners off.
- Anything that makes her lose earned progress at the switch: stars, level, streak, or phrases
  suddenly all due.
- A wall of due phrases on Home after a break.
- XP that rewards rushing (more XP for more answers regardless of effort).

## 4. Constraints

- **Saved progress stays version 2.** The sync server (`worker/src/save.ts`) rejects unknown versions,
  and a phone still running the old app treats an unknown version as no progress at all. New fields
  are added alongside the old ones; old fields keep working.
- **Old app copies may still be running for a while** (home-screen app before it updates). They
  keep only `box`, `due`, `seen`, `wrong` on each card and drop new fields when they save. The new
  app must accept such cards at any time.
- **Size:** the server takes at most 64 KB per save. A year at 10 units (about 400 phrases, a year of
  daily XP) with the new card fields measures about 55 KB, so new fields must be compact, and
  raising the server's limit is a separate small change before that point (it needs a deploy, which
  waits for her partner's OK).
- No new downloads: the schedule is written into the app.
- Everything stays offline-first and works with the existing sync merge.

## 5. Approaches considered

| Approach | What it is | Trade-off |
|---|---|---|
| **A. Keep the six boxes, fix the weak spots** | Softer misses (drop two boxes), rounds, fairer XP | Least work. But fixed gaps can't tell an easy phrase from a hard one, which matters more at 400 phrases. |
| **B. FSRS** (picked) | The open-source scheduler Anki adopted in 2023, built on published memory research. Each phrase has its own strength and difficulty, and comes back when its chance of being remembered falls to a target. | More work, and a conversion of saved cards. Handles misses, late reviews and hard phrases properly, and gives a real strength to show her. |
| C. A trained model (like Duolingo's half-life regression) | Learns from many learners' data | Needs data Lamma doesn't have. Ruled out. |

Picked: **B**, proposed by Claude; her partner asked for the write-up on that basis.

## 6. The design

### 6.1 The schedule (FSRS)

- Each phrase she has met keeps a **stability** (days until her chance of remembering it falls to
  90%), a **difficulty** (1–10), and its **last review day**. From these comes her chance of
  remembering it on any day.
- **Target: 90% remembered.** A phrase is due on the day its chance drops to 90%. Shortest gap: 1
  day; longest: 365 days. Days are her local calendar days, as everywhere in the app.
- **Ratings come from her answers, never from buttons she has to press:**
  - wrong on the first try that day: *Again*
  - right on the first try: *Good*
  - (*Hard* and *Easy* are not used. Typing that is right but spelled another accepted way counts as
    right.)
- **Only her first answer on a phrase each day counts.** Repeats later the same day (a retry at the
  end of a round, a lesson that mixes it in) don't change the schedule.
- **New phrases:** a lesson introduces them; her first-try answer in that lesson's practice is the
  first rating, so a phrase she got wrong at first starts weaker. Phrases she already had that a
  lesson mixes in are rated as in review (first answer of the day only). The un-graded "practise what
  you missed" drill after a lesson stays un-graded.
- **FSRS-6 with its published default parameters** (the 21 values in the py-fsrs reference
  implementation). FSRS-7 is newer, but its published description has no closed-form interval and no
  reference examples, so FSRS-6 is the safer port. Stability is updated with the difficulty from
  before the answer, then difficulty is updated. Same-day reviews never happen (only the first answer
  of a day counts), so the same-day formula isn't needed.

**Converting today's cards** (on load, for any card without the new fields, including cards written
later by an old app copy):

- stability = the gap of its box (1, 3, 7, 14, 30 or 60 days)
- last review = its due day minus that gap
- difficulty = higher the more of her answers on it were wrong (exact rule: builder's call)
- its due day stays the same, so nothing becomes due early or late at the switch, and no star is
  lost (see 6.6).

### 6.2 Questions get harder as a phrase gets stronger

Four stages by stability, shown to her as 1–4 pips:

| Stage | Stability | Review questions |
|---|---|---|
| Learning | under 3 days | hear it and pick the meaning; read it and pick the meaning |
| Growing | 3–21 days | pick the Arabic for the English; build the sentence; who you'd say it to |
| Strong | 21–90 days | type it (when typing is on); pick the right reply (when the phrase has replies); otherwise build it |
| Mastered | 90+ days | as Strong |

Within a stage the kind still rotates, and falls back to the next easier kind when a phrase can't be
asked that way.

### 6.3 Today's review

- **Today's list:** every phrase due today or earlier, **most likely to be forgotten first**, up to
  **100 answered in Review a day**. The app keeps a count of Review answers per day (only recent days
  need keeping); once 100 are answered, the rest waits and is re-ranked tomorrow, so a pile after a
  break spreads over a few days.
- **Rounds of 20 questions**, one phrase each. A wrong answer comes back at the end of its round
  (as now). Each round is graded and saved when it ends; leaving mid-round loses only that round's
  answers.
- **Between rounds**, a short break screen:

  ```
  ┌──────────────────────────────┐
  │  Round 2 done  ·  +10 XP      │
  │  ●●●●●●○○○○  34 left today    │
  │  Got stronger: 15             │
  │  Now strong: 3                │
  │                               │
  │  [ Keep going ]  [ Done for now ] │
  └──────────────────────────────┘
  ```

- **All clear** when today's list is empty after she has answered at least one phrase in Review
  today: a short celebration and +10 XP, once a day. On a day with nothing due, the card just says
  when the next phrases come back.

### 6.4 Home

Review comes first, then the next lesson:

```
┌──────────────────────────────┐
│ ☕ Level 6 · Speaks Egyptian   │
│ ┌──────────────────────────┐ │
│ │ Today's review            │ │
│ │ 34 phrases · about 8 min  │ │
│ │ [ Start ]                 │ │
│ └──────────────────────────┘ │
│ ┌──────────────────────────┐ │
│ │ Unit 2 · The family       │ │
│ │ Lesson 4 · Asking after…  │ │
│ │ [ Start lesson ]          │ │
│ └──────────────────────────┘ │
│ Unit 1  ★★★  ▰▰▰▰▱ 38/45 strong │
│ Unit 2  ★☆☆  ▰▰▱▱▱ 12/36 strong │
└──────────────────────────────┘
```

- After the review is cleared, its card shows "All clear" and when the next phrases come back.
- When more than 60 are waiting, the lesson card adds a quiet line, "Review first? 80 waiting". It
  never blocks the lesson.

### 6.5 XP, the tea glass and the streak

- **Review:** 1 XP per 2 questions (a full round of 20 earns 10), +2 per 5-in-a-row (as lessons),
  +10 for All clear. She can't make more phrases due, so this doesn't reward rushing. A typical day's
  review (2–3 rounds) earns 30–50 XP, against 20–30 for a lesson.
- **Lessons and dialogues:** unchanged.
- **Streak:** unchanged rule, a day counts at 20 XP. So clearing a small review alone (one round + All
  clear = 20) keeps the streak on a short day. Past days keep counting as they did.
- **The tea glass fills at 40 XP**, today's review plus a lesson on a normal day, with a mark at the
  halfway line meaning "streak safe".
- **Levels** extend past 3,000 XP so the last one lands around the end of Unit 10 at her pace (about
  80 XP a day, so roughly 8,000–10,000 XP); new titles in the same family style (her partner checks
  the Arabic). Her current level never drops.

### 6.6 Strength she can see

- **Pips** (1–4, the stage) next to each phrase in My phrases and on the round summary. A phrase
  that's due shows its pips dimmed until reviewed: the memory "fading" is the thing she keeps fresh.
- **Each unit on Home** shows how many of all its phrases are Strong or Mastered ("12/36 strong");
  phrases she hasn't met yet count as not strong.
- **My phrases:** tapping a unit's strength line opens its phrases with pips, play buttons and a
  "tricky" mark (6.7). Read-only.
- **Round summary:** "Got stronger" and "Now strong" counts.
- **Unit stars:** the third star now means every phrase has a stability of 7 days or more, the same
  bar as box 3 today, so no star moves at the switch.

### 6.7 Tricky phrases

- A phrase she has missed 3 or more times (first-try misses, as the card's `wrong` count already
  keeps) is **tricky** until it reaches Strong.
- When a tricky phrase comes up in review, its teaching card (audio, helper, usage note) shows first,
  then the question, and it comes back once more at the end of the round (the repeat doesn't count).

### 6.8 Achievements

A small set, each unlocked once with a short celebration, listed in a sheet opened from the level
line on Home:

- First week (a 7-day streak) and A month of tea (30 days)
- 50, 150 and 300 phrases Strong
- A unit with every phrase Strong (one per unit)
- Perfect round (20 with no mistakes)
- Welcome back (cleared 50+ phrases after 3+ days away)

Unlocks are saved with their day, so they sync and never disappear.

### 6.10 Food prizes (confirmed: build them, with pictures and motion)

Her partner asked, in his own words, for the prizes to be built in, "ideally with visuals and animations
where appropriate. Don't want purely static". Everything here is derived from progress she already
has, so nothing is ever lost and nothing new is synced. Calls marked *(Claude's call)* are his to
overrule.

- **The sufra (a dish per finished unit).** A unit is finished when every lesson and its chat are
  done. Dishes by unit: 1 ful medames, 2 ta'meya, 3 koshari, 4 molokhia, 5 mahshi, 6 feteer
  meshaltet, 7 fatta, 8 hawawshi, 9 om ali, 10 konafa *(Claude's call: the order)*. The finish that
  completes a unit shows the dish sliding onto a small round table, its name and a Masri line. A
  **Sufra** screen (`#/sufra`) shows the table with every earned dish and an empty place for each
  unit not finished yet; tapping a dish shows its name and line.
- **Sugar cubes and mint (the streak).** Beside the tea glass on Home: one cube for each of the last
  7 days on which she met the 20 XP goal *(Claude's call: a sliding week, so a missed day leaves a
  gap but never takes a cube she earned that week)*. The finish that first makes today's goal drops a
  cube into the glass. The 'First week' achievement puts a sprig of mint in the glass for good.
- **The tea glass moves.** It fills smoothly; on a finish it pours from before to after; steam rises
  once the streak is safe.
- **A breakfast plate per lesson** on My phrases: ful, then an egg, cheese and bread appear as a
  quarter, half, three quarters and all of the lesson's phrases reach Strong; all four is "Full
  breakfast". Drawn in the app's own shapes so each part can appear on its own.
- **Drinks and postcards for achievements.** Drinks: First week shai bel na'na' (mint tea), A month
  of tea ahwa mazbout, 50 strong karkadeh, 150 strong 'asab, 300 strong sahlab, Perfect round
  lamoon bel na'na', Welcome back mango juice. Each unit's "all strong" achievement is a postcard of
  a place in Egypt: 1 a Cairo street corner, 2 the Corniche in Alexandria, 3 a felucca on the Nile,
  then Khan el-Khalili, the Giza pyramids, Aswan, Luxor, Siwa, Port Said, Dahab *(Claude's call)*.
  They live on the Sufra screen under the table, replacing the Achievements sheet; tapping an earned
  one flips it to show its Masri line. New ones flip in on the summary.
- **A short Masri line with each prize** (Arabic, transliteration, English), for example "bel hana wel
  shefa" بالهنا والشفا with a dish. The lines go to her partner to check.
- **Pictures:** dishes, drinks and postcards are illustrations made with the paid Gemini image model
  in one flat style on the app's cream background, stored as small webp files in `public/art/`.
  The table, glass, cubes, mint and breakfast plate are drawn in SVG so they can move.
- **Motion is light** (under a second, nothing loops except steam) and all of it is off under
  reduced motion, as everywhere in the app.
- **Home** gets one row, "Your sufra", with the earned dishes, linking to the Sufra screen; the level
  line also opens it.

### 6.9 Saving and sync

- Each card gains three compact fields: stability and difficulty (one decimal) and last review day,
  alongside `box`, `due`, `seen`, `wrong`. Progress also gains the per-day count of Review answers
  (6.3), recent days only. The app keeps `box` (the nearest old box to the stability)
  and `due` up to date, so an old app copy still reviews sensibly.
- Progress gains a record of unlocked achievements. Still version 2.
- **Merging two copies of a card** (sync, and renamed phrase ids): the one reviewed more recently wins;
  on the same day, the stronger one. A card without the new fields is converted first (6.1).
- A test guards the size: a 10-unit, one-year progress must stay under 60 KB.

## 7. Order of work

1. This review redesign, released on its own, so she is on it before new units arrive.
2. Then Units 3–4 as the first wave of new units (a separate design), on the paid Gemini voices.

## 8. Decided by her partner

- Review should be robust, evidence-based and gamified.
- She studies 15–30 minutes a day, sometimes more.
- Review first, then the units (he asked for this write-up after that order was proposed).

## 9. Claude's calls (her partner can overrule)

- FSRS over tuned boxes, and FSRS-6 over FSRS-7; 90% target; 365-day longest gap; only Again and
  Good ratings.
- The stage thresholds (3, 21, 90 days) and which questions each stage gets.
- 100 a day, rounds of 20, more than 60 waiting before the "Review first?" line.
- XP: 1 per 2 review questions, +10 All clear; the glass at 40 XP; the streak rule unchanged at 20.
- Third star at 7 days' stability; tricky at 3 misses.
- The achievement list.
- The food-prize details marked as Claude's calls in 6.10.
- No timers, leaderboards or lives.

## 10. Left to the builder

- The FSRS version and its exact formulas, ported and checked against the reference examples.
- The difficulty rule when converting old cards.
- Screen layouts, wording and celebrations, within the sketches above and the app's current look.
- The new level thresholds and titles (the Arabic goes to her partner to check).
- How the size test builds its year of progress.

## 11. Risks

- **Size creep:** a long daily-XP history and 400 cards approach the server's 64 KB. Watch it with
  the size test; raise the server limit before it bites.
- **Old app copies** writing box-only cards: covered by converting any card without the new fields,
  but worth a test that a box-only card arriving by sync after the switch is handled.
- **A miss after a long gap** still makes a phrase due tomorrow; that's intended, but a day after a
  break can show many Learning-stage questions. The 100-a-day ceiling bounds it.
