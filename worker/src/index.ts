/**
 * Lamma's progress store: a Cloudflare Worker over KV (saved progress) and D1 (accounts). Progress
 * is saved under a progress code (see src/sync/code.ts) or an account (see accounts.ts). No names,
 * no contact details, no logs.
 *
 *   GET /v1/progress/<code>  → 200 {"progress": …, "savedAt": …}, 404, or 410 once the code is retired
 *   PUT /v1/progress/<code>  → 204, or 410 once the code is retired
 *   /v1/account/…            → see accounts.ts
 */
import { account, type AccountEnv } from './accounts';
import { isRetired, readBody, validSave } from './save';

export type { KV } from './accounts';
export type Env = AccountEnv;

const ORIGINS = ['https://i-am-m-e.github.io', 'http://localhost:5173', 'http://localhost:5174', 'http://localhost:4173'];
const PATH = /^\/v1\/progress\/([^/]+)$/;
const ACCOUNT = /^\/v1\/account\/(check|signup|signin|reset|signout|delete|progress)$/;
const CODE = /^[a-z]+-[a-z]+-[a-z]+-\d{4}$/;
const RETIRED_ANSWER = JSON.stringify({ error: 'retired' });

function headers(origin: string | null): Headers {
  const h = new Headers({ 'cache-control': 'no-store', vary: 'Origin' });
  if (origin && ORIGINS.includes(origin)) {
    h.set('access-control-allow-origin', origin);
    h.set('access-control-allow-methods', 'GET, PUT, POST, OPTIONS');
    h.set('access-control-allow-headers', 'content-type, authorization');
    h.set('access-control-max-age', '86400');
  }
  return h;
}

export async function handle(request: Request, env: Env, nowMs: number): Promise<Response> {
  const h = headers(request.headers.get('origin'));
  const reply = (status: number, body: string | null = null) => {
    if (body !== null) h.set('content-type', 'application/json');
    return new Response(body, { status, headers: h });
  };
  const path = new URL(request.url).pathname;

  const acct = ACCOUNT.exec(path);
  if (acct) {
    if (request.method === 'OPTIONS') return reply(204);
    const a = await account(acct[1], request, env, Math.floor(nowMs / 1000));
    const body = a.raw ?? (a.body === undefined ? null : JSON.stringify(a.body));
    const retryAfter = (a.body as { retryAfter?: number } | undefined)?.retryAfter;
    if (retryAfter) h.set('retry-after', String(retryAfter));
    return reply(a.status, body);
  }

  const match = PATH.exec(path);
  if (!match) return reply(404);
  if (request.method === 'OPTIONS') return reply(204);
  if (request.method !== 'GET' && request.method !== 'PUT') return reply(405);
  const code = match[1];
  if (!CODE.test(code)) return reply(400);

  const saved = await env.PROGRESS.get(code);
  // A retired code's progress now belongs to an account: never hand it out or write it again.
  if (saved !== null && isRetired(saved)) return reply(410, RETIRED_ANSWER);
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
};
