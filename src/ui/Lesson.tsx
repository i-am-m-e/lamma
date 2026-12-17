import { useState } from 'preact/hooks';
import { teachingItems } from '../content/load';
import type { Content, Lesson } from '../content/types';
import { lessonXp } from '../domain/game';
import { addXp, type Progress } from '../domain/progress';
import { dueIds, grade, introduce, stageOf, type Card } from '../domain/srs';
import { REVIEW_XP } from '../domain/streak';
import { addDays, type Day } from '../domain/dates';
import { buildLessonQuestions, buildReviewQuestions, dueIn, lessonSteps, type Q, type Step } from '../practice/questions';
import { clearPlace, loadPlace, savePlace, type PracticePlace } from '../practice/place';
import { mulberry32 } from '../practice/rng';
import { storage } from '../state';
import { withoutAudience } from './audience';
import { useApp } from './ctx';
import { nextLesson } from './Home';
import { LeaveSheet, LessonHeader, MainButton, RotateCcw } from './kit';
import { PhraseCard } from './PhraseCard';
import { Feedback, Practice, QuestionView, type Answered, type PracticeResult } from './Practice';
import { chime } from './sfx';
import { Summary, type Chip } from './Summary';
import { TabBar } from './TabBar';

function findLesson(c: Content, id: string): Lesson | undefined {
  for (const u of c.units) for (const l of u.lessons) if (l.id === id) return l;
  return undefined;
}

/** Introduce new phrases, grade the ones she already had. */
function gradeCards(cards: Record<string, Card>, ids: Iterable<string>, firstTry: Record<string, boolean>, today: Day) {
  const next = { ...cards };
  for (const id of ids) next[id] = next[id] ? grade(next[id], firstTry[id] ?? true, today) : introduce(today, firstTry[id] ?? true);
  return next;
}

interface Done {
  xp: { total: number; base: number; perfect: number; runs: number };
  accuracy: number;
  bestRun: number;
  xpToday: number;
}

interface LessonDone extends Done {
  phrases: number;
  chips: Chip[];
  missed: string[];
  next?: string;
}

export function LessonScreen({ lessonId, seed }: { lessonId: string; seed?: number }) {
  const { content, progress, update, today, now } = useApp();
  const lesson = findLesson(content, lessonId);
  const [base] = useState(() => seed ?? Date.now());
  // A lesson she left partway carries on from where she was.
  const [saved] = useState(() => (lesson ? loadPlace(storage(), lesson.id, content) : null));
  const [questions] = useState(() => {
    if (saved) return saved.questions;
    if (!lesson) return [];
    const due = dueIds(progress.cards, today);
    const known = [...due, ...Object.keys(progress.cards).filter((id) => !due.includes(id))];
    return buildLessonQuestions(lesson, content, known, mulberry32(base), { typing: progress.settings.typing });
  });
  const [steps] = useState<Step[]>(() => saved?.steps ?? (lesson ? lessonSteps(lesson, content, mulberry32(base + 1)) : []));
  const [at, setAt] = useState(saved?.at ?? 0);
  const [checked, setChecked] = useState<Answered | null>(null);
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState<LessonDone | null>(null);
  const [drill, setDrill] = useState<Q[] | null>(null);

  if (!lesson) {
    return (
      <main class="screen">
        <a class="back" href="#/">
          ← Home
        </a>
        <p>Sorry, we couldn't find that lesson.</p>
      </main>
    );
  }

  const leave = () => {
    location.hash = '#/';
  };
  const quit = () => (at === 0 ? leave() : setAsking(true));
  const sheet = asking && (
    <LeaveSheet what="lesson" body="You can pick up where you left off." onStay={() => setAsking(false)} onLeave={leave} />
  );
  const keep = (stepsDone: number, practice?: PracticePlace) =>
    savePlace(storage(), lesson.id, { v: 1, steps, questions, at: stepsDone, practice });

  function finish(r: PracticeResult) {
    clearPlace(storage(), lesson!.id);
    const xp = lessonXp({ mistakes: r.mistakes, bestRun: r.bestRun });
    const ids = new Set([...lesson!.phraseIds, ...Object.keys(r.firstTry)]);
    const day = now();
    update((p: Progress) =>
      addXp(
        { ...p, cards: gradeCards(p.cards, ids, r.firstTry, day), lessonsDone: { ...p.lessonsDone, [lesson!.id]: day } },
        xp.total,
        day,
      ),
    );
    const after = nextLesson(content, { ...progress, lessonsDone: { ...progress.lessonsDone, [lesson!.id]: day } });
    // One chip per card, as Home counts them: a woman/man/group set is one.
    const chips = teachingItems(lesson!, content).map((ids) => {
      const p = content.phrases[ids[0]];
      return { ar: p.ar, en: withoutAudience(p.en) };
    });
    setDone({
      xp,
      accuracy: r.accuracy,
      bestRun: r.bestRun,
      xpToday: (progress.xpByDay[day] ?? 0) + xp.total,
      phrases: chips.length,
      chips,
      missed: Object.keys(r.firstTry).filter((id) => r.firstTry[id] === false && id in content.phrases),
      next: after ? `#/lesson/${after.id}` : undefined,
    });
  }

  // Extra practice on what she missed: nothing is graded or saved, she just goes again.
  if (done && drill) {
    const back = () => setDrill(null);
    return (
      <main class="screen lesson">
        <Practice
          questions={drill}
          onFinish={() => {
            setDone({ ...done, missed: [] });
            back();
          }}
          onQuit={back}
        />
      </main>
    );
  }

  if (done) {
    return (
      <Summary
        title="Lesson complete"
        {...done}
        missed={done.missed.length}
        onPractise={() => setDrill(buildReviewQuestions(done.missed, content, mulberry32(base + 2), { typing: progress.settings.typing }))}
      />
    );
  }

  const next = () => {
    window.scrollTo(0, 0);
    setChecked(null);
    setAt(at + 1);
    keep(at + 1);
  };

  const step = steps[at];
  if (!step) {
    return (
      <main class="screen lesson">
        <Practice
          questions={questions}
          onFinish={finish}
          onQuit={quit}
          before={steps.length}
          place={saved?.practice}
          onPlace={(p) => keep(steps.length, p)}
        />
        {sheet}
      </main>
    );
  }

  const total = steps.length + questions.length;
  return (
    <main class="screen lesson">
      <LessonHeader step={at} total={total} onQuit={quit} />
      {step.kind === 'teach' ? (
        <>
          <PhraseCard key={at} item={step.ids} autoPlay />
          <div class="bottom-bar">
            <MainButton label="Got it, next" onClick={next} />
          </div>
        </>
      ) : (
        <section class="quick" aria-label="Quick check">
          <p class="label">Quick check</p>
          <QuestionView
            key={at}
            q={step.q}
            answered={checked !== null}
            onAnswer={(correct) => {
              if (checked) return;
              chime(correct, progress.settings.sfx);
              setChecked({ q: step.q, correct, missed: [], run: 0, retry: false });
            }}
          />
          {checked && <Feedback a={checked} onContinue={next} />}
        </section>
      )}
      {sheet}
    </main>
  );
}

export function ReviewScreen({ seed }: { seed?: number }) {
  const { content, progress, update, today, now } = useApp();
  const [questions] = useState(() =>
    buildReviewQuestions(
      dueIn(content, progress.cards, today).slice(0, 15),
      content,
      mulberry32(seed ?? Date.now()),
      { typing: progress.settings.typing, stageOf: (id) => stageOf(progress.cards[id]) },
    ),
  );
  const [done, setDone] = useState<Done | null>(null);
  const [asking, setAsking] = useState(false);

  if (done) return <Summary title="Review complete" baseLabel="Review" {...done} />;

  if (questions.length === 0) {
    return (
      <main class="screen with-tabs">
        <h1>Review</h1>
        <section class="card empty-card">
          <div class="empty-icon" aria-hidden="true">
            <RotateCcw />
          </div>
          <h2>Nothing due today</h2>
          <p>{comingBack(content, progress.cards, today)}</p>
        </section>
        <TabBar current="review" />
      </main>
    );
  }

  function finish(r: PracticeResult) {
    const day = now();
    update((p: Progress) =>
      addXp({ ...p, cards: gradeCards(p.cards, Object.keys(r.firstTry), r.firstTry, day) }, REVIEW_XP, day),
    );
    setDone({
      xp: { total: REVIEW_XP, base: REVIEW_XP, perfect: 0, runs: 0 },
      accuracy: r.accuracy,
      bestRun: r.bestRun,
      xpToday: (progress.xpByDay[day] ?? 0) + REVIEW_XP,
    });
  }

  return (
    <main class="screen lesson">
      <Practice questions={questions} onFinish={finish} onQuit={() => setAsking(true)} />
      {asking && (
        <LeaveSheet
          what="review"
          onStay={() => setAsking(false)}
          onLeave={() => {
            location.hash = '#/';
          }}
        />
      )}
    </main>
  );
}

/** When the next phrases come back, for the empty review screen. */
function comingBack(c: Content, cards: Record<string, Card>, today: Day): string {
  const due = Object.entries(cards)
    .filter(([id, card]) => id in c.phrases && card.due > today)
    .map(([, card]) => card.due)
    .sort();
  const first = due[0];
  if (!first) return "Finish a lesson and its phrases will come back here just before you'd forget them.";
  const n = due.filter((d) => d === first).length;
  const date = new Date(`${first}T12:00:00`);
  const when =
    first === addDays(today, 1)
      ? 'tomorrow'
      : first <= addDays(today, 6)
        ? `on ${date.toLocaleDateString('en-GB', { weekday: 'long' })}`
        : `on ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`;
  return n === 1 ? `1 phrase comes back ${when}.` : `${n} phrases come back ${when}.`;
}
