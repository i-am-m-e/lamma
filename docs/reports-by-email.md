# Problem reports by email

"Report a problem" in Lamma sends to Lamma's server, which passes the report to a small script in the Google account made
for Lamma. The script emails it to that account. The server keeps no copy. It allows 10 reports a day from one internet
address and 80 a day in all; Google allows 100 emails a day.

"Share feedback" in Settings goes the same way and arrives as "Lamma feedback". The two share those limits.

If anything on the way fails, the learner keeps what they wrote and can send it from their own email.

## Setting it up (once, on a computer)

**1. Make the script.** Signed in to the Google account made for Lamma, open <https://script.google.com> and choose
**New project**. Delete what is in the editor and paste in all of [report-mail.gs](../worker/google/report-mail.gs). Name it
"Lamma reports" and save.

**2. Let it send email.** Choose **sendTest** in the list of functions at the top, then **Run**. Google asks for permission
to send email as this account. It also warns that the app isn't verified, because it is your own script and Google hasn't
reviewed it; continue past that. A test email should arrive.

**3. Put it online.** **Deploy**, then **New deployment**. Pick **Web app** as the type. Run it as yourself, and give
access to anyone (not only people with a Google account), because Lamma's server doesn't sign in. **Deploy**, then copy the
web app address. It ends in `/exec`.

**4. Give the address to the server.** In the `worker` folder:

    npx wrangler secret put REPORT_URL

Paste the address when it asks. Don't put it anywhere else: whoever has it could fill the mailbox.

## Later

- **Turn it off:** `npx wrangler secret delete REPORT_URL`. The form then offers the learner's own email. To hide the button,
  set `REPORTS_ON` to `false` in `src/report.ts`; for Share feedback, `FEEDBACK_ON`.
- **Change the script:** paste the new version and save, then **Deploy**, **Manage deployments**, edit the one that is there
  and choose a new version, so the address stays the same.
- **If the address gets out:** archive the deployment, make a new one, and do step 4 again.
