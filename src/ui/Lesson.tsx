import { useState } from 'preact/hooks';
import { teachingItems } from '../content/load';
import type { Content, Lesson } from '../content/types';
import { lessonXp } from '../domain/game';
import { addXp, type Progress } from '../domain/progress';
import { dueIds, grade, introduce, type Card } from '../domain/srs';
import { REVIEW_XP } from '../domain/streak';
import type { Day } from '../domain/dates';
import { buildLessonQuestions, buildReviewQuestions, dueIn, lessonSteps, type Q, type Step } from '../practice/questions';
import { mulberry32 } from '../practice/rng';
import { withoutAudience } from './audience';
import { useApp } from './ctx';
import { nextLesson } from './Home';
import { LeaveSheet, LessonHeader, MainButton } from './kit';
import { PhraseCard } from './PhraseCard';
import { Feedback, Practice, QuestionView, type Answered, type PracticeResult } from './Practice';
import { chime } from './sfx';
import { Summary, type Chip } from './Summary';

function findLesson(c: Content, id: string): Lesson | undefined {
  for (const u of c.units) for (const l of u.lessons) if (l.id === id) return l;
  return undefined;
}

/** Introduce new phrases, grade the ones she already had. */
function gradeCards(cards: Record<string, Card>, ids: Iterable<string>, firstTry: Record<string, boolean>, today: Day) {
  const next = { ...cards };
  for (const id of ids) next[id] = next[id] ? grade(next[id], firstTry[id] ?? true, today) : introduce(today);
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
  const [questions] = useState(() => {
    if (!lesson) return [];
    const due = dueIds(progress.cards, today);
    const known = [...due, ...Object.keys(progress.cards).filter((id) => !due.includes(id))];
    return buildLessonQuestions(lesson, content, known, mulberry32(base));
  });
  const [steps] = useState<Step[]>(() => (lesson ? lessonSteps(lesson, content, mulberry32(base + 1)) : []));
  const [at, setAt] = useState(0);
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
  const sheet = asking && <LeaveSheet what="lesson" onStay={() => setAsking(false)} onLeave={leave} />;

  function finish(r: PracticeResult) {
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
    setDone({
      xp,
      accuracy: r.accuracy,
      bestRun: r.bestRun,
      xpToday: (progress.xpByDay[day] ?? 0) + xp.total,
      phrases: lesson!.phraseIds.length,
      chips: teachingItems(lesson!, content).map((ids) => {
        const p = content.phrases[ids[0]];
        return { ar: p.ar, en: withoutAudience(p.en) };
      }),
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
        onPractise={() => setDrill(buildReviewQuestions(done.missed, content, mulberry32(base + 2)))}
      />
    );
  }

  const next = () => {
    setChecked(null);
    setAt(at + 1);
  };

  const step = steps[at];
  if (!step) {
    return (
      <main class="screen lesson">
        <Practice questions={questions} onFinish={finish} onQuit={quit} before={steps.length} />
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
      dueIn(content, progress.cards, today),
      content,
      mulberry32(seed ?? Date.now()),
    ),
  );
  const [done, setDone] = useState<Done | null>(null);
  const [asking, setAsking] = useState(false);

  if (done) return <Summary title="Review complete" baseLabel="Review" {...done} />;

  if (questions.length === 0) {
    return (
      <main class="screen">
        <h1>Review</h1>
        <p>Nothing due — come back tomorrow.</p>
        <a class="btn primary" href="#/">
          ← Home
        </a>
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
