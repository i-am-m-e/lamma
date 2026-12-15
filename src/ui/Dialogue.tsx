import { useEffect, useRef, useState } from 'preact/hooks';
import { lineClip } from '../audio/clips';
import { play, playToEnd, stopAudio } from '../audio/player';
import type { Dialogue, DialogueLine } from '../content/types';
import { addXp, type Progress } from '../domain/progress';
import { DIALOGUE_XP } from '../domain/streak';
import { mulberry32, shuffle } from '../practice/rng';
import { Arabic } from './Arabic';
import { useApp } from './ctx';
import { chime } from './sfx';
import { Summary } from './Summary';

type Phase = 'read' | 'questions' | 'turn' | 'done';

/** A unit's conversation: read and listen, answer questions, then take her own part. */
export function DialogueScreen({ unit, seed }: { unit: number; seed?: number }) {
  const { content, progress, update, today, now } = useApp();
  const dlg = content.units.find((u) => u.n === unit)?.dialogue;
  const [phase, setPhase] = useState<Phase>('read');
  const [results, setResults] = useState<boolean[]>([]);
  const [rand] = useState(() => mulberry32(seed ?? Date.now()));

  useEffect(() => stopAudio, []);

  if (!dlg) {
    return (
      <main class="screen">
        <a class="back" href="#/">
          ← Home
        </a>
        <p>Sorry, we couldn't find that conversation.</p>
      </main>
    );
  }

  const record = (ok: boolean) => {
    chime(ok, progress.settings.sfx);
    setResults((r) => [...r, ok]);
  };

  function finish() {
    stopAudio();
    const day = now();
    update((p: Progress) => addXp({ ...p, dialoguesDone: { ...p.dialoguesDone, [dlg!.id]: day } }, DIALOGUE_XP, day));
    setPhase('done');
  }

  if (phase === 'done') {
    const right = results.filter(Boolean).length;
    let run = 0;
    let bestRun = 0;
    for (const ok of results) bestRun = Math.max(bestRun, (run = ok ? run + 1 : 0));
    return (
      <Summary
        title="Conversation complete"
        baseLabel="Conversation"
        xp={{ total: DIALOGUE_XP, base: DIALOGUE_XP, perfect: 0, runs: 0 }}
        accuracy={results.length ? right / results.length : 1}
        bestRun={bestRun}
        xpToday={(progress.xpByDay[today] ?? 0) + DIALOGUE_XP}
      />
    );
  }

  return (
    <main class="screen dialogue lesson">
      <header class="practice-top">
        <a class="quit" href="#/" aria-label="Quit">
          ✕
        </a>
        <p class="intro-count">{dlg.title}</p>
      </header>
      {phase === 'read' && <ReadPhase dlg={dlg} onNext={() => (stopAudio(), setPhase(dlg.questions.length ? 'questions' : 'turn'))} />}
      {phase === 'questions' && <QuestionsPhase dlg={dlg} onAnswer={record} onNext={() => setPhase('turn')} />}
      {phase === 'turn' && <TurnPhase dlg={dlg} rand={rand} onAnswer={record} onFinish={finish} />}
    </main>
  );
}

function Bubble({ dlg, line, playing }: { dlg: Dialogue; line: DialogueLine; playing?: boolean }) {
  const { content, progress } = useApp();
  const mine = line.speaker === 'me';
  const clip = lineClip(dlg.id, line.id);
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (playing) ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [playing]);
  return (
    <li ref={ref} class={['bubble', mine ? 'me' : 'them', playing && 'playing'].filter(Boolean).join(' ')}>
      <p class="speaker">{mine ? 'You' : content.cast[line.speaker]?.name}</p>
      <Arabic text={line.ar} tr={line.tr} />
      <p class="line-en">{line.en}</p>
      <div class="bubble-actions">
        <button type="button" class="round small" aria-label="Play" onClick={() => void play(clip, progress.settings.speed)}>
          ▶
        </button>
        <button type="button" class="round small slow" aria-label="Play slowly" onClick={() => void play(clip, 's')}>
          Slow
        </button>
      </div>
    </li>
  );
}

/** Plays lines one after another; stops at the first that fails or is cut off. Resolves when done. */
async function playLines(dlg: Dialogue, lines: DialogueLine[], speed: 'n' | 's', onLine?: (id: string | null) => void) {
  for (const line of lines) {
    onLine?.(line.id);
    if (!(await playToEnd(lineClip(dlg.id, line.id), speed))) break;
  }
  onLine?.(null);
}

function ReadPhase({ dlg, onNext }: { dlg: Dialogue; onNext: () => void }) {
  const { progress } = useApp();
  const [current, setCurrent] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const playAll = () => {
    if (current) {
      stopAudio();
      setCurrent(null);
      return;
    }
    void playLines(dlg, dlg.lines, progress.settings.speed, (id) => alive.current && setCurrent(id));
  };

  return (
    <>
      <h2 class="q-ask">Read and listen</h2>
      <p class="hint">Tap any word for its meaning.</p>
      <button type="button" class="btn play-all" onClick={playAll}>
        {current ? 'Stop' : 'Play all'}
      </button>
      <ol class="chat" aria-label="Conversation">
        {dlg.lines.map((l) => (
          <Bubble key={l.id} dlg={dlg} line={l} playing={current === l.id} />
        ))}
      </ol>
      <div class="bottom-bar">
        <button type="button" class="btn primary" onClick={onNext}>
          {dlg.questions.length ? 'Questions' : 'Your turn'}
        </button>
      </div>
    </>
  );
}

function QuestionsPhase({ dlg, onAnswer, onNext }: { dlg: Dialogue; onAnswer: (ok: boolean) => void; onNext: () => void }) {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const q = dlg.questions[i];
  const ok = picked === q.answer;

  const next = () => {
    if (i + 1 >= dlg.questions.length) return onNext();
    setI(i + 1);
    setPicked(null);
    setChecked(false);
  };

  const optionClass = (k: number) => {
    if (!checked) return picked === k ? 'option picked' : 'option';
    if (k === q.answer) return 'option right';
    return k === picked ? 'option wrong' : 'option';
  };

  return (
    <section class="q">
      <p class="intro-count">
        Question {i + 1} of {dlg.questions.length}
      </p>
      <h2 class="q-ask">{q.q}</h2>
      <div class="options" role="group" aria-label="Choices">
        {q.options.map((o, k) => (
          <button type="button" key={o} class={optionClass(k)} aria-pressed={picked === k} disabled={checked} onClick={() => setPicked(k)}>
            {o}
          </button>
        ))}
      </div>
      {checked ? (
        <div class={ok ? 'bottom-bar feedback ok' : 'bottom-bar feedback bad'} role="status">
          <p class="fb-head">{ok ? 'Right!' : 'Not quite'}</p>
          {!ok && (
            <p>
              <span class="fb-label">Correct answer:</span> {q.options[q.answer]}
            </p>
          )}
          <button type="button" class="btn primary" onClick={next}>
            Continue
          </button>
        </div>
      ) : (
        <div class="bottom-bar">
          <button
            type="button"
            class="btn primary"
            disabled={picked === null}
            onClick={() => {
              setChecked(true);
              onAnswer(ok);
            }}
          >
            Check
          </button>
        </div>
      )}
    </section>
  );
}

const nextMine = (lines: DialogueLine[], from: number) => {
  const k = lines.findIndex((l, j) => j >= from && l.speaker === 'me');
  return k === -1 ? lines.length : k;
};

function TurnPhase({
  dlg,
  rand,
  onAnswer,
  onFinish,
}: {
  dlg: Dialogue;
  rand: () => number;
  onAnswer: (ok: boolean) => void;
  onFinish: () => void;
}) {
  const { progress } = useApp();
  const { speed, helper } = progress.settings;
  const lines = dlg.lines;
  const [pos, setPos] = useState(() => nextMine(lines, 0));
  const [picked, setPicked] = useState<{ ar: string; ok: boolean } | null>(null);
  const [options] = useState(() =>
    lines.map((l) => (l.speaker === 'me' ? shuffle([{ ar: l.ar, tr: l.tr }, ...(l.wrong ?? [])], rand) : [])),
  );

  // The family's lines before her first turn, played by the tap that opened this phase.
  useEffect(() => {
    void playLines(dlg, lines.slice(0, pos), speed);
  }, []);

  const line = lines[pos] as DialogueLine | undefined;
  const shown = lines.slice(0, picked ? pos + 1 : pos);
  const atEnd = pos >= lines.length;
  const last = picked !== null && nextMine(lines, pos + 1) === lines.length && pos === lines.length - 1;

  function choose(ar: string) {
    const ok = ar === line!.ar;
    setPicked({ ar, ok });
    onAnswer(ok);
    void playLines(dlg, [line!], speed);
  }

  function next() {
    const after = nextMine(lines, pos + 1);
    void playLines(dlg, lines.slice(pos + 1, after), speed);
    setPos(after);
    setPicked(null);
  }

  return (
    <>
      <h2 class="q-ask">Your turn</h2>
      <p class="hint">The family speaks; you answer.</p>
      <ol class="chat" aria-label="Conversation">
        {shown.map((l) => (
          <Bubble key={l.id} dlg={dlg} line={l} />
        ))}
      </ol>
      {line && !picked && (
        <div class="bottom-bar">
          <p class="fb-label">What do you say?</p>
          <div class="options" role="group" aria-label="Your reply">
            {options[pos].map((o) => (
              <button type="button" key={o.ar} class="option" onClick={() => choose(o.ar)}>
                <span class="ar" lang="ar" dir="rtl">
                  {o.ar}
                </span>
                {helper === 'always' && <small class="tr">{o.tr}</small>}
              </button>
            ))}
          </div>
        </div>
      )}
      {picked && (
        <div class={picked.ok ? 'bottom-bar feedback ok' : 'bottom-bar feedback bad'} role="status">
          <p class="fb-head">{picked.ok ? 'Right!' : 'Not quite'}</p>
          {!picked.ok && (
            <p>
              <span class="fb-label">You'd say:</span>{' '}
              <span class="ar" lang="ar" dir="rtl">
                {line!.ar}
              </span>{' '}
              ({line!.en})
            </p>
          )}
          <button type="button" class="btn primary" onClick={last ? onFinish : next}>
            {last ? 'Finish' : 'Continue'}
          </button>
        </div>
      )}
      {atEnd && (
        <div class="bottom-bar">
          <button type="button" class="btn primary" onClick={onFinish}>
            Finish
          </button>
        </div>
      )}
    </>
  );
}
