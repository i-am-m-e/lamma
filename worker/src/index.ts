/**
 * Lamma's progress store: a Cloudflare Worker over one KV namespace. Each learner's progress is saved
 * under her progress code (see src/sync/code.ts) and nothing else: no names, no accounts, no logs.
 *
 *   GET /v1/progress/<code>  → 200 {"progress": …, "savedAt": …} or 404
 *   PUT /v1/progress/<code>  → 204
 */

export interface KV {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

export interface Env {
  PROGRESS: KV;
}

const ORIGINS = ['https://i-am-m-e.github.io', 'http://localhost:5173', 'http://localhost:5174', 'http://localhost:4173'];
const PATH = /^\/v1\/progress\/([^/]+)$/;
const CODE = /^[a-z]+-[a-z]+-[a-z]+-\d{4}$/;
const MAX_BYTES = 64 * 1024;
const VERSIONS = [1, 2];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function headers(origin: string | null): Headers {
  const h = new Headers({ 'cache-control': 'no-store', vary: 'Origin' });
  if (origin && ORIGINS.includes(origin)) {
    h.set('access-control-allow-origin', origin);
    h.set('access-control-allow-methods', 'GET, PUT, OPTIONS');
    h.set('access-control-allow-headers', 'content-type');
    h.set('access-control-max-age', '86400');
  }
  return h;
}

/** A save is a progress object with a known version, and the time it was saved. */
function valid(raw: string): string | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObject(data) || !isObject(data.progress) || !VERSIONS.includes(data.progress.version as number)) return null;
  if (typeof data.savedAt !== 'string' || Number.isNaN(Date.parse(data.savedAt))) return null;
  return JSON.stringify({ progress: data.progress, savedAt: data.savedAt });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const h = headers(request.headers.get('origin'));
    const reply = (status: number, body: string | null = null) => {
      if (body !== null) h.set('content-type', 'application/json');
      return new Response(body, { status, headers: h });
    };

    const match = PATH.exec(new URL(request.url).pathname);
    if (!match) return reply(404);
    if (request.method === 'OPTIONS') return reply(204);
    if (request.method !== 'GET' && request.method !== 'PUT') return reply(405);
    const code = match[1];
    if (!CODE.test(code)) return reply(400);

    if (request.method === 'GET') {
      const saved = await env.PROGRESS.get(code);
      return saved === null ? reply(404) : reply(200, saved);
    }

    if (Number(request.headers.get('content-length') ?? 0) > MAX_BYTES) return reply(413);
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > MAX_BYTES) return reply(413);
    const save = valid(raw);
    if (!save) return reply(400);
    await env.PROGRESS.put(code, save);
    return reply(204);
  },
};
