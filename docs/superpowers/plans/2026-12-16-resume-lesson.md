# Pick up a lesson where you left off — plan

**Spec:** `docs/superpowers/specs/2026-12-16-resume-lesson-design.md`. Test-first throughout; `npm test` green after each step.

1. **Session snapshot** (`src/practice/session.ts`): `snapshot(): SessionPlace` and `static restore(p: SessionPlace): Session`,
   where `SessionPlace = { queue: Q[]; retry: boolean[]; first: Record<string, boolean>; run: number; best: number; wrong: number }`.
   Test: answer right/wrong, JSON round trip, restore → same `current()`, `remaining()`, `isRetry()`, `run()`, `bestRun()`,
   `mistakes()`, `firstTry()`, and a wrong comeback still isn't queued again.
2. **Place store** (`src/practice/place.ts`): `LessonPlace = { v: 1; steps: Step[]; questions: Q[]; at: number; practice?: PracticePlace }`,
   `PracticePlace = SessionPlace & { count: number; firstWrong: number }`; `loadPlace(storage, lessonId, content)`,
   `savePlace(storage, lessonId, place)`, `clearPlace(storage, lessonId?)` (no id: all). Never throws.
   Tests: round trip; other lesson → null; bad JSON, wrong version, `at` out of range, unknown phrase id → null; a throwing storage is ignored.
3. **Practice** (`src/ui/Practice.tsx`): optional `place` (start from it) and `onPlace` (called after each answer).
4. **Lesson** (`src/ui/Lesson.tsx`): load the place on open; save on each step and answer; clear on finish; lesson leave-sheet text.
   Tests: leave after two cards → reopen (different seed) shows the third card; answer in practice → reopen continues with the
   same next question and counts; finishing clears; mistakes before leaving still cost the perfect bonus.
5. **Home** "Carry on" label; **Settings** Reset progress clears places. Tests for both.
6. Browser check, full tests, build, privacy grep; local commit. Ask the owner before pushing.
