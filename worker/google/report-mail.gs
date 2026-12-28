/**
 * Lamma's problem reports, by email. This runs in the Google account made for Lamma, not on Lamma's
 * server: the server passes each report here, and this emails it to TO. It can't read any mail.
 * Setting it up: docs/reports-by-email.md.
 */
const TO = 'endless.prairie.skies@gmail.com';

/** Run this once in the editor: Google asks for permission to send email, then a test email arrives. */
function sendTest() {
  MailApp.sendEmail({ to: TO, name: 'Lamma reports', subject: 'Lamma reports: the test worked', body: 'Problem reports from Lamma will arrive like this one.' });
}

/** Called by Lamma's server for each report. */
function doPost(e) {
  let sent = false;
  try {
    const report = JSON.parse(e.postData.contents);
    if (typeof report.subject === 'string' && typeof report.body === 'string') {
      const mail = { to: TO, name: 'Lamma reports', subject: report.subject.slice(0, 200), body: report.body.slice(0, 8000) };
      if (typeof report.replyTo === 'string') mail.replyTo = report.replyTo;
      MailApp.sendEmail(mail);
      sent = true;
    }
  } catch (error) {
    console.error(String(error));
  }
  return ContentService.createTextOutput(JSON.stringify({ sent })).setMimeType(ContentService.MimeType.JSON);
}
