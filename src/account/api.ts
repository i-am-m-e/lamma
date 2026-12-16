/**
 * The phone's side of accounts: turns the password into its key (keys.ts) and calls the store.
 * Every answer is { ok: true, … } or { ok: false, error }, never a thrown error.
 */
import type { Progress } from '../domain/progress';
import { checkUsername, passwordKey, ROUNDS } from './keys';

export type AccountError = 'taken' | 'wrong' | 'wait' | 'offline' | 'invalid' | 'totp';
export type Failure = { ok: false; error: AccountError; waitS?: number };
export type Signed = { ok: true; username: string; token: string; recoveryCode?: string };
export type Recovery = { kind: 'code' } | { kind: 'totp'; secret: string; code: string };

export interface ApiDeps {
  url: string;
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
  /** PBKDF2 rounds; tests use fewer. */
  rounds?: number;
}

export interface SignUpInput {
  username: string;
  password: string;
  recovery: Recovery;
  progress?: Progress;
  savedAt?: string;
  /** The progress code the account takes over; it is retired. */
  code?: string;
}

/** What the screens call. The phone's own version also keeps sync in step (see index.ts). */
export interface AccountActions {
  signUp(input: { username: string; password: string; recovery: Recovery }): Promise<Signed | Failure>;
  signIn(username: string, password: string): Promise<Signed | Failure>;
  reset(username: string, recovery: string, password: string): Promise<Signed | Failure>;
  newSecret(): string;
  signOut(): Promise<void>;
}

const TIMEOUT = 15_000;

async function post(deps: ApiDeps, path: string, body: unknown, token?: string): Promise<Response | null> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT);
  try {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (token) headers.authorization = `Bearer ${token}`;
    return await deps.fetch(`${deps.url}${path}`, { method: 'POST', headers, body: JSON.stringify(body), signal: abort.signal });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function answer(res: Response | null): Promise<Signed | Failure> {
  if (!res) return { ok: false, error: 'offline' };
  let body: Record<string, unknown> = {};
  try {
    body = (await res.json()) ?? {};
  } catch {
    // No body, or not JSON.
  }
  if (res.ok && typeof body.username === 'string' && typeof body.token === 'string') {
    return {
      ok: true,
      username: body.username,
      token: body.token,
      ...(typeof body.recoveryCode === 'string' ? { recoveryCode: body.recoveryCode } : {}),
    };
  }
  switch (res.status) {
    case 409:
      return { ok: false, error: 'taken' };
    case 401:
      return { ok: false, error: 'wrong' };
    case 429:
      return { ok: false, error: 'wait', waitS: Number(body.retryAfter) || 60 };
    case 400:
      return { ok: false, error: body.error === 'totp' ? 'totp' : 'invalid' };
    default:
      return { ok: false, error: 'offline' };
  }
}

const keyFor = (deps: ApiDeps, username: string, password: string) => passwordKey(username, password, deps.rounds ?? ROUNDS);

export async function signUp(deps: ApiDeps, input: SignUpInput): Promise<Signed | Failure> {
  const username = checkUsername(input.username);
  if (!username) return { ok: false, error: 'invalid' };
  const { password: _password, ...rest } = input;
  const body = { ...rest, username, key: await keyFor(deps, username, input.password) };
  return answer(await post(deps, '/v1/account/signup', body));
}

export async function signIn(deps: ApiDeps, typedName: string, password: string): Promise<Signed | Failure> {
  const username = checkUsername(typedName);
  if (!username) return { ok: false, error: 'wrong' };
  return answer(await post(deps, '/v1/account/signin', { username, key: await keyFor(deps, username, password) }));
}

export async function resetPassword(deps: ApiDeps, typedName: string, recovery: string, password: string): Promise<Signed | Failure> {
  const username = checkUsername(typedName);
  if (!username) return { ok: false, error: 'wrong' };
  return answer(await post(deps, '/v1/account/reset', { username, recovery, key: await keyFor(deps, username, password) }));
}

/** Ends the session on the store. Best effort: the phone forgets the token either way. */
export async function signOut(deps: ApiDeps, token: string): Promise<void> {
  await post(deps, '/v1/account/signout', {}, token);
}
