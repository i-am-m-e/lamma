# Back button

One Back button, in the same place on every page except the four main ones (Today, Lessons, Sufra, Settings). It stays at the
top while a long page scrolls. Lessons, reviews and practice chats keep their X, which asks before leaving.

- **Where it goes:** the page the learner came from, at the same height on that page. If Lamma was opened right there, or the
  page before was a lesson, review or chat (never reopened), or a page under this one, it goes up a level instead (`up` in
  `src/back.ts`).
- **How it knows:** each page's entry in the browser's history keeps the page before it, so Back survives a reload and agrees
  with the phone's own back button. Nothing is saved in progress or sent online.
- **Browsers skip history steps no person made.** Moving between pages in a script, without a real tap, makes Back jump further
  than expected. Test it with real clicks.

## Inside lessons, reviews and practice rounds

An arrow beside the X goes back one step at a time. It isn't there on the first step.

- **Cards** can be done again: "Got it, next" undoes a mistaken "I know this one", and the other way round.
- **Answered questions** come back exactly as they were left (the pick, the right answer, the clip), and can't be answered
  again, so scores and review dates don't change. They stay on the page, hidden, for the visit; after leaving and carrying
  on later, only the cards can be seen again.
- **The question she is on** waits as it was, half-made answer included.
- **Practice chats** have no arrow: earlier messages stay on the screen.
