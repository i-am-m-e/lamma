# Pick up a lesson where you left off — design

**Why:** a lesson keeps everything in memory and saves only at its last question, so leaving partway (or the
phone closing the home-screen app in the background) loses the whole lesson. Lessons get interrupted, so the
owner chose (2026-12-16, "Yes, build option 1") that a lesson carries on from where it stopped.

**Approaches considered**
1. *Pick up where you left off* — keep the lesson's place on the phone as it goes; reopening continues. Chosen.
2. *Keep what's been practised* — on leaving, put practised phrases into Review; the lesson restarts. Smaller,
   but she redoes the start.

**What she sees**
- Opening a lesson she left shows the same card or question she was on, with the progress bar where it was;
  practice answers so far (mistakes, best run, comebacks marked "Again") still count.
- Home's next-lesson button reads **Carry on** instead of **Start lesson** when that lesson has a kept place.
- The leave sheet for a lesson says "You can pick up where you left off." (Reviews keep their warning.)
- The lesson counts as done, and saves online, only when finished, as before.

**Rules** (my calls, from the conversation)
- The place stays on this phone only (localStorage `lamma.lessonPlaces`, one place per lesson); it is not part
  of the progress that is saved online.
- Saved after each "Got it, next" / quick-check Continue and after each practice answer; nothing is kept for a
  lesson left on its first card with nothing answered.
- It holds the lesson's built steps and questions (so resuming shows the same ones), the step reached, and the
  practice round: questions left with comebacks, first-try results, run, best run, mistakes, answers given.
- Cleared when the lesson is finished and by Reset progress.
- Dropped (the lesson starts fresh) if it is malformed or names a phrase the app no longer has.

**Not doing:** carrying a half-done lesson to another phone; a "start over" button; resuming reviews.
