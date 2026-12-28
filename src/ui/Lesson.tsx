import { useRef, useState } from 'preact/hooks';
import { stopAudio } from '../audio/player';
import { teachingItems } from '../content/load';
import type { Content, Lesson } from '../content/types';
import { awardBadges, earnedBadges } from '../domain/badges';
import { awardPlates, summaryPrizes, type SummaryPrizes } from '../domain/prizes';
import { streak } from '../domain/streak';
import { lessonXp } from '../domain/game';
import { addXp, type Progress } from '../domain/progress';
import { dueIds, grade, introduce, type Card } from '../domain/srs';
import type { Day } from '../domain/dates';
import { buildLessonQuestions, buildReviewQuestions, lessonSteps, type Q, type Step } from '../practice/questions';
import { clearPlace, loadPlace, savePlace } from '../practice/place';
import { mulberry32 } from '../practice/rng';
import { aboutQuestion } from '../report';
import { storage } from '../state';
import { withoutAudience } from './audience';
import { useApp } from './ctx';
import { nextLesson } from './Home';
import { BackBar, LeaveSheet, LessonHeader, MainButton, SecondButton } from './kit';
import { PhraseCard } from './PhraseCard';
import { Feedback, Practice, QuestionView, useNudge, type Answered, type PracticeResult } from './Practice';
import { chime } from './sfx';
import { FazzouraLink } from './Fazzoura';
import { Summary, type Chip } from './Summary';

function findLesson(c: Content, id: string): Lesson | undefined {
  for (const u of c.units) for (const l of u.lessons) if (l.id === id) return l;
  return undefined;
}

/** Introduce new phrases (with a long first gap for those she already knows), grade the ones she already had. */
function gradeCards(cards: Record<string, Card>, ids: Iterable<string>, firstTry: Record<string, boolean>, today: Day, known: string[] = []) {
  const next = { ...cards };
  for (const id of ids) next[id] = next[id] ? grade(next[id], firstTry[id] ?? true, today) : introduce(today, firstTry[id] ?? true, known.includes(id));
  return next;
}

interface Done {
  xp: { total: number; base: number; perfect: number; runs: number };
  accuracy: number;
  bestRun: number;
  xpToday: number;
  badges?: string[];
}

interface LessonDone extends Done {
  phrases: number;
  chips: Chip[];
  missed: string[];
  next?: string;
  prizes: SummaryPrizes;
  streak: number;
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
  const [known, setKnown] = useState<string[]>(saved?.known ?? []);
  // Quick checks answered on this visit, by step: each stays on the page, hidden, so going back shows it as she left it.
  const [checked, setChecked] = useState<Record<number, Answered>>({});
  /** The step she has gone back to; null on the one she is up to. */
  const [look, setLook] = useState<number | null>(null);
  const practice = useRef(saved?.practice);
  const nudge = useNudge();
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState<LessonDone | null>(null);
  const [drill, setDrill] = useState<Q[] | null>(null);

  if (!lesson) {
    return (
      <main class="screen">
        <BackBar />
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
  const keep = (stepsDone: number, knownIds = known) =>
    savePlace(storage(), lesson.id, { v: 1, steps, questions, at: stepsDone, practice: practice.current, known: knownIds });

  function finish(r: PracticeResult) {
    clearPlace(storage(), lesson!.id);
    const xp = lessonXp({ mistakes: r.mistakes, bestRun: r.bestRun });
    const ids = new Set([...lesson!.phraseIds, ...Object.keys(r.firstTry)]);
    const day = now();
    const saved = (p: Progress) =>
      addXp(
        { ...p, cards: gradeCards(p.cards, ids, r.firstTry, day, known), lessonsDone: { ...p.lessonsDone, [lesson!.id]: day } },
        xp.total,
        day,
      );
    const finished = saved(progress);
    const badges = earnedBadges(content, finished, day);
    update((p: Progress) => awardPlates(content, awardBadges(content, saved(p), day).p, day));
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
      badges,
      prizes: summaryPrizes(content, progress, finished, day, badges),
      streak: streak(finished.xpByDay, day).count,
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
        extra={<FazzouraLink />}
        missed={done.missed.length}
        onPractise={() => setDrill(buildReviewQuestions(done.missed, content, mulberry32(base + 2), { typing: progress.settings.typing }))}
      />
    );
  }

  const shown = look ?? at;
  /** Cards can always be seen again; a quick check only once it was answered here. */
  const seen = (i: number) => steps[i].kind === 'teach' || i in checked;
  const show = (i: number | null) => {
    stopAudio();
    window.scrollTo(0, 0);
    setLook(i);
  };

  /** On to the next step: back towards the one she is up to, or a new one. */
  const next = (knownIds = known) => {
    if (look !== null) {
      keep(at, knownIds);
      const ahead = steps.findIndex((_, i) => i > look && i < at && seen(i));
      return show(ahead < 0 ? null : ahead);
    }
    window.scrollTo(0, 0);
    setAt(at + 1);
    keep(at + 1, knownIds);
  };
  const learned = (ids: string[], already: boolean) => {
    const rest = known.filter((id) => !ids.includes(id));
    const all = already ? [...rest, ...ids] : rest;
    setKnown(all);
    next(all);
  };

  let before = shown - 1;
  while (before >= 0 && !seen(before)) before--;
  const onBack = before < 0 ? undefined : () => show(before);
  const step = steps[shown];
  return (
    <main class="screen lesson">
      {step && <LessonHeader step={shown} total={steps.length + questions.length} onQuit={quit} onBack={onBack} />}
      {step?.kind === 'teach' && (
        <>
          <PhraseCard key={shown} item={step.ids} autoPlay />
          <div class="bottom-bar btn-pair">
            <SecondButton label="I know this one" onClick={() => learned(step.ids, true)} />
            <MainButton label="Got it, next" onClick={() => learned(step.ids, false)} />
          </div>
        </>
      )}
      {steps.slice(0, at + 1).map((s, i) => {
        if (s.kind !== 'check' || (i !== at && !seen(i))) return null;
        const a = checked[i];
        return (
          <div key={`check ${i}`} hidden={i !== shown}>
            <section class="quick" aria-label="Quick check" data-about={aboutQuestion(s.q)}>
              <p class="label">Quick check</p>
              <QuestionView
                q={s.q}
                answered={a !== undefined}
                onAnswer={(correct) => {
                  if (a) return;
                  chime(correct, progress.settings.sfx);
                  setChecked({ ...checked, [i]: { q: s.q, correct, missed: [], run: 0, retry: false, nudge: nudge(s.q, correct) } });
                }}
              />
              {a && i === shown && <Feedback a={look === null ? a : { ...a, nudge: false }} onContinue={() => next()} />}
            </section>
          </div>
        );
      })}
      {at >= steps.length && (
        <div hidden={look !== null}>
          <Practice
            questions={questions}
            onFinish={finish}
            onQuit={quit}
            onBack={onBack}
            before={steps.length}
            place={saved?.practice}
            onPlace={(p) => {
              practice.current = p;
              keep(steps.length);
            }}
            nudge={nudge}
          />
        </div>
      )}
      {sheet}
    </main>
  );
}
