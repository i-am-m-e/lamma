/**
 * Guess limits, counted exactly in D1's attempts table.
 * - signin / reset (per username): 5 wrong tries free, then waits from 1 minute, doubling, up to
 *   1 hour (signin) or 1 day (reset). A success clears it; 30 quiet days forget it.
 * - address (per address): 20 wrong tries an hour. signup (per address): 10 sign-ups a day.
 *   check (per address): 60 username checks an hour, so nobody can fish for who has an account.
 *   report (per address): 10 problem reports a day. reports (everyone): 80 a day, inside Google's 100 emails.
 * Once a day, tidy() deletes the counts that no longer hold anyone up.
 */
import type { D1 } from './d1';

type Windowed = 'address' | 'signup' | 'check' | 'report' | 'reports';
export type Policy = 'signin' | 'reset' | Windowed;

const FREE = 5;
const FIRST_WAIT = 60;
const CAP: Record<'signin' | 'reset', number> = { signin: 3600, reset: 86_400 };
const WINDOW: Record<Windowed, { limit: number; period: number }> = {
  address: { limit: 20, period: 3600 },
  signup: { limit: 10, period: 86_400 },
  check: { limit: 60, period: 3600 },
  report: { limit: 10, period: 86_400 },
  reports: { limit: 80, period: 86_400 },
};
const FORGET = 30 * 86_400;

/** One atomic step: start a new count when the window (or the quiet spell) has passed, else add one. */
const COUNT = `
INSERT INTO attempts (key, failures, window_start, last_at, wait_until) VALUES (?1, 1, ?2, ?2, 0)
ON CONFLICT(key) DO UPDATE SET
  failures     = CASE WHEN ?2 - (CASE WHEN ?4 = 1 THEN window_start ELSE last_at END) >= ?3 THEN 1  ELSE failures + 1 END,
  window_start = CASE WHEN ?2 - (CASE WHEN ?4 = 1 THEN window_start ELSE last_at END) >= ?3 THEN ?2 ELSE window_start END,
  wait_until   = CASE WHEN ?2 - (CASE WHEN ?4 = 1 THEN window_start ELSE last_at END) >= ?3 THEN 0  ELSE wait_until END,
  last_at      = ?2
RETURNING failures, window_start`;

export class Limits {
  constructor(private readonly db: D1) {}

  /** Seconds to wait before the next try; 0 means go ahead. */
  async wait(key: string, nowS: number): Promise<number> {
    const row = await this.db.prepare('SELECT wait_until FROM attempts WHERE key = ?1').bind(key).first<{ wait_until: number }>();
    return row ? Math.max(0, row.wait_until - nowS) : 0;
  }

  /** Counts one wrong try (or, for signup, one sign-up) against the key. */
  async count(key: string, nowS: number, policy: Policy): Promise<void> {
    const windowed = policy !== 'signin' && policy !== 'reset';
    const period = windowed ? WINDOW[policy].period : FORGET;
    const row = await this.db.prepare(COUNT).bind(key, nowS, period, windowed ? 1 : 0).first<{ failures: number; window_start: number }>();
    if (!row) return;
    let until = 0;
    if (windowed) {
      if (row.failures >= WINDOW[policy].limit) until = row.window_start + period;
    } else if (row.failures >= FREE) {
      until = nowS + Math.min(FIRST_WAIT * 2 ** Math.min(row.failures - FREE, 30), CAP[policy]);
    }
    if (until > 0) await this.db.prepare('UPDATE attempts SET wait_until = MAX(wait_until, ?2) WHERE key = ?1').bind(key, until).run();
  }

  async clear(key: string): Promise<void> {
    await this.db.prepare('DELETE FROM attempts WHERE key = ?1').bind(key).run();
  }
}

const DAY = 86_400;

/**
 * Run once a day (see wrangler.toml). Deletes what has done its job: internet addresses a day after
 * their last count (every limit on one has ended by then), usernames after 30 quiet days, and
 * sign-ins not used for a year.
 */
export async function tidy(db: D1, nowS: number): Promise<void> {
  await db.prepare("DELETE FROM attempts WHERE key LIKE 'ip:%' AND last_at < ?1").bind(nowS - DAY).run();
  await db.prepare('DELETE FROM attempts WHERE last_at < ?1').bind(nowS - FORGET).run();
  await db.prepare('DELETE FROM sessions WHERE last_used < ?1').bind(nowS - 365 * DAY).run();
}
