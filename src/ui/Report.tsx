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
  FEEDBACK_ON,
  feedbackMail,
  feedbackText,
  MOST_WORDS,
  pageName,
  REPORT_EVENT,
  reportMail,
  REPORTS_ON,
  reportText,
  sendFeedback,
  sendReport,
  VERSION,
  type Report,
  type Sending,
} from '../report';
import { SYNC_URL } from '../sync/config';
import { useApp } from './ctx';
import { MainButton, SecondButton } from './kit';

const thisDevice = () =>
  deviceName(navigator.userAgent, globalThis.matchMedia?.('(display-mode: standalone)').matches ?? false, innerWidth, innerHeight);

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
        device: thisDevice(),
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
      {report && (
        <MessageSheet
          title="Report a problem"
          ask="What went wrong?"
          also="Also sent: page, words showing, device"
          details={reportText(report)}
          send={(message, replyTo) => sendReport(SYNC_URL, report, message, replyTo)}
          mail={(message) => reportMail(report, message)}
          onClose={() => setReport(null)}
        />
      )}
    </>
  );
}

/** "Share feedback" in Settings: the same box, without the page. */
export function ShareFeedback() {
  const [details, setDetails] = useState<string | null>(null);
  if (!FEEDBACK_ON) return null;
  return (
    <>
      <button type="button" class="btn quiet" onClick={() => setDetails(feedbackText(thisDevice()))}>
        Share feedback
      </button>
      {details && (
        <MessageSheet
          title="Share feedback"
          ask="What would you like to say?"
          also="Also sent: your device and Lamma's version"
          details={details}
          send={(message, replyTo) => sendFeedback(SYNC_URL, details, message, replyTo)}
          mail={(message) => feedbackMail(details, message)}
          onClose={() => setDetails(null)}
        />
      )}
    </>
  );
}

interface MessageProps {
  title: string;
  ask: string;
  /** What `details` holds, in a few words. */
  also: string;
  details: string;
  send: (message: string, replyTo: string) => Promise<Sending>;
  /** Her own email, filled in. */
  mail: (message: string) => string;
  onClose: () => void;
}

/** A box to write to the person who runs Lamma. If it can't be sent, what she wrote stays. */
function MessageSheet({ title, ask, also, details, send: sendIt, mail, onClose }: MessageProps) {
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
    setState(SYNC_URL ? await sendIt(message, replyTo) : 'unsent');
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText([message, details].filter(Boolean).join('\n\n'));
      setCopied('yes');
    } catch {
      setCopied('failed');
    }
  }

  return (
    <div class="sheet-backdrop">
      <div class="sheet report" role="dialog" aria-labelledby="report-title" aria-modal="true">
        <h2 id="report-title">{title}</h2>
        {state === 'sent' ? (
          <>
            <p role="status">Thank you! It's been sent.</p>
            <MainButton label="Done" onClick={onClose} />
          </>
        ) : (
          <>
            <div class="field">
              <label for="report-words">{ask}</label>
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
              <summary>{also}</summary>
              <pre>{details}</pre>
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
            <SecondButton label="Use my own email instead" href={mail(message)} />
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
