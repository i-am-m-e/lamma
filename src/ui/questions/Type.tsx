import { useEffect, useState } from 'preact/hooks';
import { phraseClip } from '../../audio/clips';
import { play } from '../../audio/player';
import { tokens, type Q } from '../../practice/questions';
import { checkTyping, joins, type Mark, type TypingResult } from '../../practice/typing';
import { Arabic } from '../Arabic';
import { useApp } from '../ctx';
import { MainButton, PlayButton, SpeedSwitch, useSpeed } from '../kit';

interface Props {
  q: Extract<Q, { kind: 'type' }>;
  answered: boolean;
  onAnswer: (correct: boolean) => void;
  /** The way on without an Arabic keyboard. */
  onTapInstead?: () => void;
}

const LATIN = /[A-Za-z]/;

/** Type the phrase on the Arabic keyboard: copying it, or from memory (the English and the audio). */
export function TypeIt({ q, answered, onAnswer, onTapInstead }: Props) {
  const { content } = useApp();
  const p = content.phrases[q.phraseId];
  const [speed, setSpeed] = useSpeed();
  const [text, setText] = useState('');
  const [result, setResult] = useState<TypingResult | null>(null);
  const latin = LATIN.test(text);
  const empty = text.trim() === '';
  const blank = q.blank;
  const target = blank === undefined ? p.ar : (tokens(p.ar)[blank] ?? p.ar);

  useEffect(() => {
    if (!q.show) void play(phraseClip(p.id), speed);
  }, [q]);

  function check() {
    if (empty || latin || answered || result) return;
    const r = checkTyping(text, target);
    setResult(r);
    (document.activeElement as HTMLElement | null)?.blur?.(); // put the keyboard away for the answer sheet
    onAnswer(r.ok);
  }

  return (
    <section class="q">
      <h2 class="q-ask">{blank !== undefined ? 'Type the missing word' : q.show ? 'Type this in Arabic' : 'Type it in Arabic'}</h2>
      <div class="q-prompt">
        {q.show ? (
          <div class="card prompt-card">
            <Arabic key={p.id} text={p.ar} tr={p.tr} unit={p.unit} big />
          </div>
        ) : (
          <div class="card prompt-card">
            <p class="en big">{p.en}</p>
            {blank !== undefined && (
              <p class="ar gap-frame" lang="ar" dir="rtl" aria-label="The phrase, with a word missing">
                {gapped(p.ar, blank)}
              </p>
            )}
            <div class="listen-hero">
              <PlayButton clip={phraseClip(p.id)} speed={speed} size="big" />
              <SpeedSwitch value={speed} onChange={setSpeed} />
            </div>
          </div>
        )}
      </div>
      <form
        class="type-form"
        onSubmit={(e) => {
          e.preventDefault();
          check();
        }}
      >
        <input
          class="type-box"
          type="text"
          lang="ar"
          dir="rtl"
          aria-label="Your answer in Arabic"
          placeholder="Tap here to type"
          value={text}
          readOnly={answered || result !== null}
          autocomplete="off"
          autocapitalize="off"
          // Set as plain attributes: Safari reads autocorrect, and spellcheck={false} would drop the attribute.
          {...({ autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done' } as object)}
          onInput={(e) => setText((e.currentTarget as HTMLInputElement).value)}
        />
      </form>
      {latin && !result && (
        <p class="type-keyboard">
          That's the English keyboard. Switch to Arabic with the globe key. (No Arabic keyboard yet? Add one in your
          iPhone's Settings → General → Keyboard.)
        </p>
      )}
      {onTapInstead && !answered && !result && (
        <button type="button" class="text-link type-out" onClick={onTapInstead}>
          Can't type Arabic now? Tap instead
        </button>
      )}
      {result && <RedPen result={result} target={target} />}
      {!answered && !result && (
        <div class="bottom-bar">
          <MainButton label="Check" disabled={empty || latin} onClick={check} />
        </div>
      )}
    </section>
  );
}

/** The phrase with word `blank` (as counted by tokens) left as a gap, its punctuation kept. */
function gapped(ar: string, blank: number) {
  let k = -1;
  return ar
    .trim()
    .split(/\s+/)
    .map((raw, i) => {
      const word = raw.replace(/[؟?،,.!]+$/u, '');
      if (word) k++;
      const gap = word !== '' && k === blank;
      return (
        <span key={i}>
          {i > 0 && ' '}
          {gap ? (
            <>
              <span class="gap" />
              {raw.slice(word.length)}
            </>
          ) : (
            raw
          )}
        </span>
      );
    });
}

const ZWJ = '‍';
const PEN: Record<Mark['kind'], string> = { ok: 'pen-ok', near: 'pen-ok', wrong: 'pen-bad', extra: 'pen-extra', missing: 'pen-missing' };

/**
 * Her answer as runs of letters coloured by mark. Where two letters of different runs join in writing, both
 * sides of the break get a zero-width joiner, so the colours don't break the word into separate letters.
 */
export function penRuns(marks: Mark[]): { cls: string; text: string }[] {
  const runs: { cls: string; letters: string[] }[] = [];
  for (const m of marks) {
    const ch = m.kind === 'missing' ? m.want! : m.typed!;
    const cls = ch === ' ' ? '' : PEN[m.kind];
    const last = runs[runs.length - 1];
    if (last && last.cls === cls) last.letters.push(ch);
    else runs.push({ cls, letters: [ch] });
  }
  return runs.map((r, k) => {
    const prev = runs[k - 1];
    const next = runs[k + 1];
    const before = prev && joins(prev.letters[prev.letters.length - 1], r.letters[0]) ? ZWJ : '';
    const after = next && joins(r.letters[r.letters.length - 1], next.letters[0]) ? ZWJ : '';
    return { cls: r.cls, text: before + r.letters.join('') + after };
  });
}

function RedPen({ result, target }: { result: TypingResult; target: string }) {
  return (
    <div class="pen-box" role="status">
      <p class="fb-label">You typed:</p>
      <p class="pen ar" lang="ar" dir="rtl">
        {penRuns(result.marks).map((r, k) => (r.cls ? <span key={k} class={r.cls}>{r.text}</span> : r.text))}
      </p>
      {!result.ok && result.fixes.length > 0 && (
        <p class="pen-fixes">
          To fix:{' '}
          {result.fixes.slice(0, 4).map((f, k) => (
            // Each fix is its own left-to-right island, so its Arabic letter can't flip the sentence around it.
            <bdi key={k} dir="ltr">
              {k > 0 && ' · '}
              {f.split(/([\u0600-\u06FF])/).map((part, i) =>
                i % 2 ? (
                  <span key={i} class="pen-letter" lang="ar">
                    {part}
                  </span>
                ) : (
                  part
                ),
              )}
            </bdi>
          ))}
        </p>
      )}
      {result.ok && !result.exact && (
        <p class="pen-fixes">
          Right! Usually written{' '}
          <span class="ar pen-letter" lang="ar" dir="rtl">
            {target.replace(/[؟?!.،,]+/g, '')}
          </span>
        </p>
      )}
    </div>
  );
}
