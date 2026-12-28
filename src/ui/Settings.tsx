import { useState } from 'preact/hooks';
import type { Day } from '../domain/dates';
import { exportProgress, importProgress, resetProgress, type Progress, type Settings as S } from '../domain/progress';
import { phoneAccount } from '../account';
import { sync as phoneSync } from '../sync';
import type { Sync } from '../sync/sync';
import { ProgressCode } from './ProgressCode';
import { ShareFeedback } from './Report';
import { clearPlace } from '../practice/place';
import { storage } from '../state';

interface Props {
  progress: Progress;
  update: (fn: (p: Progress) => Progress) => void;
  today: Day;
  /** Saving progress online; the app's own link unless a test gives one. */
  sync?: Sync;
  /** Signs this phone out of its account (Settings → Your progress). */
  signOut?: () => Promise<void>;
}

type Message = { kind: 'ok' | 'error'; text: string } | null;

function readText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsText(file);
  });
}

export function Settings({ progress, update, today, sync = phoneSync, signOut = () => phoneAccount.signOut() }: Props) {
  const s = progress.settings;
  const [message, setMessage] = useState<Message>(null);
  const [confirming, setConfirming] = useState(false);

  const set = <K extends keyof S>(key: K, value: S[K]) =>
    update((p) => ({ ...p, settings: { ...p.settings, [key]: value } }));
  const setTyping = (typing: boolean) => update((p) => ({ ...p, settings: { ...p.settings, typing, typingAsked: true } }));

  function exportBackup() {
    const blob = new Blob([exportProgress(progress)], { type: 'application/json' });
    if (typeof URL.createObjectURL !== 'function') return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lamma-backup-${today}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function importBackup(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    let text: string;
    try {
      text = await readText(file);
    } catch {
      setMessage({ kind: 'error', text: "That file couldn't be read. Your progress is unchanged." });
      return;
    }
    const result = importProgress(text);
    if ('error' in result) {
      setMessage({ kind: 'error', text: `${result.error} Your progress is unchanged.` });
    } else {
      // A backup is older than a reset made since: carry the reset's time over, or the next save would undo it.
      update((p) => (p.resetAt ? { ...result, resetAt: p.resetAt } : result));
      setMessage({ kind: 'ok', text: 'Progress restored from the backup.' });
    }
    input.value = '';
  }

  function erase() {
    update((p) => resetProgress(p, new Date().toISOString()));
    clearPlace(storage()); // no half-done lesson carries on after a reset
    setConfirming(false);
    setMessage({ kind: 'ok', text: 'Progress erased. Your settings are kept.' });
  }

  return (
    <main class="screen settings with-tabs">
      <h1>Settings</h1>

      <div class="field">
        <label for="name">Your name</label>
        <input
          id="name"
          type="text"
          value={s.name}
          autocomplete="given-name"
          onInput={(e) => set('name', (e.currentTarget as HTMLInputElement).value)}
        />
        <small>Only used to greet you. It stays on this phone.</small>
      </div>

      <fieldset class="field">
        <legend>Latin-letter helper</legend>
        {(
          [
            ['always', 'Always'],
            ['tap', 'Tap to show'],
            ['off', 'Off'],
          ] as const
        ).map(([value, label]) => (
          <label class="choice" key={value}>
            <input type="radio" name="helper" checked={s.helper === value} onChange={() => set('helper', value)} />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>

      <fieldset class="field">
        <legend>Audio speed</legend>
        {(
          [
            ['s', 'Slow (recommended)'],
            ['n', 'Natural'],
          ] as const
        ).map(([value, label]) => (
          <label class="choice" key={value}>
            <input type="radio" name="speed" checked={s.speed === value} onChange={() => set('speed', value)} />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>

      <label class="choice switch">
        <input type="checkbox" checked={s.sfx} onChange={(e) => set('sfx', (e.currentTarget as HTMLInputElement).checked)} />
        <span>Sound effects</span>
      </label>
      <label class="choice switch">
        <input type="checkbox" checked={s.calm} onChange={(e) => set('calm', (e.currentTarget as HTMLInputElement).checked)} />
        <span>
          Reduce motion
          <small>Keep the tea glass, dishes and cards still.</small>
        </span>
      </label>
      <label class="choice switch">
        <input type="checkbox" checked={s.typing} onChange={(e) => setTyping((e.currentTarget as HTMLInputElement).checked)} />
        <span>
          Typing questions
          <small>Type phrases on your Arabic keyboard.</small>
        </span>
      </label>
      <label class="choice switch">
        <input
          type="checkbox"
          checked={s.checking}
          onChange={(e) => set('checking', (e.currentTarget as HTMLInputElement).checked)}
        />
        <span>
          Checking mode
          <small>Shows the tools for flagging Arabic or audio that sounds off.</small>
        </span>
      </label>

      <section class="field">
        <h2>Your progress</h2>
        <ProgressCode sync={sync} signOut={signOut} />
        <button type="button" class="btn" onClick={exportBackup}>
          Export a backup
        </button>
        <label class="btn file">
          Import a backup
          <input type="file" accept=".json,application/json" onChange={importBackup} />
        </label>
        {message && (
          <p class={`msg ${message.kind}`} role={message.kind === 'error' ? 'alert' : 'status'}>
            {message.text}
          </p>
        )}
        {confirming ? (
          <div class="confirm" role="group" aria-label="Confirm reset">
            <p>This erases lessons, reviews, XP and the streak on this phone. Your settings stay.</p>
            <button type="button" class="btn danger" onClick={erase}>
              Erase progress
            </button>
            <button type="button" class="btn quiet" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <button type="button" class="btn quiet" onClick={() => setConfirming(true)}>
            Reset progress…
          </button>
        )}
      </section>

      <section class="field">
        <h2>About Lamma</h2>
        <small>The voices are computer-made (AI), so a word may sound a little off now and then.</small>
        <ShareFeedback />
        <a class="btn quiet" href="#/privacy">
          Privacy
        </a>
      </section>

      {s.checking && (
        <section class="field">
          <h2>For checking</h2>
          <a class="btn quiet" href="#/check">
            Content check
          </a>
          <small>Every phrase and line, with what's been flagged.</small>
        </section>
      )}
    </main>
  );
}
