/**
 * Accounts: a username and the phone's password key, with a recovery code or an authenticator app.
 * See docs/superpowers/specs/2026-12-15-sign-in-design.md. Every answer to a wrong guess is the same
 * ("wrong"), and guesses are limited per username and per address (see limits.ts).
 *
 *   POST /v1/account/check    {username} → {name: 'free' | 'taken' | 'refused'}
 *   POST /v1/account/signup   {username, key, recovery: {kind:'code'} | {kind:'totp', secret, code}, progress?, savedAt?, code?}
 *   POST /v1/account/signin   {username, key}
 *   POST /v1/account/reset    {username, recovery, key}
 *   POST /v1/account/signout  (token)
 *   POST /v1/account/delete   {key}  (token)
 *   GET/PUT /v1/account/progress  (token)
 */
import { nameAllowed } from '../../src/account/names';
import type { D1 } from './d1';
import { Limits } from './limits';
import { readBody, isObject, RETIRED, validSave } from './save';
import {
  hashPassword, hashRecoveryCode, newRecoveryCode, newSalt, newToken, normalizeRecoveryCode, randomBytes, sameBytes, seal,
  toBase64url, tokenHash, unseal,
} from './secrets';
import { checkTotp } from './totp';

export interface KV {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface AccountEnv {
  PROGRESS: KV;
  DB: D1;
  /** Worker secret: the HMAC key over every password hash. */
  PEPPER: string;
  /** Worker secret: 32 bytes (base64) that seal authenticator secrets. */
  TOTP_KEY: string;
}

export interface Answer {
  status: number;
  body?: unknown;
  /** Already JSON, as stored. */
  raw?: string;
}

const USERNAME = /^[a-z0-9._-]{3,20}$/;
const KEY = /^[A-Za-z0-9_-]{43}$/;
const TOTP_SECRET = /^[A-Z2-7]{32}$/;
const PROGRESS_CODE = /^[a-z]+-[a-z]+-[a-z]+-\d{4}$/;
const HASH_VERSION = 1;
const DAY = 86_400;
const YEAR = 365 * DAY;

const answer = (status: number, body?: unknown): Answer => ({ status, body });
const invalid = () => answer(400, { error: 'invalid' });
const wrong = () => answer(401, { error: 'wrong' });
const signedOut = () => answer(401, { error: 'signed-out' });
/** Something is refusing work, most likely a daily limit of Cloudflare's free plan. */
const busy = () => answer(503, { error: 'busy' });
const waitFor = (seconds: number) => answer(429, { error: 'wait', retryAfter: seconds });

const address = (request: Request) => request.headers.get('cf-connecting-ip') ?? 'unknown';
const usernameOf = (v: unknown) => (typeof v === 'string' ? v.trim().toLowerCase() : '');
const isKey = (v: unknown): v is string => typeof v === 'string' && KEY.test(v);

async function readJson(request: Request): Promise<Record<string, unknown> | 'big' | null> {
  const raw = await readBody(request);
  if (raw === undefined) return 'big';
  try {
    const data: unknown = JSON.parse(raw);
    return isObject(data) ? data : null;
  } catch {
    return null;
  }
}

function bearer(request: Request): string | null {
  const m = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get('authorization') ?? '');
  return m ? m[1] : null;
}

async function startSession(db: D1, accountId: string, now: number): Promise<string> {
  const token = newToken();
  await db.prepare('INSERT INTO sessions (token_hash, account_id, last_used) VALUES (?1, ?2, ?3)').bind(await tokenHash(token), accountId, now).run();
  return token;
}

/** The signed-in account, if the token is good and was used in the last year. */
async function sessionAccount(request: Request, db: D1, now: number): Promise<string | null> {
  const token = bearer(request);
  if (!token) return null;
  const hash = await tokenHash(token);
  const row = await db.prepare('SELECT account_id, last_used FROM sessions WHERE token_hash = ?1').bind(hash).first<{ account_id: string; last_used: number }>();
  if (!row) return null;
  if (now - row.last_used > YEAR) {
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?1').bind(hash).run();
    return null;
  }
  // One write a day at most keeps the year rolling without a write on every save.
  if (now - row.last_used > DAY) await db.prepare('UPDATE sessions SET last_used = ?2 WHERE token_hash = ?1').bind(hash, now).run();
  return row.account_id;
}

/** Whether a name can be had, for the sign-up screen. Only a look: signing up still decides. */
async function check(request: Request, env: AccountEnv, now: number): Promise<Answer> {
  const limits = new Limits(env.DB);
  const checkKey = `ip:${address(request)}:check`;
  const wait = await limits.wait(checkKey, now);
  if (wait > 0) return waitFor(wait);

  const body = await readJson(request);
  if (body === 'big') return answer(413);
  const username = usernameOf(body?.username);
  if (!USERNAME.test(username)) return invalid();
  if (!nameAllowed(username)) return answer(200, { name: 'refused' });
  await limits.count(checkKey, now, 'check');
  return answer(200, { name: (await nameTaken(env.DB, username)) ? 'taken' : 'free' });
}

async function signup(request: Request, env: AccountEnv, now: number): Promise<Answer> {
  const limits = new Limits(env.DB);
  const signupKey = `ip:${address(request)}:signup`;
  const wait = await limits.wait(signupKey, now);
  if (wait > 0) return waitFor(wait);

  const body = await readJson(request);
  if (body === 'big') return answer(413);
  if (!body) return invalid();
  const username = usernameOf(body.username);
  if (!USERNAME.test(username) || !isKey(body.key) || !isObject(body.recovery)) return invalid();
  if (!nameAllowed(username)) return answer(400, { error: 'name' });
  let save: string | null = null;
  if (body.progress !== undefined) {
    save = validSave(JSON.stringify({ progress: body.progress, savedAt: body.savedAt }), true);
    if (!save) return invalid();
  }
  const retire = typeof body.code === 'string' && PROGRESS_CODE.test(body.code) ? body.code : null;

  const salt = newSalt();
  const row: NewAccount = {
    id: toBase64url(randomBytes(16)),
    salt,
    hash: await hashPassword(body.key, salt, env.PEPPER),
    kind: '',
    recoverySalt: null,
    recoveryHash: null,
    sealed: null,
    lastStep: null,
  };
  let recoveryCode: string | undefined;
  const recovery = body.recovery;
  if (recovery.kind === 'code') {
    recoveryCode = newRecoveryCode();
    row.kind = 'code';
    row.recoverySalt = newSalt();
    row.recoveryHash = await hashRecoveryCode(recoveryCode, row.recoverySalt);
  } else if (recovery.kind === 'totp' && typeof recovery.secret === 'string' && TOTP_SECRET.test(recovery.secret) && typeof recovery.code === 'string') {
    const step = await checkTotp(recovery.secret, recovery.code, now, null);
    if (step === null) return answer(400, { error: 'totp' });
    row.kind = 'totp';
    row.sealed = await seal(recovery.secret, env.TOTP_KEY);
    row.lastStep = step;
  } else {
    return invalid();
  }

  await limits.count(signupKey, now, 'signup');
  if (await nameTaken(env.DB, username)) return answer(409, { error: 'taken' });

  // All or nothing. The progress goes first, since saves are what a full day's limit refuses; if any
  // later step fails, the earlier ones are undone, so the name and the old code are as they were.
  let made = false;
  try {
    if (save) await env.PROGRESS.put(`acct:${row.id}`, save);
    made = await insertAccount(env.DB, row, username, now);
    if (!made) {
      if (save) await env.PROGRESS.delete(`acct:${row.id}`);
      return answer(409, { error: 'taken' });
    }
    const token = await startSession(env.DB, row.id, now);
    // Only once the account holds the progress: from now on that code answers 410.
    if (retire) await env.PROGRESS.put(retire, RETIRED);
    return answer(201, { username, token, ...(recoveryCode ? { recoveryCode } : {}) });
  } catch {
    if (made) {
      await env.DB.prepare('DELETE FROM sessions WHERE account_id = ?1').bind(row.id).run();
      await env.DB.prepare('DELETE FROM accounts WHERE id = ?1').bind(row.id).run();
    }
    if (save) await env.PROGRESS.delete(`acct:${row.id}`);
    return busy();
  }
}

const nameTaken = async (db: D1, username: string) =>
  (await db.prepare('SELECT 1 AS found FROM accounts WHERE username = ?1').bind(username).first<{ found: number }>()) !== null;

interface NewAccount {
  id: string;
  salt: string;
  hash: string;
  kind: string;
  recoverySalt: string | null;
  recoveryHash: string | null;
  sealed: string | null;
  lastStep: number | null;
}

/** False when someone else took the name in the meantime. */
async function insertAccount(db: D1, row: NewAccount, username: string, now: number): Promise<boolean> {
  const inserted = await db.prepare(
    `INSERT INTO accounts (id, username, hash_version, salt, password_hash, recovery_kind, recovery_salt, recovery_hash, totp_sealed, totp_last_step, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11) ON CONFLICT DO NOTHING`,
  ).bind(row.id, username, HASH_VERSION, row.salt, row.hash, row.kind, row.recoverySalt, row.recoveryHash, row.sealed, row.lastStep, now).run();
  return inserted.meta.changes === 1;
}

async function signin(request: Request, env: AccountEnv, now: number): Promise<Answer> {
  const body = await readJson(request);
  if (body === 'big') return answer(413);
  if (!body || !isKey(body.key)) return invalid();
  const username = usernameOf(body.username);
  const limits = new Limits(env.DB);
  const ipKey = `ip:${address(request)}`;
  const userKey = USERNAME.test(username) ? `user:${username}:signin` : null;
  const wait = Math.max(await limits.wait(ipKey, now), userKey ? await limits.wait(userKey, now) : 0);
  if (wait > 0) return waitFor(wait);

  const account = userKey
    ? await env.DB.prepare('SELECT id, salt, password_hash FROM accounts WHERE username = ?1').bind(username).first<{ id: string; salt: string; password_hash: string }>()
    : null;
  // Hash even when there is no such account, so both answers take the same time.
  const hash = await hashPassword(body.key, account?.salt ?? 'no-account', env.PEPPER);
  if (!account || !sameBytes(hash, account.password_hash)) {
    await limits.count(ipKey, now, 'address');
    if (userKey) await limits.count(userKey, now, 'signin');
    return wrong();
  }
  await limits.clear(userKey!);
  return answer(200, { username, token: await startSession(env.DB, account.id, now) });
}

interface AccountRow {
  id: string;
  recovery_kind: 'code' | 'totp';
  recovery_salt: string | null;
  recovery_hash: string | null;
  totp_sealed: string | null;
  totp_last_step: number | null;
}

async function reset(request: Request, env: AccountEnv, now: number): Promise<Answer> {
  const body = await readJson(request);
  if (body === 'big') return answer(413);
  if (!body || !isKey(body.key) || typeof body.recovery !== 'string') return invalid();
  const username = usernameOf(body.username);
  const limits = new Limits(env.DB);
  const ipKey = `ip:${address(request)}`;
  const userKey = USERNAME.test(username) ? `user:${username}:reset` : null;
  const wait = Math.max(await limits.wait(ipKey, now), userKey ? await limits.wait(userKey, now) : 0);
  if (wait > 0) return waitFor(wait);

  const account = userKey
    ? await env.DB.prepare('SELECT id, recovery_kind, recovery_salt, recovery_hash, totp_sealed, totp_last_step FROM accounts WHERE username = ?1')
        .bind(username)
        .first<AccountRow>()
    : null;
  const salt = newSalt();
  const hash = await hashPassword(body.key, salt, env.PEPPER);
  let done = false;
  let recoveryCode: string | undefined;

  if (account?.recovery_kind === 'code' && account.recovery_salt && account.recovery_hash) {
    const typed = normalizeRecoveryCode(body.recovery);
    if (typed && sameBytes(await hashRecoveryCode(typed, account.recovery_salt), account.recovery_hash)) {
      recoveryCode = newRecoveryCode();
      const recoverySalt = newSalt();
      // Only if the code is still the one just checked: a code works once, even for two racing resets.
      const res = await env.DB.prepare(
        'UPDATE accounts SET salt = ?2, password_hash = ?3, hash_version = ?4, recovery_salt = ?5, recovery_hash = ?6 WHERE id = ?1 AND recovery_hash = ?7',
      )
        .bind(account.id, salt, hash, HASH_VERSION, recoverySalt, await hashRecoveryCode(recoveryCode, recoverySalt), account.recovery_hash)
        .run();
      done = res.meta.changes === 1;
    }
  } else if (account?.recovery_kind === 'totp' && account.totp_sealed) {
    const step = await checkTotp(await unseal(account.totp_sealed, env.TOTP_KEY), body.recovery, now, account.totp_last_step);
    if (step !== null) {
      const res = await env.DB.prepare(
        'UPDATE accounts SET salt = ?2, password_hash = ?3, hash_version = ?4, totp_last_step = ?5 WHERE id = ?1 AND (totp_last_step IS NULL OR totp_last_step < ?5)',
      )
        .bind(account.id, salt, hash, HASH_VERSION, step)
        .run();
      done = res.meta.changes === 1;
    }
  }

  if (!account || !done) {
    await limits.count(ipKey, now, 'address');
    if (userKey) await limits.count(userKey, now, 'reset');
    return wrong();
  }
  // A new password signs out every phone.
  await env.DB.prepare('DELETE FROM sessions WHERE account_id = ?1').bind(account.id).run();
  await limits.clear(`user:${username}:reset`);
  await limits.clear(`user:${username}:signin`);
  const token = await startSession(env.DB, account.id, now);
  return answer(200, { username, token, ...(recoveryCode ? { recoveryCode } : {}) });
}

/**
 * Deletes the signed-in account: its row, saved progress, sign-ins and guess counts. It asks for the
 * password again, so a borrowed phone can't do it; wrong ones count with the sign-in tries.
 */
async function remove(request: Request, env: AccountEnv, now: number): Promise<Answer> {
  const id = await sessionAccount(request, env.DB, now);
  if (!id) return signedOut();
  const body = await readJson(request);
  if (body === 'big') return answer(413);
  if (!body || !isKey(body.key)) return invalid();
  const account = await env.DB.prepare('SELECT username, salt, password_hash FROM accounts WHERE id = ?1')
    .bind(id)
    .first<{ username: string; salt: string; password_hash: string }>();
  if (!account) return signedOut();
  const limits = new Limits(env.DB);
  const ipKey = `ip:${address(request)}`;
  const userKey = `user:${account.username}:signin`;
  const wait = Math.max(await limits.wait(ipKey, now), await limits.wait(userKey, now));
  if (wait > 0) return waitFor(wait);
  if (!sameBytes(await hashPassword(body.key, account.salt, env.PEPPER), account.password_hash)) {
    await limits.count(ipKey, now, 'address');
    await limits.count(userKey, now, 'signin');
    return wrong();
  }
  // Other phones first, so none can save again behind the deletion. The account goes last: if a step
  // fails, this phone is still signed in and can try again.
  await env.DB.prepare('DELETE FROM sessions WHERE account_id = ?1 AND token_hash <> ?2').bind(id, await tokenHash(bearer(request)!)).run();
  await env.PROGRESS.delete(`acct:${id}`);
  await limits.clear(userKey);
  await limits.clear(`user:${account.username}:reset`);
  await env.DB.prepare('DELETE FROM sessions WHERE account_id = ?1').bind(id).run();
  await env.DB.prepare('DELETE FROM accounts WHERE id = ?1').bind(id).run();
  return answer(204);
}

async function progress(request: Request, env: AccountEnv, now: number): Promise<Answer> {
  if (request.method !== 'GET' && request.method !== 'PUT') return answer(405);
  const id = await sessionAccount(request, env.DB, now);
  if (!id) return signedOut();
  if (request.method === 'GET') {
    const saved = await env.PROGRESS.get(`acct:${id}`);
    return saved === null ? answer(404) : { status: 200, raw: saved };
  }
  const raw = await readBody(request);
  if (raw === undefined) return answer(413);
  const save = validSave(raw, true);
  if (!save) return invalid();
  await env.PROGRESS.put(`acct:${id}`, save);
  return answer(204);
}

export async function account(action: string, request: Request, env: AccountEnv, nowS: number): Promise<Answer> {
  if (action === 'progress') return progress(request, env, nowS);
  if (request.method !== 'POST') return answer(405);
  switch (action) {
    case 'check':
      return check(request, env, nowS);
    case 'signup':
      return signup(request, env, nowS);
    case 'signin':
      return signin(request, env, nowS);
    case 'reset':
      return reset(request, env, nowS);
    case 'delete':
      return remove(request, env, nowS);
    case 'signout': {
      const token = bearer(request);
      if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?1').bind(await tokenHash(token)).run();
      return answer(204);
    }
    default:
      return answer(404);
  }
}
