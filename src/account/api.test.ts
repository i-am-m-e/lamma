import { describe, expect, test, vi } from 'vitest';
import { checkName, deleteAccount, resetPassword, signIn, signOut, signUp, type ApiDeps } from './api';
import { passwordKey } from './keys';

const URL = 'https://store.example';
const TOKEN = 't'.repeat(43);

function deps(status: number, body?: unknown) {
  const fetch = vi.fn(async (_input: string, _init?: RequestInit) =>
    new Response(body === undefined ? null : JSON.stringify(body), { status }),
  );
  const d: ApiDeps = { url: URL, fetch, rounds: 1000 };
  const sent = () => JSON.parse(String(fetch.mock.calls[0][1]?.body));
  return { d, fetch, sent };
}

describe('making an account', () => {
  test('sends the username in lower case and the password key, never the password', async () => {
    const { d, fetch, sent } = deps(201, { username: 'dina_k', token: TOKEN, recoveryCode: 'K7PQ-3MXD-9TRA-WH2C' });
    const r = await signUp(d, { username: ' Dina_K ', password: 'tea with tata', recovery: { kind: 'code' }, code: 'olive-tram-lantern-4821' });
    expect(r).toEqual({ ok: true, username: 'dina_k', token: TOKEN, recoveryCode: 'K7PQ-3MXD-9TRA-WH2C' });
    expect(fetch.mock.calls[0][0]).toBe(`${URL}/v1/account/signup`);
    expect(fetch.mock.calls[0][1]?.method).toBe('POST');
    expect(sent()).toEqual({
      username: 'dina_k',
      key: await passwordKey('dina_k', 'tea with tata', 1000),
      recovery: { kind: 'code' },
      code: 'olive-tram-lantern-4821',
    });
    expect(String(fetch.mock.calls[0][1]?.body)).not.toContain('tea with tata');
  });

  test('a taken name, a wrong authenticator code and a wait come back as such', async () => {
    const input = { username: 'dina_k', password: 'tea with tata', recovery: { kind: 'code' } as const };
    expect(await signUp(deps(409, { error: 'taken' }).d, input)).toEqual({ ok: false, error: 'taken' });
    expect(await signUp(deps(400, { error: 'totp' }).d, input)).toEqual({ ok: false, error: 'totp' });
    expect(await signUp(deps(400, { error: 'name' }).d, input)).toEqual({ ok: false, error: 'name' });
    expect(await signUp(deps(400, { error: 'invalid' }).d, input)).toEqual({ ok: false, error: 'invalid' });
    expect(await signUp(deps(429, { error: 'wait', retryAfter: 240 }).d, input)).toEqual({ ok: false, error: 'wait', waitS: 240 });
  });
});

describe('checking a username', () => {
  test('asks the store with the name in lower case, and gives its answer', async () => {
    const { d, fetch, sent } = deps(200, { name: 'taken' });
    expect(await checkName(d, ' Dina_K ')).toBe('taken');
    expect(fetch.mock.calls[0][0]).toBe(`${URL}/v1/account/check`); // the name is never in the address
    expect(sent()).toEqual({ username: 'dina_k' });
    expect(await checkName(deps(200, { name: 'free' }).d, 'dina_k')).toBe('free');
    expect(await checkName(deps(200, { name: 'refused' }).d, 'dina_k')).toBe('refused');
  });

  test('anything else is "unknown", so signing up decides', async () => {
    const offline: ApiDeps = { url: URL, fetch: async () => Promise.reject(new TypeError('Failed to fetch')) };
    expect(await checkName(offline, 'dina_k')).toBe('unknown');
    expect(await checkName(deps(429, { error: 'wait', retryAfter: 60 }).d, 'dina_k')).toBe('unknown');
    expect(await checkName(deps(404).d, 'dina_k')).toBe('unknown'); // a store from before this check
    expect(await checkName(deps(200, { name: 'odd' }).d, 'dina_k')).toBe('unknown');
  });

  test('a name that is not finished, or has a swear word, is never sent', async () => {
    const { d, fetch } = deps(200, { name: 'free' });
    expect(await checkName(d, 'ab')).toBe('unknown');
    expect(await checkName(d, 'sh1t_head')).toBe('refused');
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('signing in', () => {
  test('a right password gives a token', async () => {
    const { d, sent } = deps(200, { username: 'dina_k', token: TOKEN });
    expect(await signIn(d, 'Dina_K', 'tea with tata')).toEqual({ ok: true, username: 'dina_k', token: TOKEN });
    expect(sent()).toEqual({ username: 'dina_k', key: await passwordKey('dina_k', 'tea with tata', 1000) });
  });

  test('a wrong one says so', async () => {
    expect(await signIn(deps(401, { error: 'wrong' }).d, 'dina_k', 'nope nope')).toEqual({ ok: false, error: 'wrong' });
  });

  test('no connection, or the store failing, is offline', async () => {
    const d: ApiDeps = { url: URL, fetch: async () => Promise.reject(new TypeError('Failed to fetch')), rounds: 1000 };
    expect(await signIn(d, 'dina_k', 'tea with tata')).toEqual({ ok: false, error: 'offline' });
    expect(await signIn(deps(500).d, 'dina_k', 'tea with tata')).toEqual({ ok: false, error: 'offline' });
  });

  test('a username that cannot exist is wrong, without asking the store', async () => {
    const { d, fetch } = deps(200, {});
    expect(await signIn(d, 'a b', 'tea with tata')).toEqual({ ok: false, error: 'wrong' });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('a forgotten password', () => {
  test('sends the recovery as typed and the new password key', async () => {
    const { d, sent } = deps(200, { username: 'dina_k', token: TOKEN, recoveryCode: 'AAAA-BBBB-CCCC-DDDD' });
    const r = await resetPassword(d, 'dina_k', 'k7pq 3mxd 9tra wh2c', 'a new password');
    expect(r).toEqual({ ok: true, username: 'dina_k', token: TOKEN, recoveryCode: 'AAAA-BBBB-CCCC-DDDD' });
    expect(sent()).toEqual({ username: 'dina_k', recovery: 'k7pq 3mxd 9tra wh2c', key: await passwordKey('dina_k', 'a new password', 1000) });
  });
});

describe('signing out', () => {
  test('sends the token', async () => {
    const { d, fetch } = deps(204);
    await signOut(d, TOKEN);
    expect(fetch.mock.calls[0][0]).toBe(`${URL}/v1/account/signout`);
    expect(new Headers(fetch.mock.calls[0][1]?.headers).get('authorization')).toBe(`Bearer ${TOKEN}`);
  });

  test('never throws, even offline', async () => {
    await expect(signOut({ url: URL, fetch: async () => Promise.reject(new TypeError('offline')) }, TOKEN)).resolves.toBeUndefined();
  });
});

describe('deleting an account', () => {
  test('sends the token and the password key, never the password', async () => {
    const { d, fetch, sent } = deps(204);
    expect(await deleteAccount(d, 'dina_k', TOKEN, 'tea with tata')).toEqual({ ok: true });
    expect(fetch.mock.calls[0][0]).toBe(`${URL}/v1/account/delete`);
    expect(new Headers(fetch.mock.calls[0][1]?.headers).get('authorization')).toBe(`Bearer ${TOKEN}`);
    expect(sent()).toEqual({ key: await passwordKey('dina_k', 'tea with tata', 1000) });
  });

  test('a wrong password, an ended sign-in, a wait and no connection are told apart', async () => {
    const go = (d: ApiDeps) => deleteAccount(d, 'dina_k', TOKEN, 'nope nope');
    expect(await go(deps(401, { error: 'wrong' }).d)).toEqual({ ok: false, error: 'wrong' });
    expect(await go(deps(401, { error: 'signed-out' }).d)).toEqual({ ok: false, error: 'signed-out' });
    expect(await go(deps(429, { error: 'wait', retryAfter: 60 }).d)).toEqual({ ok: false, error: 'wait', waitS: 60 });
    expect(await go(deps(500).d)).toEqual({ ok: false, error: 'offline' });
    expect(await go({ url: URL, fetch: async () => Promise.reject(new TypeError('offline')), rounds: 1000 })).toEqual({ ok: false, error: 'offline' });
  });
});
