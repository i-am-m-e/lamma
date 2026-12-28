/**
 * Lamma's progress store: a Cloudflare Worker over KV (saved progress) and D1 (accounts). Progress
 * is saved under a progress code (see src/sync/code.ts) or an account (see accounts.ts). No names,
 * no contact details, no logs.
 *
 *   GET /v1/progress/<code>  → 200 {"progress": …, "savedAt": …}, 404, or 410 once the code is retired
 *   PUT /v1/progress/<code>  → 204, or 410 once the code is retired
 *   DELETE /v1/progress/<code>  → 204: the copy is gone, and the code answers 410 from then on
 *   /v1/account/…            → see accounts.ts
 *   POST /v1/report          → see report.ts
 */
import { account, type AccountEnv } from './accounts';
import { tidy } from './limits';
import type { Answer } from './http';
import { report, type ReportEnv } from './report';
import { closed, DELETED, readBody, validSave } from './save';

export type { KV } from './accounts';
export type Env = AccountEnv & ReportEnv;

const ORIGINS = ['https://i-am-m-e.github.io', 'http://localhost:5173', 'http://localhost:5174', 'http://localhost:4173'];
const PATH = /^\/v1\/progress\/([^/]+)$/;
const ACCOUNT = /^\/v1\/account\/(check|signup|signin|reset|signout|delete|progress)$/;
const CODE = /^[a-z]+-[a-z]+-[a-z]+-\d{4}$/;

function headers(origin: string | null): Headers {
  const h = new Headers({ 'cache-control': 'no-store', vary: 'Origin' });
  if (origin && ORIGINS.includes(origin)) {
    h.set('access-control-allow-origin', origin);
    h.set('access-control-allow-methods', 'GET, PUT, POST, DELETE, OPTIONS');
    h.set('access-control-allow-headers', 'content-type, authorization');
    h.set('access-control-max-age', '86400');
  }
  return h;
}

/** Every request gets an answer the app can read, even when Cloudflare refuses the work behind it. */
export async function handle(request: Request, env: Env, nowMs: number): Promise<Response> {
  try {
    return await respond(request, env, nowMs);
  } catch {
    const h = headers(request.headers.get('origin'));
    h.set('content-type', 'application/json');
    return new Response(JSON.stringify({ error: 'busy' }), { status: 503, headers: h });
  }
}

async function respond(request: Request, env: Env, nowMs: number): Promise<Response> {
  const h = headers(request.headers.get('origin'));
  const reply = (status: number, body: string | null = null) => {
    if (body !== null) h.set('content-type', 'application/json');
    return new Response(body, { status, headers: h });
  };
  const path = new URL(request.url).pathname;

  const respondWith = (a: Answer) => {
    const retryAfter = (a.body as { retryAfter?: number } | undefined)?.retryAfter;
    if (retryAfter) h.set('retry-after', String(retryAfter));
    return reply(a.status, a.raw ?? (a.body === undefined ? null : JSON.stringify(a.body)));
  };

  const acct = ACCOUNT.exec(path);
  if (acct) {
    if (request.method === 'OPTIONS') return reply(204);
    return respondWith(await account(acct[1], request, env, Math.floor(nowMs / 1000)));
  }

  if (path === '/v1/report') {
    if (request.method === 'OPTIONS') return reply(204);
    if (request.method !== 'POST') return reply(405);
    return respondWith(await report(request, env, Math.floor(nowMs / 1000)));
  }

  const match = PATH.exec(path);
  if (!match) return reply(404);
  if (request.method === 'OPTIONS') return reply(204);
  if (request.method !== 'GET' && request.method !== 'PUT' && request.method !== 'DELETE') return reply(405);
  const code = match[1];
  if (!CODE.test(code)) return reply(400);

  const saved = await env.PROGRESS.get(code);
  const end = saved === null ? null : closed(saved);
  if (request.method === 'DELETE') {
    if (end === 'retired') return reply(410, JSON.stringify({ error: end }));
    // A marker stays in its place, so another phone still using the code can't bring the copy back.
    if (saved !== null && end === null) await env.PROGRESS.put(code, DELETED);
    return reply(204);
  }
  // Its progress now belongs to an account, or was deleted: never hand it out or write it again.
  if (end) return reply(410, JSON.stringify({ error: end }));
  if (request.method === 'GET') return saved === null ? reply(404) : reply(200, saved);

  const raw = await readBody(request);
  if (raw === undefined) return reply(413);
  const save = validSave(raw);
  if (!save) return reply(400);
  await env.PROGRESS.put(code, save);
  return reply(204);
}

export default {
  fetch: (request: Request, env: Env): Promise<Response> => handle(request, env, Date.now()),
  /** Once a day: see [triggers] in wrangler.toml. */
  scheduled: (event: { scheduledTime: number }, env: Env): Promise<void> => tidy(env.DB, Math.floor(event.scheduledTime / 1000)),
};
