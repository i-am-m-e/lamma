import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, expect, test } from 'vitest';
import { handle, type Env } from '../src/index';
import { totpAt } from '../src/totp';
import { testDb } from '../test/d1';
import { resetCode, type Tools } from './reset-code';

const T = 1_800_000_000;
const KEY = 'k'.repeat(43);
const NEW_KEY = 'n'.repeat(43);
const SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const CODE = /[0-9A-Z]{4}(?:-[0-9A-Z]{4}){3}/;

let db: ReturnType<typeof testDb>;
let env: Env;
let said: string[];
let sql: string[];

beforeEach(() => {
  const store = new Map<string, string>();
  db = testDb();
  env = {
    PROGRESS: { get: async (k) => store.get(k) ?? null, put: async (k, v) => void store.set(k, v), delete: async (k) => void store.delete(k) },
    DB: db,
    PEPPER: 'test-pepper',
    TOTP_KEY: Buffer.alloc(32, 3).toString('base64'),
  };
  said = [];
  sql = [];
});

/** The command's outside world: the same database the server uses, and typed answers. */
function tools(...answers: string[]): Tools {
  return {
    query: async (text) => {
      sql.push(text);
      return text.split(';').filter((s) => s.trim()).map((s) => db.raw.prepare(s).all() as Record<string, unknown>[]);
    },
    ask: async (question) => {
      said.push(question);
      return answers.shift() ?? '';
    },
    say: (line) => void said.push(line),
  };
}

async function call(action: string, body: unknown, token?: string, at = T) {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.5' };
  if (token) headers.authorization = `Bearer ${token}`;
  const get = action === 'progress';
  const init: RequestInit = { method: get ? 'GET' : 'POST', headers, body: get ? undefined : JSON.stringify(body) };
  const res = await handle(new Request(`https://store.example/v1/account/${action}`, init), env, at * 1000);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}
const signup = (username: string, recovery: object = { kind: 'code' }) =>
  call('signup', { username, key: KEY, recovery, progress: { version: 2 }, savedAt: '2026-12-27T00:00:00Z' });
const withApp = async (username: string) => signup(username, { kind: 'totp', secret: SECRET, code: await totpAt(SECRET, Math.floor(T / 30)) });
const row = (username: string) => db.raw.prepare('SELECT * FROM accounts WHERE username = ?').get(username) as Record<string, unknown>;
const codeSaid = () => CODE.exec(said.join('\n'))?.[0] ?? '';

test('a lost recovery code: the new one works once on the reset route, and the old one stops', async () => {
  const up = await signup('dina_k');
  expect(await resetCode(' Dina_K ', tools('dina_k'))).toBe(true);
  const code = codeSaid();
  expect(code).not.toBe('');
  expect(code).not.toBe(up.body.recoveryCode);
  expect((await call('reset', { username: 'dina_k', recovery: up.body.recoveryCode, key: NEW_KEY })).status).toBe(401);

  const r = await call('reset', { username: 'dina_k', recovery: code.toLowerCase(), key: NEW_KEY });
  expect(r.status).toBe(200);
  expect(r.body.recoveryCode).toMatch(CODE); // a new one of their own, which the owner never sees
  expect((await call('reset', { username: 'dina_k', recovery: code, key: KEY })).status).toBe(401);
  expect((await call('signin', { username: 'dina_k', key: NEW_KEY })).status).toBe(200);
  expect((await call('progress', null, r.body.token)).body.progress).toEqual({ version: 2 }); // nothing lost
});

test('a lost authenticator app: the code replaces it, and the app no longer resets the password', async () => {
  await withApp('dina_k');
  expect(await resetCode('dina_k', tools('dina_k'))).toBe(true);
  expect(said.join('\n')).toMatch(/authenticator app/);
  expect(row('dina_k')).toMatchObject({ recovery_kind: 'code', totp_sealed: null, totp_last_step: null });
  const next = await totpAt(SECRET, Math.floor(T / 30) + 1);
  expect((await call('reset', { username: 'dina_k', recovery: next, key: NEW_KEY }, undefined, T + 30)).status).toBe(401);
  const r = await call('reset', { username: 'dina_k', recovery: codeSaid(), key: NEW_KEY }, undefined, T + 30);
  expect(r.status).toBe(200);
  expect(r.body.recoveryCode).toMatch(CODE);
});

test('until the code is used, their password and signed-in phones keep working', async () => {
  const up = await signup('dina_k');
  await resetCode('dina_k', tools('dina_k'));
  expect((await call('signin', { username: 'dina_k', key: KEY })).status).toBe(200);
  expect((await call('progress', null, up.body.token)).status).toBe(200);
});

test('someone already waiting after wrong recovery codes can use the new one straight away', async () => {
  await signup('dina_k');
  for (let i = 0; i < 5; i++) await call('reset', { username: 'dina_k', recovery: 'AAAA-AAAA-AAAA-AAAA', key: NEW_KEY });
  expect((await call('reset', { username: 'dina_k', recovery: 'AAAA-AAAA-AAAA-AAAA', key: NEW_KEY })).status).toBe(429);
  await resetCode('dina_k', tools('dina_k'));
  expect((await call('reset', { username: 'dina_k', recovery: codeSaid(), key: NEW_KEY })).status).toBe(200);
});

test.each([['', 'nothing typed'], ['dina', 'part of the name'], ['yes', 'just yes'], ['salma', 'another account']])(
  'nothing changes unless the username is typed again: "%s" (%s)',
  async (answer) => {
    await signup('dina_k');
    await signup('salma');
    const before = [row('dina_k'), row('salma')];
    expect(await resetCode('dina_k', tools(answer))).toBe(false);
    expect([row('dina_k'), row('salma')]).toEqual(before);
    expect(codeSaid()).toBe('');
    expect(sql).toHaveLength(1); // it only looked
    expect(said.at(-1)).toMatch(/Nothing was changed/);
  },
);

test('only that account changes', async () => {
  await signup('dina_k');
  await signup('dina_k2');
  const other = row('dina_k2');
  await resetCode('dina_k', tools('dina_k'));
  expect(row('dina_k2')).toEqual(other);
});

test('an unknown username, or one that cannot exist, stops before asking', async () => {
  await signup('dina_k');
  expect(await resetCode('nobody_here', tools('nobody_here'))).toBe(false);
  expect(said.join('\n')).toMatch(/No account called nobody_here/);
  sql = [];
  for (const bad of ['', 'ab', "x' OR '1'='1", 'dina k', 'دينا']) expect(await resetCode(bad, tools(bad))).toBe(false);
  expect(sql).toEqual([]); // never sent to the database
});

test('only a scrambled form is stored or sent, and it reminds you to be sure who is asking', async () => {
  await signup('dina_k');
  await resetCode('dina_k', tools('dina_k'));
  const code = codeSaid();
  for (const text of [...sql, JSON.stringify(row('dina_k'))]) {
    expect(text).not.toContain(code);
    expect(text).not.toContain(code.replace(/-/g, ''));
  }
  const all = said.join('\n');
  expect(all.indexOf('sure who is asking')).toBeGreaterThan(-1);
  expect(all.indexOf('sure who is asking')).toBeLessThan(all.indexOf(code)); // before the code, not after
  expect(said.filter((l) => l.includes(code))).toHaveLength(1);
});

test('if the account goes while you are deciding, it says so and gives no code', async () => {
  await signup('dina_k');
  const t = tools('dina_k');
  const ask = t.ask;
  t.ask = async (q) => {
    db.raw.exec('DELETE FROM sessions; DELETE FROM accounts;');
    return ask(q);
  };
  expect(await resetCode('dina_k', t)).toBe(false);
  expect(codeSaid()).toBe('');
});

test('neither the app nor the server can reach it', () => {
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : [join(dir, f.name)]));
  for (const f of [...files('src'), ...files('worker/src')]) {
    if (/\.tsx?$/.test(f)) expect(readFileSync(f, 'utf8'), f).not.toMatch(/reset-code|worker\/tools|\.\.\/tools/);
  }
});
