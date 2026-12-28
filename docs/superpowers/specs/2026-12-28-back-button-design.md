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
