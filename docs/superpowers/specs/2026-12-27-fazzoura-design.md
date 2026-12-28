# The daily fazzoura

**Why:** the learner loves trivia, and the family's jokes, songs and films are half of any conversation. Egypt already
has a riddle-a-day tradition, the Ramadan fawazeer.

**What:** after the first lesson, chat or review of the day, one riddle opens. She guesses, reads the short story behind
it, and gets a line of Masri to try on the family. Opened ones stay in a collection at `#/fazzoura`, linked from
Lessons. Today's is at `#/fazzoura/today`, linked from Today and the end screens while it's waiting.

**Rules:** no XP, no score, never in the way of a lesson. One a day, in the order of `content/fazzouras.yaml`. Opening
one saves its day in `progress.fazzouras`, which syncs (the earlier day wins). Every fact has its source in the YAML,
shown with the answer as a "Learn more" link, and a claim that sources disagree on is left out.

**Approaches:** "Did you know?" notes inside lessons (simple, but skipped and no guessing); a separate quiz (needs
remembering to open); a daily riddle (chosen by the owner, 27 Dec 2026). The collection could become a quiz later.

**Not yet:** sound for the lines to try. They get recorded once the wording is approved.

Sound: `scripts/make_audio.py` records each `say` line as `f/<id>`, before the units. The play buttons show once a line is recorded.

Videos: famous songs, plays and films are under copyright, so they play through YouTube's own player, from the owner's
channel (artist, label or broadcaster), and load only on a tap. No song or video file goes in the repo.
