import { useState } from 'preact/hooks';
import { SYNC_URL } from '../sync/config';
import { useApp } from './ctx';
import { Check, MainButton, RotateCcw, Volume2 } from './kit';

/** First open only: what Lamma is, the three steps, and Start (or a way back in with a progress code). */
export function Welcome({ codes = Boolean(SYNC_URL) }: { codes?: boolean }) {
  const { content, update } = useApp();
  const [name, setName] = useState('');
  const first = content.units[0]?.lessons[0];

  function start() {
    const n = name.trim();
    update((p) => ({ ...p, settings: { ...p.settings, welcomed: true, ...(n ? { name: n } : {}) } }));
    location.hash = first ? `#/lesson/${first.id}` : '#/';
  }

  return (
    <main class="screen welcome">
      <p class="welcome-ar" lang="ar" dir="rtl">
        لمّة
      </p>
      <h1>Welcome to Lamma</h1>
      <p class="lead">
        A lamma is a family get-together. Learn the Egyptian Arabic you'll hear around the table, a few phrases at a
        time.
      </p>
      <ol class="steps">
        <li>
          <span class="step-icon" aria-hidden="true">
            <Volume2 />
          </span>
          <span class="row-text">
            <strong>Hear it</strong>
            <small>Each new phrase is spoken slowly. Tap play again any time.</small>
          </span>
        </li>
        <li>
          <span class="step-icon" aria-hidden="true">
            <Check />
          </span>
          <span class="row-text">
            <strong>Practise it</strong>
            <small>Quick questions, about five minutes a lesson.</small>
          </span>
        </li>
        <li>
          <span class="step-icon" aria-hidden="true">
            <RotateCcw />
          </span>
          <span class="row-text">
            <strong>Review it</strong>
            <small>Phrases come back just before you'd forget them.</small>
          </span>
        </li>
      </ol>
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
      <MainButton label="Start the first lesson" onClick={start} />
      {codes && (
        <a class="welcome-code" href="#/settings">
          Already learning on another phone? Use your progress code
        </a>
      )}
    </main>
  );
}
