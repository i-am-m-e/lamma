import { beforeEach, describe, expect, test } from 'vitest';
import worker, { type Env } from './index';

const APP = 'https://i-am-m-e.github.io';
const CODE = 'olive-tram-lantern-4821';
let store: Map<string, string>;
let env: Env;

beforeEach(() => {
  store = new Map();
  env = { PROGRESS: { get: async (k) => store.get(k) ?? null, put: async (k, v) => void store.set(k, v) } };
});

const call = (path: string, init: RequestInit & { origin?: string } = {}) =>
  worker.fetch(new Request(`https://lamma-sync.example.workers.dev${path}`, { ...init, headers: { origin: init.origin ?? APP, ...init.headers } }), env);
const body = { progress: { version: 2, lessonsDone: { u1l1: '2026-12-15' } }, savedAt: '2026-12-15T21:00:00.000Z' };
const put = (code = CODE, data: unknown = body) =>
  call(`/v1/progress/${code}`, { method: 'PUT', body: typeof data === 'string' ? data : JSON.stringify(data), headers: { 'content-type': 'application/json' } });

describe('the progress store', () => {
  test('a saved copy comes back', async () => {
    expect((await put()).status).toBe(204);
    const res = await call(`/v1/progress/${CODE}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(body);
    expect(res.headers.get('access-control-allow-origin')).toBe(APP);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  test('a code with nothing saved is 404', async () => {
    expect((await call(`/v1/progress/${CODE}`)).status).toBe(404);
  });

  test('a malformed code or path is refused', async () => {
    expect((await call('/v1/progress/Olive-tram-lantern-4821')).status).toBe(400);
    expect((await put('olive-tram-4821')).status).toBe(400);
    expect((await call('/v1/other')).status).toBe(404);
    expect(store.size).toBe(0);
  });

  test('anything but saved progress is refused', async () => {
    expect((await put(CODE, '{not json')).status).toBe(400);
    expect((await put(CODE, { progress: { lessonsDone: {} }, savedAt: 'x' })).status).toBe(400);
    expect((await put(CODE, { progress: { version: 9 }, savedAt: '2026-12-15T21:00:00.000Z' })).status).toBe(400);
    expect((await put(CODE, { progress: { version: 2 } })).status).toBe(400);
    expect(store.size).toBe(0);
  });

  test('more than 64 KB is refused', async () => {
    const big = { ...body, progress: { ...body.progress, pad: 'x'.repeat(70_000) } };
    expect((await put(CODE, big)).status).toBe(413);
    expect(store.size).toBe(0);
  });

  test('other methods are refused', async () => {
    expect((await call(`/v1/progress/${CODE}`, { method: 'POST', body: '{}' })).status).toBe(405);
  });

  test('deleting the online copy empties it, closes the code, and can be asked twice', async () => {
    await put();
    const del = () => call(`/v1/progress/${CODE}`, { method: 'DELETE' });
    expect((await del()).status).toBe(204);
    expect(store.get(CODE)).toBe('{"deleted":true}');
    // Another phone still using the code is told, and can't bring the copy back.
    for (const res of [await call(`/v1/progress/${CODE}`), await put()]) {
      expect(res.status).toBe(410);
      expect(await res.json()).toEqual({ error: 'deleted' });
    }
    expect((await del()).status).toBe(204);
    expect(store.get(CODE)).toBe('{"deleted":true}');
  });

  test('deleting a code with nothing saved leaves nothing; one that belongs to an account is left alone', async () => {
    expect((await call(`/v1/progress/${CODE}`, { method: 'DELETE' })).status).toBe(204);
    expect(store.size).toBe(0);
    store.set(CODE, '{"retired":true}');
    expect((await call(`/v1/progress/${CODE}`, { method: 'DELETE' })).status).toBe(410);
    expect(store.get(CODE)).toBe('{"retired":true}');
  });

  test('a save Cloudflare refuses gets an answer the app can read', async () => {
    env.PROGRESS.put = async () => {
      throw new Error('KV put() limit exceeded for the day.');
    };
    const res = await put();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'busy' });
    expect(res.headers.get('access-control-allow-origin')).toBe(APP);
  });

  test('the app may ask for a delete', async () => {
    const res = await call(`/v1/progress/${CODE}`, { method: 'OPTIONS' });
    expect(res.headers.get('access-control-allow-methods')).toContain('DELETE');
  });

  test("the app's own pages may call it; other sites get no permission", async () => {
    const pre = await call(`/v1/progress/${CODE}`, { method: 'OPTIONS' });
    expect(pre.status).toBe(204);
    expect(pre.headers.get('access-control-allow-origin')).toBe(APP);
    expect(pre.headers.get('access-control-allow-methods')).toContain('PUT');
    expect(pre.headers.get('access-control-allow-headers')).toContain('content-type');
    const local = await call(`/v1/progress/${CODE}`, { method: 'OPTIONS', origin: 'http://localhost:5173' });
    expect(local.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    const other = await call(`/v1/progress/${CODE}`, { method: 'OPTIONS', origin: 'https://evil.example' });
    expect(other.headers.get('access-control-allow-origin')).toBeNull();
  });
});
