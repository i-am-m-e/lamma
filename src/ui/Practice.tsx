import { useEffect, useRef, useState } from 'preact/hooks';
import { phraseClip } from '../audio/clips';
import { dropWaiting, holdFor, play, stopAudio } from '../audio/player';
import type { Phrase } from '../content/types';
import { subjectIds, withoutTyping, type Q } from '../practice/questions';
import type { PracticePlace } from '../practice/place';
import type { SpellQ } from '../practice/spelling';
import { Session } from '../practice/session';
import { aboutQuestion } from '../report';
import { useApp } from './ctx';
import { Hint, LessonHeader, MainButton, PlayButton, SecondButton, SlowButton } from './kit';
import { Build } from './questions/Build';
import { Choice } from './questions/Choice';
import { Match } from './questions/Match';
import { Spell, WithLetters } from './questions/Spell';
import { TypeIt } from './questions/Type';
import { isCalm } from './motion';
import { chime } from './sfx';

export interface PracticeResult {
  mistakes: number;
  bestRun: number;
  firstTry: Record<string, boolean>;
  /** Share of questions right on the first try, 0..1. */
  accuracy: number;
  /** Phrases she said she knew easily (reviews only). */
  easy: string[];
}

export interface Answered {
  q: Q;
  correct: boolean;
  missed: string[];
  run: number;
  retry: boolean;
  /** Draw her eye to the Slow button (see useNudge). */
  nudge?: boolean;
}

/** Misses before the Slow button asks to be noticed. */
const NUDGE_AFTER = 2;

/** Counts misses as they come; true on every second one, when hearing the answer slowly may help. */
export function useNudge(): (q: Q, correct: boolean) => boolean {
  const misses = useRef(0);
  return (q, correct) => {
    if (!correct) misses.current++;
    // Matching pairs shows no Slow button, so its miss waits for the next question that does.
    if (correct || q.kind === 'match' || misses.current < NUDGE_AFTER) return false;
    misses.current = 0;
    return true;
  };
}

interface Props {
  questions: Q[];
  /** Asked once more at the end (tricky phrases); they never change the grading. */
  encore?: Q[];
  onFinish: (r: PracticeResult) => void;
  onQuit: () => void;
  /** Goes back from the first question, when something came before this round. */
  onBack?: () => void;
  /** Steps already done before this round, so the progress bar runs on from them. */
  before?: number;
  /** Carry on a round left partway. */
  place?: PracticePlace;
  /** Hears where the round is after each answer, so it can be kept. */
  onPlace?: (place: PracticePlace) => void;
  /** In a review: each phrase's stage (srs.stageOf), shown as a strength chip over its question. */
  stageOf?: (id: string) => number;
  /** In a review: a right answer offers "Knew it easily", so an easy phrase comes back much later. */
  rate?: boolean;
  /** A lesson's own miss count (useNudge), so its quick checks and this round count together. */
  nudge?: ReturnType<typeof useNudge>;
}

/** Runs questions one at a time with feedback; a wrong one comes back once at the end. */
export function Practice({ questions, encore, onFinish, onQuit, onBack, before = 0, place, onPlace, stageOf, rate = false, nudge: shared }: Props) {
  const { content, progress } = useApp();
  const [session] = useState(() => (place ? Session.restore(place) : new Session(questions, encore)));
  const [answered, setAnswered] = useState<Answered | null>(null);
  const [step, setStep] = useState(0);
  const [count, setCount] = useState(place?.count ?? 0);
  // Questions answered on this visit stay on the page, hidden, so going back shows each just as she left it.
  const [past, setPast] = useState<{ key: number; a: Answered }[]>([]);
  const [look, setLook] = useState<number | null>(null);
  const firstWrong = useRef(place?.firstWrong ?? 0);
  const finished = useRef(false);
  const own = useNudge();
  const nudge = shared ?? own;

  function finish() {
    if (finished.current) return;
    finished.current = true;
    const asked = questions.length;
    onFinish({
      mistakes: session.mistakes(),
      bestRun: session.bestRun(),
      firstTry: session.firstTry(),
      accuracy: asked ? (asked - firstWrong.current) / asked : 1,
      easy: session.easy(),
    });
  }

  // Nothing to ask, or a round kept after its last answer: finish straight away.
  useEffect(() => {
    if (session.done()) finish();
  }, []);

  const q = answered?.q ?? session.current();
  if (!q) return null;

  function answer(correct: boolean, missed: string[] = []) {
    if (answered) return;
    const shown = session.current()!;
    const retry = session.isRetry();
    if (!correct && !retry) firstWrong.current++;
    session.answer(correct, missed);
    onPlace?.({ ...session.snapshot(), count: count + 1, firstWrong: firstWrong.current });
    chime(correct, progress.settings.sfx);
    setCount(count + 1);
    setAnswered({ q: shown, correct, missed, run: session.run(), retry, nudge: nudge(shown, correct) });
  }

  function knewItEasily() {
    if (!answered) return;
    session.markEasy(answered.q);
    onPlace?.({ ...session.snapshot(), count, firstWrong: firstWrong.current });
    next();
  }

  /** No Arabic keyboard to hand: ask this and the round's other typing questions by tapping. */
  function tapInstead() {
    if (answered) return;
    session.swap((x) => withoutTyping(x, content, Math.random));
    onPlace?.({ ...session.snapshot(), count, firstWrong: firstWrong.current });
    window.scrollTo(0, 0);
    setStep(step + 1);
  }

  function next() {
    window.scrollTo(0, 0);
    if (answered) setPast([...past, { key: step, a: answered }]);
    setAnswered(null);
    setStep(step + 1);
    if (session.done()) finish();
  }

  /** Show an earlier question, or the one she is on. Looking changes nothing: answers and score stay as they are. */
  function show(i: number) {
    stopAudio();
    window.scrollTo(0, 0);
    setLook(i < past.length ? i : null);
  }

  const live = { key: step, q, a: answered };
  const views = [...past.map(({ key, a }) => ({ key, q: a.q, a })), live];
  const at = look ?? past.length;
  const shown = views[at];
  const looking = shown !== live;
  const done = looking ? (place?.count ?? 0) + at + 1 : count;
  const total = count + session.remaining();
  const retry = shown.a ? shown.a.retry : session.isRetry();

  return (
    <div class="practice" data-about={aboutQuestion(shown.q)}>
      <LessonHeader step={before + done} total={before + total} onQuit={onQuit} onBack={at > 0 ? () => show(at - 1) : onBack} />
      {retry && <span class="again">Again</span>}
      {stageOf && shown.q.kind !== 'match' && <StrengthChip stage={stageOf(subjectIds(shown.q)[0])} />}
      {views.map((v) => (
        <div key={v.key} hidden={v !== shown}>
          <QuestionView q={v.q} answered={v.a !== null} onAnswer={v === live ? answer : () => {}} onTapInstead={tapInstead} />
        </div>
      ))}
      {looking && shown.a ? (
        <Feedback key={shown.key} a={{ ...shown.a, nudge: false }} onContinue={() => show(at + 1)} />
      ) : (
        answered && (
          <Feedback
            key={step}
            a={answered}
            onContinue={next}
            onEasy={rate && answered.correct && !answered.retry && subjectIds(answered.q).length === 1 ? knewItEasily : undefined}
          />
        )
      )}
    </div>
  );
}

/** Right-answer heads, taking turns so it isn't Tamam every time. */
const PRAISE = [
  ['Tamam!', "That's it."],
  ['Kwayes!', "That's right."],
];

/** `how` says what she did when it took more than tapping: warmer words, never a bigger prize. */
export function praise(n: number, how?: string): string {
  const [word, plain] = PRAISE[(Math.max(1, n) - 1) % PRAISE.length];
  return `${word} ${how ?? plain}`;
}

const howShe = (q: Q): string | undefined =>
  q.kind === 'listen' ? 'You got that by ear.' : q.kind === 'type' && !q.show ? 'You remembered that yourself.' : undefined;

const CHIP = ['Learning', 'Learning', 'Getting stronger', 'Strong · harder question', 'Mastered · harder question'];

/** How strong the phrase is (design note): five bars, and whether its question is a harder one. */
export function StrengthChip({ stage }: { stage: number }) {
  const s = Math.max(1, Math.min(4, stage));
  const bars = s + 1;
  return (
    <span class={`strength-chip${s >= 3 ? ' hard' : ''}`}>
      <span class="strength" role="img" aria-label={`Strength ${bars} of 5`}>
        {[1, 2, 3, 4, 5].map((i) => (
          <i key={i} class={i <= bars ? 'on' : ''} />
        ))}
      </span>
      {CHIP[s]}
    </span>
  );
}

type HintId = Exclude<Q['kind'], 'spell'> | `spell-${SpellQ['task']}`;

const HINTS: Record<HintId, string> = {
  listen: 'Tip: play it as often as you like. Choose Slow to hear it slower.',
  read: 'Tip: tap any Arabic word to see what it means.',
  toArabic: 'Tip: read each choice to the end. Endings change for a woman, a man or a group.',
  whoTo: 'Tip: the ending changes for a woman, a man or a group.',
  reply: 'Tip: pick what you would say back.',
  build: 'Tip: tap the words in order. Tap one again to take it back.',
  match: 'Tip: tap an Arabic phrase, then what it means.',
  type: 'Tip: answers go in Arabic letters, no vowel marks needed. No Arabic keyboard yet? Add it once in Settings → General → Keyboard → Keyboards → Add New Keyboard, then switch with the globe key.',
  'spell-letter': 'Tip: heavy letters like ص and ط make the vowels around them sound deeper. Play it as often as you like.',
  'spell-long': 'Tip: a vowel you hold gets a letter: ا و or ي. A quick one gets none. Slow makes it easier to hear.',
  'spell-who': "Tip: texts leave out the accents, so think about who you're writing to.",
  'spell-rule': 'Tip: try each one out loud before you choose.',
  'spell-read': 'Tip: texts leave out the accents and often write ه for ة. Try saying it out loud.',
};

/** One question, with a one-line tip the first time she meets its kind. */
export function QuestionView({ q, answered, onAnswer, onTapInstead }: {
  q: Q;
  answered: boolean;
  onAnswer: (ok: boolean, missed?: string[]) => void;
  /** Swaps a typing question for a tapping one. */
  onTapInstead?: () => void;
}) {
  let view;
  switch (q.kind) {
    case 'match':
      view = <Match q={q} onAnswer={onAnswer} />;
      break;
    case 'build':
      view = <Build q={q} answered={answered} onAnswer={onAnswer} />;
      break;
    case 'type':
      view = <TypeIt q={q} answered={answered} onAnswer={onAnswer} onTapInstead={onTapInstead} />;
      break;
    case 'spell':
      view = <Spell q={q} answered={answered} onAnswer={onAnswer} />;
      break;
    default:
      view = <Choice q={q} answered={answered} onAnswer={onAnswer} />;
  }
  const hint: HintId = q.kind === 'spell' ? `spell-${q.task}` : q.kind;
  return (
    <>
      <Hint id={hint}>
        <WithLetters text={HINTS[hint]} />
      </Hint>
      {view}
    </>
  );
}

/** How long the answer panel takes to rise (sheet-up in styles.css). */
const PANEL_UP = 300;

/** Right or not, pinned to the bottom. A miss shows the answer and plays it at her chosen speed. */
export function Feedback({ a, onContinue, onEasy }: { a: Answered; onContinue: () => void; onEasy?: () => void }) {
  const { content, progress } = useApp();
  const shown: Phrase[] = (a.q.kind === 'match' ? a.missed.filter((id, i, all) => all.indexOf(id) === i) : subjectIds(a.q))
    .map((id) => content.phrases[id])
    .filter(Boolean);
  const spell = a.q.kind === 'spell' ? a.q : undefined;
  const phrase = a.q.kind === 'match' ? undefined : shown[0];
  const main = spell ? spell.shown : phrase;
  const clip = spell ? spell.clip : phrase ? phraseClip(phrase.id) : '';
  // Heard already, so a right answer doesn't play it again.
  const heard = a.q.kind === 'listen' || spell?.task === 'letter' || spell?.task === 'long';
  const note = spell ? spell.why : a.correct ? undefined : phrase?.note;
  const { speed } = progress.settings;

  useEffect(() => {
    if (!main || (a.correct && heard)) return;
    if (!isCalm()) holdFor(PANEL_UP); // the panel is still before the Arabic starts
    void play(clip, speed);
    return dropWaiting; // she may carry on before it starts
  }, []);

  return (
    <div class={a.correct ? 'bottom-bar feedback ok' : 'bottom-bar feedback bad'} role="status">
      <p class="fb-head">{a.correct ? praise(a.run, howShe(a.q)) : 'Not quite.'}</p>
      {a.correct && a.run > 0 && a.run % 5 === 0 && <p class="run">{a.run} in a row!</p>}
      {main && (!a.correct || a.q.kind === 'listen' || spell) && (
        <div class="fb-answer">
          <div class="fb-text">
            <p class="fb-label">{spell ? (heard ? 'You heard:' : 'It says:') : a.correct ? 'You heard:' : 'Correct answer:'}</p>
            <p class="fb-phrase">
              <span class="ar" lang="ar" dir="rtl">
                {main.ar}
              </span>{' '}
              <span class="tr">{main.tr}</span>
            </p>
            <p class="fb-en">{main.en}</p>
            {note && (
              <p class="note">
                <WithLetters text={note} />
              </p>
            )}
          </div>
          <div class="fb-play">
            <PlayButton clip={clip} size="small" label="Play the answer" />
            {speed === 'n' && <SlowButton clip={clip} label="Play the answer slowly" nudge={a.nudge} />}
          </div>
        </div>
      )}
      {!a.correct && a.q.kind === 'match' && (
        <div class="fb-answer">
          <div class="fb-text">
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
        </div>
      )}
      <MainButton label="Continue" onClick={onContinue} />
      {onEasy && <SecondButton label="Knew it easily" onClick={onEasy} />}
    </div>
  );
}
