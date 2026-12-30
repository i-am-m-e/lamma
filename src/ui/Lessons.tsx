import { teachingItems } from '../content/load';
import type { Content, Lesson, Unit } from '../content/types';
import { level, totalXp, unitStars } from '../domain/game';
import type { Progress } from '../domain/progress';
import { stageOf } from '../domain/srs';
import { NUDGE_AT, waitingCount } from '../practice/today';
import { loadPlace } from '../practice/place';
import { storage } from '../state';
import { useApp } from './ctx';
import { nextLesson } from './Home';
import { ChevronRight } from './kit';
import { KitchenLink } from './Kitchen';
import { LessonRows } from './LessonRows';
import { Stars } from './Stars';

/** The Lessons tab (design note): what's next, then every unit's lessons and chat, with her level and stars. */
export function LessonsScreen() {
  const { content, progress, today } = useApp();
  const next = nextLesson(content, progress);
  const nextUnit = next ? content.units.find((u) => u.n === next.unit) : undefined;
  const xp = totalXp(progress);
  const earned = xp > 0;
  const lv = level(xp);
  return (
    <main class="screen lessons with-tabs">
      <h1>Lessons</h1>
      {earned && (
        <p class="level-line">
          <span class="level-n">Level {lv.n}</span> · <span class="level-title">{lv.title}</span>{' '}
          <span class="ar" lang="ar" dir="rtl">
            {lv.titleAr}
          </span>
        </p>
      )}
      {next && nextUnit ? (
        <NextCard
          lesson={next}
          unit={nextUnit}
          content={content}
          progress={progress}
          resume={loadPlace(storage(), next.id, content) !== null}
          waiting={waitingCount(content, progress, today)}
        />
      ) : (
        <p class="all-done">Every lesson is done. Mabrook!</p>
      )}
      <KitchenLink />
      <a class="row spelling-link" href="#/spelling">
        <span class="row-mark ar" lang="ar" aria-hidden="true">
          ص
        </span>
        <span class="row-text">
          <strong>Spelling</strong>
          <small>Sound-alike letters, long vowels, family texts</small>
        </span>
        <ChevronRight class="row-go" aria-hidden="true" />
      </a>
      <a class="row spelling-link" href="#/grammar">
        <span class="row-mark ar" lang="ar" aria-hidden="true">
          ة
        </span>
        <span class="row-text">
          <strong>How Arabic works</strong>
          <small>Silent letters, and when "el" changes</small>
        </span>
        <ChevronRight class="row-go" aria-hidden="true" />
      </a>
      <a class="row spelling-link" href="#/fazzoura">
        <span class="row-mark ar" lang="ar" aria-hidden="true">
          ؟
        </span>
        <span class="row-text">
          <strong>Fazzoura of the day</strong>
          <small>Films, songs, food and football every Egyptian knows</small>
        </span>
        <ChevronRight class="row-go" aria-hidden="true" />
      </a>
      <div class="units">
        {content.units.map((u) => (
          <UnitSection key={u.n} unit={u} content={content} progress={progress} next={next} earned={earned} />
        ))}
      </div>
    </main>
  );
}

function NextCard({
  lesson,
  unit,
  content,
  progress,
  resume,
  waiting,
}: {
  lesson: Lesson;
  unit: Unit;
  content: Content;
  progress: Progress;
  /** She left this lesson partway, so it carries on. */
  resume: boolean;
  /** Phrases due for review; past NUDGE_AT the card suggests reviewing first. */
  waiting: number;
}) {
  const done = unit.lessons.filter((l) => l.id in progress.lessonsDone).length;
  const minutes = Math.round(teachingItems(lesson, content).length * 0.5 + 3);
  return (
    <section class="next-card" aria-label="Next lesson">
      <p class="next-unit">
        Unit {unit.n} · {unit.title}
      </p>
      <h2 class="next-title">{lesson.title}</h2>
      <div
        class="next-track"
        role="progressbar"
        aria-label="Unit progress"
        aria-valuemin={0}
        aria-valuemax={unit.lessons.length}
        aria-valuenow={done}
      >
        <div class="next-fill" style={{ width: `${(done / unit.lessons.length) * 100}%` }} />
      </div>
      <p class="next-meta">
        Lesson {lesson.n} of {unit.lessons.length} · about {minutes} min
      </p>
      <a class="next-go" href={`#/lesson/${lesson.id}`}>
        {resume ? 'Carry on' : 'Start lesson'}
        <ChevronRight aria-hidden="true" />
      </a>
      {waiting > NUDGE_AT && (
        <a class="next-nudge" href="#/review">
          Review first? {waiting} waiting
        </a>
      )}
    </section>
  );
}

interface UnitProps {
  unit: Unit;
  content: Content;
  progress: Progress;
  next: Lesson | null;
  earned: boolean;
}

function UnitSection({ unit: u, content, progress, next, earned }: UnitProps) {
  return (
    <section class="unit" aria-labelledby={`unit-${u.n}`}>
      <div class="unit-head">
        <h2 id={`unit-${u.n}`}>
          Unit {u.n} · {u.title}
        </h2>
        <span class="ar" lang="ar" dir="rtl">
          {u.titleAr}
        </span>
        {earned && <Stars n={unitStars(u, progress)} />}
        {earned && <StrongCount unit={u} content={content} progress={progress} />}
      </div>
      <LessonRows unit={u} content={content} progress={progress} next={next} />
    </section>
  );
}

/** "12/36 strong": the unit's phrases at Strong or Mastered; ones not met yet count as not strong. */
function StrongCount({ unit, content, progress }: { unit: Unit; content: Content; progress: Progress }) {
  const ids = Object.values(content.phrases)
    .filter((p) => p.unit === unit.n)
    .map((p) => p.id);
  const strong = ids.filter((id) => stageOf(progress.cards[id]) >= 3).length;
  return (
    <a class="unit-strong" href={`#/phrases/${unit.n}`} aria-label={`Unit ${unit.n} phrases: ${strong} of ${ids.length} strong`}>
      {strong}/{ids.length} strong
    </a>
  );
}
