import { useEffect, useRef, useState } from 'preact/hooks';
import { play } from '../audio/player';
import { lookupGloss } from '../content/load';
import type { SpellWord } from '../content/types';
import type { Flag } from '../domain/progress';
import { useApp } from './ctx';
import { checkItems, notesText, spellKey, type CheckItem } from './notes';

/** Every phrase and line, to listen to and flag: for checking the Arabic and the audio. */
export function ContentCheck() {
  const { content, progress, update } = useApp();
  const [copy, setCopy] = useState<'idle' | 'copied' | 'manual'>('idle');
  const box = useRef<HTMLTextAreaElement>(null);
  const text = notesText(content, progress.flags);
  const flagged = text === 'No flags.' ? 0 : text.split('\n').filter((l) => l.includes(' | ')).length;

  useEffect(() => {
    if (copy === 'manual') box.current?.select();
  }, [copy]);

  const units = checkItems(content);
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ block: 'start' });

  const setFlag = (key: string, patch: Partial<Flag>) =>
    update((p) => ({ ...p, flags: { ...p.flags, [key]: { ...p.flags[key], ...patch } } }));

  async function copyNotes() {
    try {
      await navigator.clipboard.writeText(text);
      setCopy('copied');
    } catch {
      setCopy('manual');
    }
  }

  return (
    <main class="screen check">
      <a class="back" href="#/settings">
        ← Settings
      </a>
      <h1>Content check</h1>
      <p class="hint">
        Listen to each phrase and line. Flag anything that's off, add a note if it helps, then copy your notes and send them
        over. Your flags are saved as you go, so you can stop any time.
      </p>
      <div class="copy-row">
        <button type="button" class="btn primary" onClick={() => void copyNotes()}>
          Copy my notes
        </button>
        <p class="hint" role="status">
          {copy === 'copied' ? 'Copied.' : `${flagged} flagged`}
        </p>
      </div>
      {copy === 'manual' && (
        <div class="field">
          <label for="notes-box">Your notes</label>
          <p class="hint">Copying didn't work here. Select the text below and copy it.</p>
          <textarea id="notes-box" ref={box} readOnly rows={8} value={text} />
        </div>
      )}
      <nav class="check-jump" aria-label="Jump to">
        {units.map(({ unit }) => (
          <button key={unit.n} type="button" class="chip" onClick={() => jump(`check-${unit.n}`)}>
            Unit {unit.n}
          </button>
        ))}
        {content.spelling.length > 0 && (
          <button type="button" class="chip" onClick={() => jump('check-spelling')}>
            Spelling words
          </button>
        )}
      </nav>
      {units.map(({ unit, items }) => (
        <section key={unit.n}>
          <h2 id={`check-${unit.n}`}>
            Unit {unit.n}: {unit.title}
          </h2>
          {items.map((it) => (
            <Row key={it.key} item={it} flag={progress.flags[it.key]} setFlag={setFlag} />
          ))}
        </section>
      ))}
      {content.spelling.length > 0 && (
        <section>
          <h2 id="check-spelling">Spelling words</h2>
          <p class="hint">For "Long or short?". The first spelling should be right, and the crossed-out one wrong.</p>
          {content.spelling.map((w) => (
            <SpellRow key={w.right} word={w} flag={progress.flags[spellKey(w)]} setFlag={setFlag} />
          ))}
        </section>
      )}
    </main>
  );
}

type SetFlag = (key: string, patch: Partial<Flag>) => void;

function Row({ item, flag, setFlag }: { item: CheckItem; flag?: Flag; setFlag: SetFlag }) {
  const { progress } = useApp();
  return (
    <div class={flag?.wrong || flag?.soundsOff ? 'check-row flagged' : 'check-row'} role="group" aria-label={item.label}>
      <p class="check-id">
        {item.label}
        {item.speaker && ` · ${item.speaker}`}
      </p>
      <p class="ar" lang="ar" dir="rtl">
        {item.ar}
      </p>
      <p class="tr">{item.tr}</p>
      <p class="line-en">{item.en}</p>
      <div class="bubble-actions">
        <button type="button" class="round small" aria-label="Play" onClick={() => void play(item.key, progress.settings.speed)}>
          ▶
        </button>
        <button type="button" class="round small slow" aria-label="Play slowly" onClick={() => void play(item.key, 's')}>
          Slow
        </button>
      </div>
      <div class="check-flags">
        <label class="choice">
          <input type="checkbox" checked={!!flag?.wrong} onChange={(e) => setFlag(item.key, { wrong: e.currentTarget.checked })} />
          Arabic is wrong
        </label>
        <label class="choice">
          <input
            type="checkbox"
            checked={!!flag?.soundsOff}
            onChange={(e) => setFlag(item.key, { soundsOff: e.currentTarget.checked })}
          />
          Sounds off
        </label>
      </div>
      <NoteInput id={item.key} flag={flag} setFlag={setFlag} />
    </div>
  );
}

/** A word for "Long or short?", with the wrong spelling it is shown against. */
function SpellRow({ word, flag, setFlag }: { word: SpellWord; flag?: Flag; setFlag: SetFlag }) {
  const { content } = useApp();
  const key = spellKey(word);
  const gloss = lookupGloss(content, word.right);
  return (
    <div class={flag?.wrong ? 'check-row flagged' : 'check-row'} role="group" aria-label={`Spelling: ${word.right}`}>
      <p class="ar" lang="ar" dir="rtl">
        {word.right} <s class="check-not">{word.wrong}</s>
      </p>
      {gloss && (
        <p class="line-en">
          {gloss.tr} · {gloss.en}
        </p>
      )}
      <div class="check-flags">
        <label class="choice">
          <input type="checkbox" checked={!!flag?.wrong} onChange={(e) => setFlag(key, { wrong: e.currentTarget.checked })} />
          Spelling is wrong
        </label>
      </div>
      <NoteInput id={key} flag={flag} setFlag={setFlag} />
    </div>
  );
}

function NoteInput({ id, flag, setFlag }: { id: string; flag?: Flag; setFlag: SetFlag }) {
  return (
    <input
      type="text"
      class="note-input"
      aria-label="Note"
      placeholder="Note (optional)"
      value={flag?.note ?? ''}
      onInput={(e) => setFlag(id, { note: e.currentTarget.value })}
    />
  );
}
