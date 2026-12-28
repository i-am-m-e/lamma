import { beforeEach, describe, expect, test } from 'vitest';
import { testDb } from '../test/d1';
import worker, { handle, type Env } from './index';
import { totpAt } from './totp';

const APP = 'https://i-am-m-e.github.io';
const T = 1_800_000_000;
const DAY = 86_400;
const KEY = 'k'.repeat(43);
const WRONG = 'w'.repeat(43);
const NEW_KEY = 'n'.repeat(43);
const SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const CODE = 'olive-tram-lantern-4821';
const SAVED_AT = '2026-12-15T21:00:00.000Z';
const PROGRESS = { version: 2, lessonsDone: { u1l1: '2026-12-15' }, settings: { name: 'Tata', helper: 'tap' } };

let store: Map<string, string>;
let db: ReturnType<typeof testDb>;
let env: Env;

beforeEach(() => {
  store = new Map();
  db = testDb();
  env = {
    PROGRESS: { get: async (k) => store.get(k) ?? null, put: async (k, v) => void store.set(k, v), delete: async (k) => void store.delete(k) },
    DB: db,
    PEPPER: 'test-pepper',
    TOTP_KEY: Buffer.alloc(32, 3).toString('base64'),
  };
});

type Opts = { method?: string; body?: unknown; token?: string; ip?: string; at?: number };

async function call(path: string, { method = 'POST', body, token, ip = '203.0.113.5', at = T }: Opts = {}) {
  const headers: Record<string, string> = { origin: APP, 'cf-connecting-ip': ip };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  const init: RequestInit = { method, headers, body: body === undefined ? undefined : JSON.stringify(body) };
  const res = await handle(new Request(`https://lamma-sync.example.workers.dev${path}`, init), env, at * 1000);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers };
}

const signup = (username = 'dina_k', extra: object = {}, opts: Opts = {}) =>
  call('/v1/account/signup', { body: { username, key: KEY, recovery: { kind: 'code' }, ...extra }, ...opts });
const check = (username: unknown, opts: Opts = {}) => call('/v1/account/check', { body: { username }, ...opts });
const signin = (username = 'dina_k', key = KEY, opts: Opts = {}) => call('/v1/account/signin', { body: { username, key }, ...opts });
const reset = (recovery: string, opts: Opts = {}, username = 'dina_k') =>
  call('/v1/account/reset', { body: { username, recovery, key: NEW_KEY }, ...opts });
const remove = (token: string, key = KEY, opts: Opts = {}) => call('/v1/account/delete', { body: { key }, token, ...opts });
const load = (token: string, at = T) => call('/v1/account/progress', { method: 'GET', token, at });
const totpSignup = (code: string, username = 'dina_k') => signup(username, { recovery: { kind: 'totp', secret: SECRET, code } });
const stepOf = (s: number) => Math.floor(s / 30);

describe('making an account and signing in', () => {
  test('sign up, sign in, then save and load progress', async () => {
    const up = await signup('dina_k', { progress: PROGRESS, savedAt: SAVED_AT });
    expect(up.status).toBe(201);
    expect(up.body.username).toBe('dina_k');
    expect(up.body.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(up.body.recoveryCode).toMatch(/^[0-9A-Z]{4}(-[0-9A-Z]{4}){3}$/);

    const inn = await signin('Dina_K');
    expect(inn.status).toBe(200);
    expect(inn.body.username).toBe('dina_k');
    expect(inn.body.token).not.toBe(up.body.token);

    const got = await load(inn.body.token);
    expect(got.status).toBe(200);
    expect(got.body.progress.lessonsDone).toEqual({ u1l1: '2026-12-15' });

    const next = { progress: { version: 2, lessonsDone: { u1l1: '2026-12-15', u1l2: '2026-12-16' } }, savedAt: SAVED_AT };
    expect((await call('/v1/account/progress', { method: 'PUT', body: next, token: inn.body.token })).status).toBe(204);
    expect((await load(up.body.token)).body).toEqual(next);
  });

  test('an account with nothing saved yet has no progress', async () => {
    const up = await signup();
    expect((await load(up.body.token)).status).toBe(404);
  });

  test('a username is taken whatever its case', async () => {
    expect((await signup('dina_k')).status).toBe(201);
    const again = await signup('Dina_K');
    expect(again.status).toBe(409);
    expect(again.body).toEqual({ error: 'taken' });
  });

  test('a username with a swear word is refused, whatever the app checked', async () => {
    const r = await signup('Sh1t_head');
    expect(r.status).toBe(400);
    expect(r.body).toEqual({ error: 'name' });
    expect(db.raw.prepare('SELECT COUNT(*) AS n FROM accounts').get()).toEqual({ n: 0 });
  });

  test('a name can be checked before signing up, whatever its case', async () => {
    expect(await check('dina_k')).toMatchObject({ status: 200, body: { name: 'free' } });
    await signup('dina_k');
    expect(await check(' Dina_K ')).toMatchObject({ status: 200, body: { name: 'taken' } });
    expect(await check('dina_k2')).toMatchObject({ status: 200, body: { name: 'free' } });
    expect(await check('Sh1t_head')).toMatchObject({ status: 200, body: { name: 'refused' } });
    for (const bad of ['ab', 'dina k', '', 7, undefined]) expect((await check(bad)).status).toBe(400);
    expect(db.raw.prepare('SELECT COUNT(*) AS n FROM accounts').get()).toEqual({ n: 1 }); // it only looks
  });

  test('two sign-ups racing for one name: exactly one wins', async () => {
    const both = await Promise.all([signup('salma'), signup('SALMA')]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  test('a wrong password and an unknown username get the same answer', async () => {
    await signup();
    const wrong = await signin('dina_k', WRONG);
    const unknown = await signin('nobody_here');
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual({ error: 'wrong' });
    expect(unknown.body).toEqual(wrong.body);
  });

  test('a wrong authenticator code at sign-up is refused, and the name stays free', async () => {
    const real = await totpAt(SECRET, stepOf(T));
    const bad = await totpSignup(real === '000000' ? '111111' : '000000');
    expect(bad.status).toBe(400);
    expect(bad.body).toEqual({ error: 'totp' });
    const good = await totpSignup(real);
    expect(good.status).toBe(201);
    expect(good.body.recoveryCode).toBeUndefined();
  });

  test('requests that are not right are refused', async () => {
    expect((await signup('ab')).status).toBe(400);
    expect((await call('/v1/account/signup', { body: { username: 'dina_k', key: 'short', recovery: { kind: 'code' } } })).status).toBe(400);
    expect((await signup('dina_k', { recovery: { kind: 'email' } })).status).toBe(400);
    expect((await signup('dina_k', { progress: { version: 9 }, savedAt: SAVED_AT })).status).toBe(400);
    expect((await call('/v1/account/signin', { body: 'not json' })).status).toBe(400);
    expect((await call('/v1/account/signin', { method: 'GET' })).status).toBe(405);
    expect((await call('/v1/account/progress', { method: 'GET' })).status).toBe(401);
    const up = await signup();
    expect((await call('/v1/account/progress', { method: 'PUT', body: { progress: { version: 9 }, savedAt: SAVED_AT }, token: up.body.token })).status).toBe(400);
    expect((await call('/v1/account/progress', { method: 'POST', token: up.body.token })).status).toBe(405);
  });
});

describe('guess limits', () => {
  test('the sixth wrong try waits, even from a different address each time', async () => {
    await signup();
    for (let i = 0; i < 5; i++) expect((await signin('dina_k', WRONG, { ip: `198.51.100.${i}` })).status).toBe(401);
    const sixth = await signin('dina_k', WRONG, { ip: '198.51.100.9' });
    expect(sixth.status).toBe(429);
    expect(sixth.body).toEqual({ error: 'wait', retryAfter: 60 });
    expect(sixth.headers.get('retry-after')).toBe('60');
    expect((await signin('dina_k', KEY, { ip: '198.51.100.9' })).status).toBe(429);
    expect((await signin('dina_k', KEY, { at: T + 60 })).status).toBe(200);
  });

  test('a successful sign-in clears the wrong tries', async () => {
    await signup();
    for (let i = 0; i < 4; i++) await signin('dina_k', WRONG);
    expect((await signin()).status).toBe(200);
    for (let i = 0; i < 5; i++) expect((await signin('dina_k', WRONG)).status).toBe(401);
  });

  test('the 21st wrong try in an hour from one address waits, across usernames', async () => {
    for (let i = 0; i < 20; i++) expect((await signin(`guess${i}x`, WRONG)).status).toBe(401);
    expect((await signin('another', WRONG)).status).toBe(429);
    expect((await signin('another', WRONG, { ip: '198.51.100.7' })).status).toBe(401);
  });

  test('the 11th sign-up from one address in a day waits', async () => {
    for (let i = 0; i < 10; i++) expect((await signup(`family${i}`)).status).toBe(201);
    expect((await signup('family10')).status).toBe(429);
    expect((await signup('family10', {}, { at: T + DAY })).status).toBe(201);
  });

  test('the 61st name check in an hour from one address waits, and never holds up signing up or in', async () => {
    await signup('dina_k');
    for (let i = 0; i < 60; i++) expect((await check(`guess${i}`)).status).toBe(200);
    const late = await check('dina_k');
    expect(late.status).toBe(429);
    expect(late.body).toEqual({ error: 'wait', retryAfter: 3600 }); // and says nothing about the name
    expect((await check('dina_k', { ip: '198.51.100.7' })).status).toBe(200);
    expect((await signin()).status).toBe(200);
    expect((await signup('salma')).status).toBe(201);
    expect((await check('dina_k', { at: T + 3600 })).status).toBe(200);
  });

  test('a name check leaves no trace of the name', async () => {
    await check('dina_k');
    expect(JSON.stringify(db.raw.prepare('SELECT * FROM attempts').all())).not.toContain('dina_k');
  });

  test('wrong recovery codes wait after five tries', async () => {
    await signup();
    for (let i = 0; i < 5; i++) expect((await reset('AAAA-AAAA-AAAA-AAAA')).status).toBe(401);
    expect((await reset('AAAA-AAAA-AAAA-AAAA')).status).toBe(429);
  });
});

describe('forgotten passwords', () => {
  test('the recovery code sets a new password and gives a new code; the old code is used up', async () => {
    const up = await signup();
    const r = await reset(up.body.recoveryCode.toLowerCase().replace(/-/g, ' '));
    expect(r.status).toBe(200);
    expect(r.body.recoveryCode).toMatch(/^[0-9A-Z]{4}(-[0-9A-Z]{4}){3}$/);
    expect(r.body.recoveryCode).not.toBe(up.body.recoveryCode);
    expect((await signin('dina_k', KEY)).status).toBe(401);
    expect((await signin('dina_k', NEW_KEY)).status).toBe(200);
    expect((await reset(up.body.recoveryCode)).status).toBe(401);
    expect((await reset(r.body.recoveryCode)).status).toBe(200);
  });

  test('an authenticator code works once, and never the one used at sign-up', async () => {
    expect((await totpSignup(await totpAt(SECRET, stepOf(T)))).status).toBe(201);
    expect((await reset(await totpAt(SECRET, stepOf(T)))).status).toBe(401);
    const next = await totpAt(SECRET, stepOf(T) + 1);
    const r = await reset(next, { at: T + 30 });
    expect(r.status).toBe(200);
    expect(r.body.recoveryCode).toBeUndefined();
    expect((await reset(next, { at: T + 30 })).status).toBe(401);
    expect((await signin('dina_k', NEW_KEY, { at: T + 30 })).status).toBe(200);
  });

  test('a reset signs out every phone', async () => {
    const up = await signup('dina_k', { progress: PROGRESS, savedAt: SAVED_AT });
    const other = await signin();
    const r = await reset(up.body.recoveryCode);
    for (const old of [up.body.token, other.body.token]) {
      const res = await load(old);
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: 'signed-out' });
    }
    expect((await load(r.body.token)).status).toBe(200);
  });
});

describe('sessions', () => {
  test('signing out ends that session only', async () => {
    const up = await signup('dina_k', { progress: PROGRESS, savedAt: SAVED_AT });
    const other = await signin();
    expect((await call('/v1/account/signout', { token: up.body.token })).status).toBe(204);
    expect((await load(up.body.token)).status).toBe(401);
    expect((await load(other.body.token)).status).toBe(200);
  });

  test('a session lasts a year from its last use', async () => {
    const up = await signup('dina_k', { progress: PROGRESS, savedAt: SAVED_AT });
    expect((await load(up.body.token, T + 300 * DAY)).status).toBe(200);
    expect((await load(up.body.token, T + 600 * DAY)).status).toBe(200);
    expect((await load(up.body.token, T + 966 * DAY + 1)).status).toBe(401);
    expect((await load(up.body.token, T + 967 * DAY)).status).toBe(401);
  });
});

describe('deleting an account', () => {
  test('removes the account, its progress, every sign-in and its guess counts, and frees the name', async () => {
    const up = await signup('dina_k', { progress: PROGRESS, savedAt: SAVED_AT });
    const other = await signin();
    await signup('salma', { progress: PROGRESS, savedAt: SAVED_AT });
    await signin('dina_k', WRONG);
    await reset('AAAA-AAAA-AAAA-AAAA');
    expect((await remove(up.body.token)).status).toBe(204);
    expect(JSON.stringify(db.raw.prepare('SELECT key FROM attempts').all())).not.toContain('user:dina_k');
    for (const token of [up.body.token, other.body.token]) expect((await load(token)).status).toBe(401);
    expect((await signin()).status).toBe(401);
    expect(db.raw.prepare('SELECT username FROM accounts').all()).toEqual([{ username: 'salma' }]);
    expect(db.raw.prepare('SELECT COUNT(*) AS n FROM sessions').get()).toEqual({ n: 1 });
    expect(store.size).toBe(1); // only the other account's progress is left
    const again = await signup('dina_k');
    expect(again.status).toBe(201);
    expect((await load(again.body.token)).status).toBe(404);
  });

  test('needs a signed-in phone and the right password', async () => {
    const up = await signup('dina_k', { progress: PROGRESS, savedAt: SAVED_AT });
    expect((await call('/v1/account/delete', { body: { key: KEY } })).body).toEqual({ error: 'signed-out' });
    const bad = await remove(up.body.token, WRONG);
    expect(bad.status).toBe(401);
    expect(bad.body).toEqual({ error: 'wrong' });
    expect((await call('/v1/account/delete', { body: {}, token: up.body.token })).status).toBe(400);
    expect((await load(up.body.token)).status).toBe(200);
  });

  test('wrong passwords here count with the sign-in ones', async () => {
    const up = await signup();
    for (let i = 0; i < 5; i++) expect((await remove(up.body.token, WRONG)).status).toBe(401);
    expect((await remove(up.body.token)).status).toBe(429);
    expect((await signin()).status).toBe(429);
    expect((await remove(up.body.token, KEY, { at: T + 60 })).status).toBe(204);
  });

  test('if the saved progress cannot be removed, the account stays so it can be tried again', async () => {
    const up = await signup('dina_k', { progress: PROGRESS, savedAt: SAVED_AT });
    const real = env.PROGRESS;
    env.PROGRESS = { ...real, delete: async () => Promise.reject(new Error('KV is down')) };
    expect((await remove(up.body.token)).status).toBe(503);
    env.PROGRESS = real;
    expect((await remove(up.body.token)).status).toBe(204);
  });
});

describe('moving from a progress code to an account', () => {
  test('sign-up retires the code: it then answers 410 and is never written again', async () => {
    store.set(CODE, JSON.stringify({ progress: PROGRESS, savedAt: SAVED_AT }));
    expect((await signup('dina_k', { progress: PROGRESS, savedAt: SAVED_AT, code: CODE })).status).toBe(201);
    const got = await call(`/v1/progress/${CODE}`, { method: 'GET' });
    expect(got.status).toBe(410);
    expect(got.body).toEqual({ error: 'retired' });
    const put = await call(`/v1/progress/${CODE}`, { method: 'PUT', body: { progress: PROGRESS, savedAt: SAVED_AT } });
    expect(put.status).toBe(410);
    expect(JSON.parse(store.get(CODE)!)).toEqual({ retired: true });
  });
});

describe('what is stored', () => {
  test('no name, and nothing that contains the password key', async () => {
    const up = await signup('dina_k', { progress: PROGRESS, savedAt: SAVED_AT });
    await call('/v1/account/progress', { method: 'PUT', body: { progress: PROGRESS, savedAt: SAVED_AT }, token: up.body.token });
    const tables = ['accounts', 'sessions', 'attempts'].map((t) => JSON.stringify(db.raw.prepare(`SELECT * FROM ${t}`).all()));
    const kv = [...store.values()];
    for (const text of [...tables, ...kv]) {
      expect(text).not.toContain(KEY);
      expect(text).not.toContain('Tata');
      expect(text).not.toContain(up.body.token);
    }
    const saved = JSON.parse(kv[0]);
    expect(saved.progress.settings).toEqual({ name: '', helper: 'tap' });
  });
});

describe('permissions for the app', () => {
  test('the app may post and send its sign-in token', async () => {
    const res = await handle(
      new Request('https://lamma-sync.example.workers.dev/v1/account/signin', { method: 'OPTIONS', headers: { origin: APP } }),
      env,
      T * 1000,
    );
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-methods')).toContain('POST');
    expect(res.headers.get('access-control-allow-headers')).toContain('authorization');
  });
});

describe('when Cloudflare refuses a save (the daily limit)', () => {
  const counts = () => ({ ...(db.raw.prepare('SELECT (SELECT COUNT(*) FROM accounts) AS accounts, (SELECT COUNT(*) FROM sessions) AS sessions').get() as object) });
  const withProgress = { progress: PROGRESS, savedAt: SAVED_AT, code: CODE };

  test('sign-up says so and makes nothing, so the name stays free for the next try', async () => {
    store.set(CODE, 'kept');
    const put = env.PROGRESS.put;
    env.PROGRESS.put = async () => {
      throw new Error('KV put() limit exceeded for the day.');
    };
    const up = await signup('dina_k', withProgress);
    expect([up.status, up.body]).toEqual([503, { error: 'busy' }]);
    expect(up.headers.get('access-control-allow-origin')).toBe(APP);
    expect(counts()).toEqual({ accounts: 0, sessions: 0 });
    expect([...store]).toEqual([[CODE, 'kept']]);

    env.PROGRESS.put = put;
    expect((await signup('dina_k', withProgress)).status).toBe(201);
  });

  test('if only the last step is refused, everything before it is undone', async () => {
    store.set(CODE, 'kept');
    const put = env.PROGRESS.put;
    env.PROGRESS.put = async (k, v) => {
      if (k === CODE) throw new Error('KV put() limit exceeded for the day.');
      await put(k, v);
    };
    expect((await signup('dina_k', withProgress)).status).toBe(503);
    expect(counts()).toEqual({ accounts: 0, sessions: 0 });
    expect([...store]).toEqual([[CODE, 'kept']]);
  });

  test('a taken name leaves no saved progress behind', async () => {
    await signup('dina_k');
    expect((await signup('dina_k', withProgress)).status).toBe(409);
    expect(store.size).toBe(0);
  });

  test('saving to an account says so too', async () => {
    const { token } = (await signup()).body;
    env.PROGRESS.put = async () => {
      throw new Error('KV put() limit exceeded for the day.');
    };
    const r = await call('/v1/account/progress', { method: 'PUT', token, body: { progress: PROGRESS, savedAt: SAVED_AT } });
    expect([r.status, r.body, r.headers.get('access-control-allow-origin')]).toEqual([503, { error: 'busy' }, APP]);
  });
});

describe('the daily tidy', () => {
  const tidy = (at: number) => worker.scheduled({ scheduledTime: at * 1000 }, env);
  const keys = () => (db.raw.prepare('SELECT key FROM attempts ORDER BY key').all() as { key: string }[]).map((r) => r.key);

  test('forgets internet addresses after a day and usernames after 30 days', async () => {
    await signup();
    await check('salma');
    await signin('dina_k', WRONG);
    expect(keys()).toEqual(['ip:203.0.113.5', 'ip:203.0.113.5:check', 'ip:203.0.113.5:signup', 'user:dina_k:signin']);
    await tidy(T + DAY - 1);
    expect(keys()).toHaveLength(4);
    await tidy(T + DAY + 1);
    expect(keys()).toEqual(['user:dina_k:signin']);
    await tidy(T + 30 * DAY + 1);
    expect(keys()).toEqual([]);
  });

  test('ends sign-ins unused for a year, and touches nothing else', async () => {
    const { token } = (await signup('dina_k', { progress: PROGRESS, savedAt: SAVED_AT })).body;
    await tidy(T + 364 * DAY);
    expect((await load(token, T + 364 * DAY)).status).toBe(200);
    await tidy(T + (364 + 366) * DAY);
    expect(db.raw.prepare('SELECT COUNT(*) AS n FROM sessions').get()).toEqual({ n: 0 });
    expect(db.raw.prepare('SELECT COUNT(*) AS n FROM accounts').get()).toEqual({ n: 1 });
    expect(store.size).toBe(1);
  });
});
