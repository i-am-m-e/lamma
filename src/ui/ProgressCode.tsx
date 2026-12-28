import { useEffect, useState } from 'preact/hooks';
import { isCode, normalizeCode } from '../sync/code';
import type { DeleteCopyResult, Sync, SyncState, UseCodeResult } from '../sync/sync';

type Message = { kind: 'ok' | 'error'; text: string } | null;

const RESULT: Record<UseCodeResult, Message> = {
  loaded: { kind: 'ok', text: 'Welcome back! Your progress is loaded.' },
  same: { kind: 'ok', text: "That's already this phone's code." },
  'not-found': { kind: 'error', text: 'No progress found for that code. Check the spelling.' },
  invalid: { kind: 'error', text: 'A progress code is three words and four numbers, like olive-tram-lantern-4821.' },
  offline: { kind: 'error', text: "Couldn't reach the internet. Try again when you're connected." },
  retired: { kind: 'error', text: "That code's progress now belongs to an account. Sign in to use it." },
};

const NOT_DELETED: Record<Exclude<DeleteCopyResult, 'deleted'>, string> = {
  busy: "It couldn't be deleted right now. Please try again later.",
  offline: "Couldn't reach the internet. Try again when you're connected.",
};

function when(iso: string): string {
  return new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

function savedLine(state: SyncState): string {
  if (state.status === 'saved' && state.savedAt) return `Saved online ${when(state.savedAt)}.`;
  if (state.status === 'offline') return "Not saved online yet. It's safe on this phone, and Lamma will try again.";
  return 'Saving online…';
}

/** How saving online is going, kept up to date. */
export function useSyncState(sync: Sync): SyncState {
  const [state, setState] = useState(sync.state());
  useEffect(() => {
    // Read again on starting to listen: a change may have landed after the first draw.
    setState(sync.state());
    return sync.subscribe(() => setState(sync.state()));
  }, [sync]);
  return state;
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

/** Its online copy was deleted: the progress is only here until she turns saving back on. */
function Stopped({ sync }: { sync: Sync }) {
  const [busy, setBusy] = useState(false);

  async function resume() {
    setBusy(true);
    await sync.resume();
    setBusy(false);
  }

  return (
    <div class="progress-code">
      <p role="status">Saving online is off. Your progress is only on this phone.</p>
      <button type="button" class="btn quiet" disabled={busy} onClick={resume}>
        Save online again
      </button>
      <AccountLinks />
    </div>
  );
}

function AccountLinks({ make = true }: { make?: boolean }) {
  return (
    <div class="account-links">
      {make && (
        <a class="btn" href="#/account/new">
          Make an account
        </a>
      )}
      <a class="btn" href="#/account/signin">
        Sign in
      </a>
    </div>
  );
}

/** Deletes the online copy, after a confirm. Done, the whole part changes to Stopped. */
function DeleteCopy({ sync, code }: { sync: Sync; code: string }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function confirm() {
    setBusy(true);
    const r = await sync.deleteCopy();
    setBusy(false);
    if (r === 'deleted') return;
    setConfirming(false);
    setError(NOT_DELETED[r]);
  }

  if (confirming)
    return (
      <div class="confirm" role="group" aria-label="Confirm deleting the online copy">
        <p>
          Delete the copy of your progress saved online? Your progress stays on this phone, but <strong>{code}</strong> stops
          working, so other phones can't load it. It can't be undone.
        </p>
        <button type="button" class="btn danger" disabled={busy} onClick={confirm}>
          Delete it
        </button>
        <button type="button" class="btn quiet" onClick={() => setConfirming(false)}>
          Keep it
        </button>
      </div>
    );
  return (
    <>
      <button
        type="button"
        class="delete-account"
        onClick={() => {
          setError('');
          setConfirming(true);
        }}
      >
        Delete my online copy
      </button>
      {error && (
        <p class="msg error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

/**
 * Your progress, online: signed in, the account; otherwise the progress code with Copy, a way to load
 * another phone's code, and the way to make an account or sign in.
 */
export function ProgressCode({ sync, signOut }: { sync: Sync; signOut: () => Promise<void> }) {
  const state = useSyncState(sync);
  const [entering, setEntering] = useState(false);
  const [typed, setTyped] = useState('');
  const [asking, setAsking] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  if (state.status === 'stopped') return <Stopped sync={sync} />;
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
      <AccountLinks make={!retired} />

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
      {!retired && <DeleteCopy sync={sync} code={state.code} />}
    </div>
  );
}
