# Welcome and starting point

**Why:** someone who already knows some Masri should not have to begin at "hello", and every lesson should be
easy to reach. Nothing is locked, so a wrong guess costs one tap.

## What it does

1. **Welcome** (first open): one line on what Lamma is for, an optional name, "Ready to start? Yalla!".
2. **Where would you like to start?** (`#/start`): Start from scratch, Find my starting point, See all the lessons.
3. **What can you already do in Arabic?** (`#/start/check`): one can-do line per live unit, each with a phrase to
   play. The first unit not ticked is suggested. Units she has finished start ticked.
4. **Home** links to the checklist from the All lessons card, since the welcome shows only once.

The starting unit is saved (`settings.startUnit`). The next lesson is the first one not done from that unit on,
then any skipped earlier ones. Ticks are not saved, mark no lesson done and add nothing to review.

## Approaches

- **Can-do checklist (chosen).** Self-ratings agree moderately with tests (r = .47 over 67 studies, Li et al.
  2020), and studies of can-do ratings support them for low-stakes use (Ma et al. 2019; Winke et al. 2022).
- **Listening check.** Closer to a test, as Duolingo and Busuu do, but slower and more than ten units need.
- **"Beginner / intermediate".** Quickest, but too vague to point at a unit about a topic.

## Content

Each unit file has `canDo: { text, phrase }`; the phrase is one of that unit's own, so it is already recorded.
