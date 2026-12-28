# Report a problem

For the first outside testers: a way to say "this looks or sounds wrong" from the page where it happened.

- **Where:** a small flag in the top bar of lessons, reviews and chats, and a quiet button at the end of every other page.
  Brief prize screens have none.
- **What it does:** opens a box that says what will be filled in, then the person's own email app (`mailto:`). Nothing goes
  through Lamma's server and nothing is stored. "Copy the details instead" is for people with no email app set up.
- **What the email holds:** the page and its address, the step in a lesson, up to four words or phrases showing (from
  `data-about` clip ids), the device and browser, and the day and commit of the build. Never the learner's name, username,
  code or progress; page names come from the route, because Home's heading has the name in it.
- **After the trial:** set `REPORTS_ON` to false in `src/report.ts`. The contact address stays in the privacy note.
- **Not done:** sending from inside Lamma. Cloudflare only sends email from a domain of one's own.
