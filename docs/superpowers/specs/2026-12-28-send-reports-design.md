# Sending a problem report from inside Lamma

**Why:** opening an email app is a step too many, and some people have none set up. Follows
[Report a problem](2026-12-27-report-a-problem-design.md).

**What:** the box asks what went wrong, and for an email address only if they'd like a reply. It shows exactly what else goes:
page, words showing, device, version. Never the learner's name, username or sign-in. Send, then a thank-you. If it can't be
sent, what they wrote stays, and goes into their own email or can be copied.

**How:** the app posts to `/v1/report` on Lamma's server, which checks it, counts it (10 a day per internet address, 80 in
all) and passes it to a Google script that emails it. The script's address is a server secret (`REPORT_URL`). Nothing is
stored but the counts. Google answers 200 with an error page when a script fails, so only the script's own yes counts as sent.

**Other ways:** Cloudflare's own email needs a domain name we don't have. A Google Form would leave the app and lose the
details. A mail company would be another account and another place holding people's words.

**Share feedback** (added after): a button in Settings, under About Lamma, opens the same box asking "What would you like to
say?". It sends the words, device and version, never the page, and arrives as "Lamma feedback". The trial's own questions
stay in a separate form, sent by hand, so they are answered once and at the right time.

Setup: [Problem reports by email](../../reports-by-email.md).
