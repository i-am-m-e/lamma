import { useEffect, useRef, useState } from 'preact/hooks';
import { phraseClip } from '../audio/clips';
import { play } from '../audio/player';
import type { Phrase } from '../content/types';
import { subjectIds, type Q } from '../practice/questions';
import { Session } from '../practice/session';
import { useApp } from './ctx';
import { Build } from './questions/Build';
import { Choice } from './questions/Choice';
import { Match } from './questions/Match';
import { chime } from './sfx';

export interface PracticeResult {
  mistakes: number;
  bestRun: number;
  firstTry: Record<string, boolean>;
  /** Share of questions right on the first try, 0..1. */
  accuracy: number;
}

interface Answered {
  q: Q;
  correct: boolean;
  missed: string[];
  run: number;
  retry: boolean;
}

/** Runs questions one at a time with feedback; a wrong one comes back once at the end. */
export function Practice({ questions, onFinish }: { questions: Q[]; onFinish: (r: PracticeResult) => void }) {
  const { progress } = useApp();
  const [session] = useState(() => new Session(questions));
  const [answered, setAnswered] = useState<Answered | null>(null);
  const [step, setStep] = useState(0);
  const [count, setCount] = useState(0);
  const firstWrong = useRef(0);
  const finished = useRef(false);

  function finish() {
    if (finished.current) return;
    finished.current = true;
    const asked = questions.length;
    onFinish({
      mistakes: session.mistakes(),
      bestRun: session.bestRun(),
      firstTry: session.firstTry(),
      accuracy: asked ? (asked - firstWrong.current) / asked : 1,
    });
  }

  useEffect(() => {
    if (questions.length === 0) finish();
  }, []);

  const q = answered?.q ?? session.current();
  if (!q) return null;

  function answer(correct: boolean, missed: string[] = []) {
    const shown = session.current()!;
    const retry = session.isRetry();
    if (!correct && !retry) firstWrong.current++;
    session.answer(correct, missed);
    chime(correct, progress.settings.sfx);
    setCount(count + 1);
    setAnswered({ q: shown, correct, missed, run: session.run(), retry });
  }

  function next() {
    setAnswered(null);
    setStep(step + 1);
    if (session.done()) finish();
  }

  const total = count + session.remaining();
  const retry = answered ? answered.retry : session.isRetry();

  return (
    <div class="practice">
      <header class="practice-top">
        <a class="quit" href="#/" aria-label="Quit">
          ✕
        </a>
        <div class="bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={count}>
          <div class="bar-fill" style={{ width: `${total ? (count / total) * 100 : 0}%` }} />
        </div>
      </header>
      {retry && <span class="again">Again</span>}
      <QuestionView key={step} q={q} answered={answered !== null} onAnswer={answer} />
      {answered && <Feedback a={answered} onContinue={next} />}
    </div>
  );
}

function QuestionView({ q, answered, onAnswer }: { q: Q; answered: boolean; onAnswer: (ok: boolean, missed?: string[]) => void }) {
  switch (q.kind) {
    case 'match':
      return <Match q={q} onAnswer={onAnswer} />;
    case 'build':
      return <Build q={q} answered={answered} onAnswer={onAnswer} />;
    default:
      return <Choice q={q} answered={answered} onAnswer={onAnswer} />;
  }
}

function Feedback({ a, onContinue }: { a: Answered; onContinue: () => void }) {
  const { content, progress } = useApp();
  const shown: Phrase[] = (a.q.kind === 'match' ? a.missed.filter((id, i, all) => all.indexOf(id) === i) : subjectIds(a.q))
    .map((id) => content.phrases[id])
    .filter(Boolean);
  const main = a.q.kind === 'match' ? undefined : shown[0];

  useEffect(() => {
    if (main && a.q.kind !== 'listen') void play(phraseClip(main.id), progress.settings.speed);
  }, []);

  return (
    <div class={a.correct ? 'bottom-bar feedback ok' : 'bottom-bar feedback bad'} role="status">
      <p class="fb-head">{a.correct ? 'Right!' : 'Not quite'}</p>
      {a.correct && a.run > 0 && a.run % 5 === 0 && <p class="run">{a.run} in a row!</p>}
      {!a.correct && a.q.kind !== 'match' && main && (
        <div class="fb-answer">
          <p class="fb-label">Correct answer:</p>
          <p class="ar big" lang="ar" dir="rtl">
            {main.ar}
          </p>
          <p class="tr">{main.tr}</p>
          <p>{main.en}</p>
          {main.note && <p class="note">{main.note}</p>}
          <button type="button" class="round" aria-label="Play the answer" onClick={() => void play(phraseClip(main.id), progress.settings.speed)}>
            ▶
          </button>
        </div>
      )}
      {!a.correct && a.q.kind === 'match' && (
        <div class="fb-answer">
          <p class="fb-label">Correct answer:</p>
          <ul class="pairs">
            {shown.map((p) => (
              <li key={p.id}>
                <span class="ar" lang="ar" dir="rtl">
                  {p.ar}
                </span>{' '}
                = {p.en}
              </li>
            ))}
          </ul>
        </div>
      )}
      <button type="button" class="btn primary" onClick={onContinue}>
        Continue
      </button>
    </div>
  );
}
