import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { Flag } from 'lucide-preact';
import type { Route } from '../app';
import {
  aboutOnScreen,
  askToReport,
  CONTACT,
  describeItem,
  deviceName,
  pageName,
  REPORT_EVENT,
  reportMail,
  REPORTS_ON,
  reportText,
  VERSION,
  type Report,
} from '../report';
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
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(reportText(report));
      setCopied('yes');
    } catch {
      setCopied('failed');
    }
  }

  return (
    <div class="sheet-backdrop">
      <div class="sheet" role="dialog" aria-labelledby="report-title" aria-describedby="report-body" aria-modal="true">
        <h2 id="report-title">Report a problem</h2>
        <p id="report-body">
          This opens your email with the page, the words showing and your device filled in. Add what went wrong. Nothing is sent
          until you press send.
        </p>
        <MainButton label="Open my email" href={reportMail(report)} />
        <SecondButton label="Copy the details instead" onClick={() => void copy()} />
        {copied !== 'no' && (
          <p class="report-copied" role="status">
            {copied === 'yes' ? 'Copied. ' : "That couldn't be copied. "}
            Send what went wrong to {CONTACT}
          </p>
        )}
        <SecondButton label="Cancel" onClick={onClose} />
      </div>
    </div>
  );
}
