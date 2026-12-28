import { useEffect, useState } from 'preact/hooks';
import { isCode, normalizeCode } from '../sync/code';
import type { Sync, SyncState, UseCodeResult } from '../sync/sync';

type Message = { kind: 'ok' | 'error'; text: string } | null;

const RESULT: Record<UseCodeResult, Message> = {
  loaded: { kind: 'ok', text: 'Welcome back! Your progress is loaded.' },
  same: { kind: 'ok', text: "That's already this phone's code." },
  'not-found': { kind: 'error', text: 'No progress found for that code. Check the spelling.' },
  invalid: { kind: 'error', text: 'A progress code is three words and four numbers, like olive-tram-lantern-4821.' },
  offline: { kind: 'error', text: "Couldn't reach the internet. Try again when you're connected." },
  retired: { kind: 'error', text: "That code's progress now belongs to an account. Sign in to use it." },
};

function when(iso: string): string {
  return new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

function savedLine(state: SyncState): string {
  if (state.status === 'saved' && state.savedAt) return `Saved online ${when(state.savedAt)}.`;
  if (state.status === 'offline') return "Not saved online yet. It saves when you're connected.";
  return 'Saving online…';
}

/** Signed in: the account, how saving is going, and Sign out (after a confirm). */
function SignedIn({ state, signOut }: { state: SyncState; signOut: () => Promise<void> }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    await signOut();
    setBusy(false);
    setConfirming(false);
  }

  return (
    <div class="progress-code">
      <p class="signed-in">{`Signed in as ${state.username}`}</p>
      {state.status === 'signed-out' ? (
        <>
          <p class="msg error" role="alert">
            Please sign in again. Your progress is safe on this phone.
          </p>
          <a class="btn" href="#/account/signin">
            Sign in
          </a>
        </>
      ) : (
        <small>{savedLine(state)}</small>
      )}
      {confirming ? (
        <div class="confirm calm" role="group" aria-label="Confirm signing out">
          <p>Sign out on this phone? Your progress stays here, saved under a new progress code. You can sign in again any time.</p>
          <button type="button" class="btn" disabled={busy} onClick={confirm}>
            Sign out
          </button>
          <button type="button" class="btn quiet" onClick={() => setConfirming(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <button type="button" class="btn quiet" onClick={() => setConfirming(true)}>
          Sign out…
        </button>
      )}
      {state.status !== 'signed-out' && (
        <a class="delete-account" href="#/account/delete">
          Delete account
        </a>
      )}
    </div>
  );
}

/**
 * Your progress, online: signed in, the account; otherwise the progress code with Copy, a way to load
 * another phone's code, and the way to make an account or sign in.
 */
export function ProgressCode({ sync, signOut }: { sync: Sync; signOut: () => Promise<void> }) {
  const [state, setState] = useState(sync.state());
  const [entering, setEntering] = useState(false);
  const [typed, setTyped] = useState('');
  const [asking, setAsking] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  useEffect(() => {
    // Read again on starting to listen: a change may have landed after the first draw.
    setState(sync.state());
    return sync.subscribe(() => setState(sync.state()));
  }, [sync]);
  if (state.status === 'off' || (!state.code && !state.username)) return null;
  if (state.username) return <SignedIn state={state} signOut={signOut} />;
  const retired = state.status === 'retired';

  async function copy() {
    try {
      await navigator.clipboard?.writeText(state.code);
      setCopied(true);
    } catch {
      // No clipboard: the code is selectable text, so she can copy it by hand.
    }
  }

  function check() {
    const code = normalizeCode(typed);
    setMessage(null);
    if (!isCode(code)) return setMessage(RESULT.invalid);
    setAsking(code);
  }

  async function load() {
    setBusy(true);
    const result = await sync.useCode(asking);
    setBusy(false);
    setAsking('');
    setMessage(RESULT[result]);
    if (result === 'loaded' || result === 'same') {
      setEntering(false);
      setTyped('');
    }
  }

  return (
    <div class="progress-code">
      <div class="code-row">
        <code class="code">{state.code}</code>
        <button type="button" class="btn quiet" onClick={copy}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <small>Your progress code. Enter it on another phone to pick up where you left off.</small>
      {retired ? (
        <p class="msg error" role="alert">
          This progress now belongs to an account. Sign in to keep going.
        </p>
      ) : (
        <small>{savedLine(state)}</small>
      )}
      <div class="account-links">
        {!retired && (
          <a class="btn" href="#/account/new">
            Make an account
          </a>
        )}
        <a class="btn" href="#/account/signin">
          Sign in
        </a>
      </div>

      {!entering ? (
        <button type="button" class="btn quiet" onClick={() => setEntering(true)}>
          Use a code from another phone…
        </button>
      ) : (
        <form
          class="code-form"
          onSubmit={(e) => {
            e.preventDefault();
            check();
          }}
        >
          <label for="progress-code">Progress code</label>
          <input
            id="progress-code"
            type="text"
            value={typed}
            placeholder="olive-tram-lantern-4821"
            autocomplete="off"
            autocapitalize="off"
            spellcheck={false}
            onInput={(e) => setTyped((e.currentTarget as HTMLInputElement).value)}
          />
          <button type="submit" class="btn">
            Load
          </button>
        </form>
      )}

      {asking && (
        <div class="confirm" role="group" aria-label="Confirm loading a code">
          <p>
            Load the progress saved under <strong>{asking}</strong> on this phone? This phone's progress stays saved under{' '}
            <strong>{state.code}</strong>, so you can switch back.
          </p>
          <button type="button" class="btn" disabled={busy} onClick={load}>
            Load it
          </button>
          <button type="button" class="btn quiet" onClick={() => setAsking('')}>
            Cancel
          </button>
        </div>
      )}

      {message && (
        <p class={`msg ${message.kind}`} role={message.kind === 'error' ? 'alert' : 'status'}>
          {message.text}
        </p>
      )}
    </div>
  );
}
