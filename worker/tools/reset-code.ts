/**
 * For someone who has lost both their password and their recovery method: gives them a new one-time
 * recovery code. Run it on the owner's Mac (see docs/reset-codes.md):
 *
 *   npm run reset-code -- <username>            the live accounts
 *   npm run reset-code -- <username> --local    the local copy that `wrangler dev` uses, for trying it out
 *
 * It works through the owner's own Cloudflare sign-in. The server has no address for it and the app
 * doesn't include it, so nobody can reach it from outside. Only the code's salted hash is stored.
 */
import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { createInterface, type Interface } from 'node:readline/promises';
import { parseArgs, promisify } from 'node:util';
import { hashRecoveryCode, newRecoveryCode, newSalt } from '../src/secrets.ts';

export type Row = Record<string, unknown>;

export interface Tools {
  /** Runs statements separated by ';' and returns each one's rows. */
  query(sql: string): Promise<Row[][]>;
  ask(question: string): Promise<string>;
  say(line: string): void;
}

// The same rule as the server's. It also keeps anything else out of the SQL below.
const USERNAME = /^[a-z0-9._-]{3,20}$/;
const ID = /^[A-Za-z0-9_-]+$/;
const tidy = (text: string) => text.trim().toLowerCase();

/** Looks the account up, asks for its username again, then swaps in a new code. True if it did. */
export async function resetCode(typed: string, { query, ask, say }: Tools): Promise<boolean> {
  const username = tidy(typed);
  if (!USERNAME.test(username)) {
    say("That can't be a username: they are 3 to 20 letters or numbers, and may use . _ or -");
    return false;
  }
  const [[account]] = await query(`SELECT id, recovery_kind, created_at FROM accounts WHERE username = '${username}'`);
  if (!account || !ID.test(String(account.id))) {
    say(`No account called ${username}. Check the spelling with them.`);
    return false;
  }

  const app = account.recovery_kind === 'totp';
  const made = new Date(Number(account.created_at) * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  say('');
  say(`Account:            ${username}`);
  say(`Made on:            ${made}`);
  say(`Recovery method:    ${app ? 'an authenticator app' : 'a recovery code'}`);
  say('');
  say(`A new one-time code will replace their ${app ? 'authenticator app, which will no longer reset the password' : 'old recovery code'}.`);
  say('Their password and progress stay as they are until they use it.');
  say('');
  say('Be sure who is asking: whoever has the code can take over the account.');
  say('Check with them in person, on a call, or in a chat you already had with them.');
  say('');
  if (tidy(await ask('Type the username again to go ahead, or press Return to stop: ')) !== username) {
    say('Nothing was changed.');
    return false;
  }

  const code = newRecoveryCode();
  const salt = newSalt();
  // The new code may be tried at once, even if wrong ones had made them wait.
  const [changed] = await query(
    `UPDATE accounts SET recovery_kind = 'code', recovery_salt = '${salt}', recovery_hash = '${await hashRecoveryCode(code, salt)}', ` +
      `totp_sealed = NULL, totp_last_step = NULL WHERE id = '${account.id}' AND username = '${username}' RETURNING username; ` +
      `DELETE FROM attempts WHERE key = 'user:${username}:reset'`,
  );
  if (changed.length !== 1) {
    say('Nothing was changed: that account is no longer there.');
    return false;
  }
  say('');
  say(`One-time code for ${username}:   ${code}`);
  say('');
  say('Send it privately. They open this page and type their username, the code and a new password:');
  say('  https://i-am-m-e.github.io/lamma/#/account/forgot');
  say('Lamma then shows them a new recovery code of their own to keep.');
  say('');
  say("This code won't be shown again. If it gets lost or goes to the wrong person, run this again to replace it.");
  return true;
}

/** Runs the SQL with Cloudflare's own tool, signed in as whoever is at this Mac. */
function cloudflare(where: string[]): Tools['query'] {
  return async (sql) => {
    const args = ['-y', 'wrangler@4', 'd1', 'execute', 'lamma-accounts', ...where, '--json', '--command', sql];
    const { stdout } = await promisify(execFile)('npx', args, { cwd: resolve(import.meta.dirname, '..') });
    return (JSON.parse(stdout) as { results: Row[] }[]).map((r) => r.results ?? []);
  };
}

async function main(): Promise<boolean> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { local: { type: 'boolean', default: false }, 'persist-to': { type: 'string' } },
  });
  const say = (line: string) => console.log(line);
  if (positionals.length > 1) {
    say('One username at a time, please.');
    return false;
  }
  const local = ['--local', ...(values['persist-to'] ? ['--persist-to', resolve(values['persist-to'])] : [])];
  // Opened at the first question. No answer (Control-D, or nothing left to read) counts as "stop".
  let rl: Interface | undefined;
  let ended = false;
  const ask = async (question: string): Promise<string> => {
    const lines = (rl ??= createInterface({ input: process.stdin, output: process.stdout }));
    if (ended) return '';
    const end = new Promise<string>((done) =>
      lines.once('close', () => {
        ended = true;
        say('');
        done('');
      }),
    );
    return Promise.race([lines.question(question), end]);
  };
  try {
    say(values.local ? 'Looking in the LOCAL copy (not real accounts)…' : 'Looking in the LIVE accounts…');
    return await resetCode(positionals[0] ?? (await ask('Username: ')), { query: cloudflare(values.local ? local : ['--remote']), ask, say });
  } catch (e) {
    const { stdout = '', stderr = '', message = '' } = e as { stdout?: string; stderr?: string; message?: string };
    say("Something went wrong, so no code was given. It's safe to run this again.");
    if (/CLOUDFLARE_API_TOKEN|not logged in|authenticat/i.test(stdout + stderr)) say('Sign in to Cloudflare first:  npx wrangler@4 login');
    else say((stderr || stdout || message).trim().split('\n').slice(-6).join('\n'));
    return false;
  } finally {
    rl?.removeAllListeners('close');
    rl?.close();
  }
}

if (import.meta.main) process.exitCode = (await main()) ? 0 : 1;
