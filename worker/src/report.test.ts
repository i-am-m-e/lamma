import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { testDb } from '../test/d1';
import { handle, type Env } from './index';

const APP = 'https://i-am-m-e.github.io';
const MAILER = 'https://script.example/exec';
const T = Date.parse('2026-12-28T10:00:00Z');
const DAY = 86_400_000;

type Mail = { to: string; name: string; subject: string; body: string; replyTo?: string };
let env: Env;
let mails: Mail[];
/** Google's side: the real script, with a pretend mailbox. */
let mailer: (body: string) => string;
const outside = vi.fn(async (url: string, init: RequestInit) => {
  expect(url).toBe(MAILER);
  return new Response(mailer(String(init.body)));
});

beforeEach(() => {
  mails = [];
  const google = {
    MailApp: { sendEmail: (m: Mail) => void mails.push(m) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (text: string) => ({ text, setMimeType: () => ({ text }) }) },
    console: { error: () => {} },
    doPost: undefined as unknown as (e: unknown) => { text: string },
  };
  runInNewContext(readFileSync(resolve(process.cwd(), 'worker/google/report-mail.gs'), 'utf8'), google);
  mailer = (body) => google.doPost({ postData: { contents: body } }).text;
  env = { PROGRESS: { get: async () => null, put: async () => {} }, DB: testDb(), PEPPER: 'p', TOTP_KEY: 't', REPORT_URL: MAILER };
  vi.stubGlobal('fetch', outside);
});
afterEach(() => {
  vi.unstubAllGlobals();
  outside.mockClear();
});

const report = { page: 'Unit 1, lesson 1', message: 'The clip says the wrong word.', details: 'Page: Unit 1\nDevice: iPhone' };
const send = (body: unknown = report, { ip = '1.2.3.4', now = T, method = 'POST' } = {}) =>
  handle(
    new Request('https://store.example/v1/report', {
      method,
      headers: { origin: APP, 'content-type': 'application/json', 'cf-connecting-ip': ip },
      ...(method === 'POST' ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
    }),
    env,
    now,
  );

describe('a problem report', () => {
  test('arrives as an email with her words first, then the details', async () => {
    const res = await send();
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe(APP);
    expect(mails).toHaveLength(1);
    expect(mails[0].to).toBe('endless.prairie.skies@gmail.com');
    expect(mails[0].subject).toBe('Lamma problem: Unit 1, lesson 1');
    expect(mails[0].body).toMatch(/^The clip says the wrong word\.\n[\s\S]*Page: Unit 1\nDevice: iPhone/);
    expect(mails[0].replyTo).toBeUndefined();
    expect(mails[0].body).toContain('No reply address was given');
  });

  test('with her email address, a reply goes to her', async () => {
    expect((await send({ ...report, replyTo: ' mai@example.com ' })).status).toBe(204);
    expect(mails[0].replyTo).toBe('mai@example.com');
    expect(mails[0].body).toContain('mai@example.com');
  });

  test('nothing from the internet address or the report is kept, but a count', async () => {
    await send();
    const rows = (env.DB as ReturnType<typeof testDb>).raw.prepare('SELECT key, failures FROM attempts ORDER BY key').all();
    expect(rows.map((r) => ({ ...r }))).toEqual([
      { key: 'ip:1.2.3.4:report', failures: 1 },
      { key: 'reports', failures: 1 },
    ]);
    expect(JSON.stringify(rows)).not.toContain('clip');
  });

  test.each([
    ['no words', { ...report, message: '   ' }],
    ['too many words', { ...report, message: 'x'.repeat(2001) }],
    ['details too long', { ...report, details: 'x'.repeat(4001) }],
    ['no page', { ...report, page: undefined }],
    ['an unknown kind', { ...report, kind: 'advert' }],
    ['a broken address', { ...report, replyTo: 'mai at example' }],
    ['two addresses', { ...report, replyTo: 'a@example.com, b@example.com' }],
    ['not JSON', '{nope'],
  ])('is refused with %s, and nothing is sent', async (_, body) => {
    const res = await send(body);
    expect(res.status).toBe(400);
    expect(mails).toEqual([]);
  });

  test('feedback has its own subject, and needs no page', async () => {
    const res = await send({ kind: 'feedback', message: 'I love the riddles.', details: 'Device: iPhone' });
    expect(res.status).toBe(204);
    expect(mails[0].subject).toBe('Lamma feedback');
    expect(mails[0].body).toMatch(/^I love the riddles\.\n[\s\S]*Device: iPhone$/);
  });

  test('feedback and problems share the ten a day', async () => {
    for (let i = 0; i < 10; i++) await send(i % 2 ? report : { kind: 'feedback', message: 'Hm', details: 'x' });
    expect((await send({ kind: 'feedback', message: 'Hm', details: 'x' })).status).toBe(429);
  });

  test('a line break in the page never reaches the subject', async () => {
    await send({ ...report, page: 'Today\r\nBcc: x@example.com' });
    expect(mails[0].subject).not.toMatch(/[\r\n]/);
  });

  test('ten a day from one address, then a wait; other people are not held up', async () => {
    for (let i = 0; i < 10; i++) expect((await send()).status).toBe(204);
    const res = await send();
    expect(res.status).toBe(429);
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await send(report, { ip: '5.6.7.8' })).status).toBe(204);
    expect((await send(report, { now: T + DAY })).status).toBe(204);
  });

  test('eighty a day in all, inside what Google allows', async () => {
    for (let i = 0; i < 80; i++) expect((await send(report, { ip: `9.9.9.${i}` })).status).toBe(204);
    expect((await send(report, { ip: '1.1.1.1' })).status).toBe(429);
    expect(mails).toHaveLength(80);
  });

  test.each([
    ['Google shows an error page', async () => new Response('<html>Error</html>')],
    ['the script could not send', async () => new Response('{"sent":false}')],
    ['Google does not answer', async () => Promise.reject(new Error('timeout'))],
    ['Google refuses', async () => new Response('{"sent":true}', { status: 403 })],
  ])('when %s, the app is told it was not sent', async (_, answer) => {
    outside.mockImplementationOnce(answer as never);
    const res = await send();
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'unsent' });
  });

  test('before the mailbox is set up, it says so', async () => {
    env = { ...env, REPORT_URL: undefined };
    const res = await send();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'off' });
    expect(outside).not.toHaveBeenCalled();
  });

  test('the browser may ask first, and nothing can be read back', async () => {
    expect((await send(null, { method: 'OPTIONS' })).status).toBe(204);
    expect((await send(null, { method: 'GET' })).status).toBe(405);
  });
});

test('Google\'s script answers a broken request instead of failing', () => {
  expect(JSON.parse(mailer('{nope'))).toEqual({ sent: false });
  expect(JSON.parse(mailer('{"subject":1}'))).toEqual({ sent: false });
  expect(mails).toEqual([]);
});
