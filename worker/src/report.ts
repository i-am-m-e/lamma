/**
 * POST /v1/report {page, message, details, replyTo?}: passes a problem report to the owner's Google
 * script (worker/google/report-mail.gs), which emails it. The report itself is never stored here.
 * Feedback comes the same way, as {kind: 'feedback', message, details, replyTo?}.
 *   204 sent · 400 · 413 · 429 too many today · 502 {"error":"unsent"} · 503 {"error":"off"} until it is set up
 */
import { isEmail } from '../../src/email';
import type { D1 } from './d1';
import { address, answer, invalid, readJson, waitFor, type Answer } from './http';
import { Limits } from './limits';

export interface ReportEnv {
  DB: D1;
  /** Worker secret: the script's web address. Whoever has it can fill the mailbox, so it is never in the code or the app. */
  REPORT_URL?: string;
}

const TIMEOUT = 10_000;

const text = (v: unknown, most: number): string | null => {
  const s = typeof v === 'string' ? v.trim() : '';
  return s && s.length <= most ? s : null;
};

export async function report(request: Request, env: ReportEnv, now: number): Promise<Answer> {
  if (!env.REPORT_URL) return answer(503, { error: 'off' });

  const limits = new Limits(env.DB);
  const mine = `ip:${address(request)}:report`;
  const wait = Math.max(await limits.wait(mine, now), await limits.wait('reports', now));
  if (wait > 0) return waitFor(wait);

  const body = await readJson(request);
  if (body === 'big') return answer(413);
  const feedback = body?.kind === 'feedback';
  const page = text(body?.page, 200);
  const message = text(body?.message, 2000);
  const details = text(body?.details, 4000);
  if (!body || !message || !details || !(feedback || (page && body.kind === undefined))) return invalid();
  const replyTo = body.replyTo === undefined ? null : text(body.replyTo, 254);
  if (body.replyTo !== undefined && !(replyTo && isEmail(replyTo))) return invalid();

  await limits.count(mine, now, 'report');
  await limits.count('reports', now, 'reports');
  const sent = await pass(env.REPORT_URL, {
    subject: feedback ? 'Lamma feedback' : `Lamma problem: ${page!.replace(/\s+/g, ' ')}`,
    body: `${message}\n\n${replyTo ? `Reply to: ${replyTo}` : 'No reply address was given.'}\n\n${details}`,
    ...(replyTo ? { replyTo } : {}),
  });
  return sent ? answer(204) : answer(502, { error: 'unsent' });
}

/** Google answers 200 with an error page when a script fails, so only the script's own yes counts. */
async function pass(url: string, mail: { subject: string; body: string; replyTo?: string }): Promise<boolean> {
  try {
    const res = await fetch(url, { method: 'POST', body: JSON.stringify(mail), signal: AbortSignal.timeout(TIMEOUT) });
    return res.ok && ((await res.json()) as { sent?: unknown }).sent === true;
  } catch {
    return false;
  }
}
