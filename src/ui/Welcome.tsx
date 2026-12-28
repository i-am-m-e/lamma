import { useState } from 'preact/hooks';
import { SYNC_URL } from '../sync/config';
import { useApp } from './ctx';
import { MainButton } from './kit';
import { openSettings } from './Settings';

/** First open only: what Lamma is for, then on to where to start (or a way back in with a progress code). */
export function Welcome({ codes = Boolean(SYNC_URL) }: { codes?: boolean }) {
  const { update } = useApp();
  const [name, setName] = useState('');

  function start() {
    const n = name.trim();
    update((p) => ({ ...p, settings: { ...p.settings, welcomed: true, ...(n ? { name: n } : {}) } }));
    location.hash = '#/start';
  }

  return (
    <main class="screen welcome">
      <p class="welcome-ar" lang="ar" dir="rtl">
        لمّة
      </p>
      <h1>Welcome to Lamma</h1>
      <p class="lead">
        Learn the Egyptian Arabic families really speak, so you can join in at the table. A lamma is a family
        get-together.
      </p>
      <div class="field">
        <label for="welcome-name">
          What should we call you? <small class="inline">(optional)</small>
        </label>
        <input
          id="welcome-name"
          type="text"
          value={name}
          autocomplete="given-name"
          onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)}
        />
      </div>
      <MainButton label="Ready to start? Yalla!" onClick={start} />
      {codes && (
        <a class="welcome-code" href="#/settings" onClick={() => openSettings('account')}>
          Already learning on another phone? Sign in or use a code
        </a>
      )}
      <p class="welcome-small">
        The voices are computer-made (AI). <a href="#/privacy">Privacy</a>
      </p>
    </main>
  );
}
