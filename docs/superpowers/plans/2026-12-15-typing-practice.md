# Typing practice implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** A "Type it" practice question (copy it / from memory) with letter-by-letter red-pen marking.

**Architecture:** A pure checker (`src/practice/typing.ts`) aligns what she typed with the phrase; the question
builder adds `type` questions when the new `typing` setting is on; a `Type` question view shows the prompt, the
input and the marked answer.

**Tech Stack:** Preact + TypeScript, Vitest + Testing Library. Tests: `npm test`. Build: `npm run build`.

**Spec:** docs/superpowers/specs/2026-12-15-typing-practice-design.md

## Global Constraints

- Made-up names only; nothing about the real family in code, tests or commits.
- Only the spec palette in styles.css (styles.test.ts enforces it).
- Commits authored as i-am-m-e; nothing pushed without the owner's OK.

## Review Focus

- Latin letters typed by mistake: Check waits and the keyboard hint shows; never counted wrong.
- Empty or spaces-only input: Check stays disabled.
- Phrases whose answer has punctuation or vowel marks (إزيِّك؟): typing إزيك counts as right.
- A missing or extra space between words is marked, not silently accepted.
- Old saves without `settings.typing` load with typing on.

### Task 1: The checker

**Files:** Create `src/practice/typing.ts`, `src/practice/typing.test.ts`.

**Interfaces:** `checkTyping(typed: string, target: string): TypingResult` where
`TypingResult = { ok: boolean; exact: boolean; latin: boolean; marks: Mark[]; fixes: string[] }` and
`Mark = { kind: 'ok' | 'near' | 'wrong' | 'missing' | 'extra'; typed?: string; want?: string }`;
`joins(a: string, b: string): boolean` (whether two letters connect in writing).

Tests: exact copy; vowel marks and punctuation ignored; أ/ا, ى/ي, final ة/ه are near (ok, not exact); a wrong
letter, a missing letter, an extra letter and a missing space each give the right mark and fix text
("ح, not ه", "add ي", "drop ا", "add a space"); Latin input sets latin; joins: ب+ا true, ا+ب false, د+ب false.

### Task 2: The setting

**Files:** Modify `src/domain/progress.ts` (+ test), `src/ui/Settings.tsx` (+ test).
`Settings.typing: boolean`, default true; loaded with `pick(s.typing, bool, true)`. A "Typing questions"
switch with one line of help.

### Task 3: Questions

**Files:** Modify `src/practice/questions.ts` (+ test), `src/ui/Lesson.tsx`.
`Q` gains `{ kind: 'type'; phraseId: string; show: boolean }`. `buildLessonQuestions(lesson, c, known, rand,
{ typing = true } = {})` adds one copy-it question and types the first interleaved phrase from memory (≤ 3
words); `buildReviewQuestions(ids, c, rand, { typing = true } = {})` rotates `type` (from memory, ≤ 3 words)
in. With `typing: false` no `type` question appears. Lesson and review screens pass the setting.

### Task 4: The question view

**Files:** Create `src/ui/questions/Type.tsx`; modify `src/ui/Practice.tsx` (QuestionView, HINTS),
`src/styles.css`; tests in `src/ui/Practice.test.tsx`, helper in `src/ui/Lesson.test.tsx`.
Copy it shows the Arabic; from memory shows the English and a play button. The input is RTL Arabic with
autocorrect off; Enter checks. Latin letters show the keyboard hint and disable Check. After Check: the marked
answer (`.pen-ok`, `.pen-bad`, `.pen-extra`), the fix line, and any near-spelling note.

### Task 5: Check in the browser, commit

Run through a lesson at iPhone size, type a right, a near and a wrong answer, and look at the marking.
