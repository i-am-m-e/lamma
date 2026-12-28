import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { Flag } from 'lucide-preact';
import type { Route } from '../app';
import { isEmail } from '../email';
import {
  aboutOnScreen,
  askToReport,
  CONTACT,
  describeItem,
  deviceName,
  MOST_WORDS,
  pageName,
  REPORT_EVENT,
  reportMail,
  REPORTS_ON,
  reportText,
  sendReport,
  VERSION,
  type Report,
  type Sending,
} from '../report';
import { SYNC_URL } from '../sync/config';
import { useApp } from './ctx';
import { MainButton, SecondButton } from './kit';

/** The quiet button at the end of every other page, and the box either one opens. */
export function ReportProblem({ route }: { route: Route }) {
  const { content } = useApp();
  const [report, setReport] = useState<Report | null>(null);

  // Before the page is painted, so a tap straight after it changes is heard.
  useLayoutEffect(() => {
    const open = (e: Event) =>
      setReport({
        page: pageName(route, location.hash, content),
        step: (e as CustomEvent<string | undefined>).detail ?? undefined,
        items: aboutOnScreen(document, innerHeight).map((id) => describeItem(id, content)),
        device: deviceName(navigator.userAgent, globalThis.matchMedia?.('(display-mode: standalone)').matches ?? false, innerWidth, innerHeight),
        version: VERSION,
      });
    addEventListener(REPORT_EVENT, open);
    return () => removeEventListener(REPORT_EVENT, open);
  }, [route]);

  if (!REPORTS_ON) return null;
  return (
    <>
      <div class="report-end">
        <button type="button" onClick={() => askToReport()}>
          <Flag aria-hidden="true" />
          Report a problem
        </button>
      </div>
      {report && <ReportSheet report={report} onClose={() => setReport(null)} />}
    </>
  );
}

function ReportSheet({ report, onClose }: { report: Report; onClose: () => void }) {
  const [words, setWords] = useState('');
  const [address, setAddress] = useState('');
  const [state, setState] = useState<'writing' | 'sending' | 'address' | Sending>('writing');
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no');
  const message = words.trim();
  const failed = state === 'unsent' || state === 'wait';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  async function send() {
    if (state === 'sending') return;
    const replyTo = address.trim();
    if (replyTo && !isEmail(replyTo)) return setState('address');
    setState('sending');
    setState(SYNC_URL ? await sendReport(SYNC_URL, report, message, replyTo) : 'unsent');
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText([message, reportText(report)].filter(Boolean).join('\n\n'));
      setCopied('yes');
    } catch {
      setCopied('failed');
    }
  }

  return (
    <div class="sheet-backdrop">
      <div class="sheet report" role="dialog" aria-labelledby="report-title" aria-modal="true">
        <h2 id="report-title">Report a problem</h2>
        {state === 'sent' ? (
          <>
            <p role="status">Thank you! It's been sent.</p>
            <MainButton label="Done" onClick={onClose} />
          </>
        ) : (
          <>
            <div class="field">
              <label for="report-words">What went wrong?</label>
              <textarea
                id="report-words"
                rows={4}
                maxLength={MOST_WORDS}
                value={words}
                onInput={(e) => setWords(e.currentTarget.value)}
              />
            </div>
            <div class="field">
              <label for="report-address">
                Your email <small class="inline">(only if you'd like a reply)</small>
              </label>
              <input
                id="report-address"
                type="email"
                autocomplete="email"
                value={address}
                onInput={(e) => {
                  setAddress(e.currentTarget.value);
                  if (state === 'address') setState('writing');
                }}
              />
            </div>
            <details>
              <summary>Also sent: page, words showing, device</summary>
              <pre>{reportText(report)}</pre>
            </details>
            {state === 'address' && (
              <p class="msg error" role="alert">
                That email address doesn't look right. Fix it, or leave it empty.
              </p>
            )}
            {failed && (
              <p class="msg error" role="alert">
                {state === 'wait'
                  ? 'Lamma has had too many reports today. Please use your own email for this one.'
                  : "That couldn't be sent. What you wrote is still here. Try again, or use your own email."}
              </p>
            )}
            <MainButton label={state === 'sending' ? 'Sending…' : 'Send'} disabled={!message || state === 'sending'} onClick={() => void send()} />
            <SecondButton label="Use my own email instead" href={reportMail(report, message)} />
            {failed && <SecondButton label="Copy it instead" onClick={() => void copy()} />}
            {copied !== 'no' && (
              <p class="report-copied" role="status">
                {copied === 'yes' ? 'Copied. Send it to ' : "That couldn't be copied. Write to "}
                {CONTACT}
              </p>
            )}
            <SecondButton label="Cancel" onClick={onClose} />
          </>
        )}
      </div>
    </div>
  );
}
