# Typing practice: design

Short design, approved in chat on 15 Dec 2026 ("both for sure, finding the letters and spelling them out").

## Why

The learner has been practising typing on the iPhone Arabic keyboard. Lamma should give her that practice with
the phrases she is learning, and mark her answer the way a teacher's red pen would: what she got right, and
what to change.

## What she sees

- A new practice question, **Type it**, in two levels:
  - **Copy it:** the Arabic is shown (with Latin letters if her helper setting says so) and she types it.
    This practises finding the letters.
  - **From memory:** she sees the English and can play the audio; she types the Arabic. This practises
    spelling.
- She types with her own Arabic keyboard. A web page cannot switch keyboards, so if she types Latin letters the
  question says to switch with the globe key (and where to add the keyboard), and Check waits.
- After Check, her answer is marked letter by letter: right letters in green, wrong or extra letters in red
  (extra ones struck through), and a short "To fix" line: "ح, not ه · add ي · drop ا". The usual answer
  sheet then shows the correct Arabic, as for every other question.
- Forgiving where Egyptians themselves write it either way: vowel marks, punctuation, extra spaces, أ/إ/آ/ا,
  ى/ي, and ة/ه at the end of a word. These count as right, with a note giving the usual spelling.
- A setting, **Typing questions** (on by default), turns them off for times she can't type.

## Builder's calls

- One question kind `type` with `show: boolean` (true = copy it).
- Lessons: one copy-it question on one of the lesson's phrases; the first earlier phrase mixed into the lesson
  is asked from memory by typing (when it has 3 words or fewer). Both go in with the other must-keep questions,
  so the 12-question cap never drops them.
- Reviews (and "practise the ones I missed"): typing from memory joins the kinds a review rotates through,
  for phrases of 3 words or fewer.
- A wrong typing answer is a wrong answer like any other: it comes back once at the end of the round.
- Colouring single letters inside a joined Arabic word can break the joins; the marked answer puts an invisible
  zero-width joiner on both sides of a colour change wherever the two letters really join. To be checked on
  an iPhone.
- iPhone word suggestions cannot be fully hidden from a web page; the box turns off autocorrect,
  autocapitalisation and spellcheck.
- No new dependencies. The checker is a small edit-distance alignment in `src/practice/typing.ts`.

## Not now

- A separate typing-only mode, and per-letter keyboard drills. Easy to add later on top of the checker.
