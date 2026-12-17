import { phraseClip } from '../audio/clips';
import { teachingItems } from '../content/load';
import type { Content, Lesson, Phrase, Unit } from '../content/types';
import type { Day } from '../domain/dates';
import { level, totalXp, unitStars } from '../domain/game';
import type { Progress } from '../domain/progress';
import { streak } from '../domain/streak';
import { stageOf } from '../domain/srs';
import { NUDGE_AT, todaysList, waitingCount } from '../practice/today';
import { Check, ChevronRight, Flame, MessageCircle, PlayButton, RotateCcw } from './kit';
import { Stars } from './Stars';
import { badgePrize, dishFor, finishedUnits, sugarCubeCount } from '../domain/prizes';
import { GLASS_XP } from '../domain/streak';
import { artUrl } from './Prizes';
import { TeaGlass } from './TeaGlass';
import { loadPlace } from '../practice/place';
import { storage } from '../state';
import { nextBack } from './Review';

/** The first lesson not done yet, in unit order. */
export function nextLesson(c: Content, p: Progress): Lesson | null {
  for (const u of c.units) for (const l of u.lessons) if (!(l.id in p.lessonsDone)) return l;
  return null;
}

function greeting(hour = new Date().getHours()): string {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function Home({ content, progress, today }: { content: Content; progress: Progress; today: Day }) {
  const next = nextLesson(content, progress);
  const nextUnit = next ? content.units.find((u) => u.n === next.unit) : undefined;
  const waiting = waitingCount(content, progress, today);
  const listed = todaysList(content, progress, today).length;
  const s = streak(progress.xpByDay, today);
  const xp = totalXp(progress);
  const earned = xp > 0;
  const lv = level(xp);
  const name = progress.settings.name.trim();
  const learned = Object.keys(progress.cards)
    .filter((id) => id in content.phrases)
    .sort();
  const dayNumber = Math.floor(Date.parse(`${today}T00:00:00Z`) / 86_400_000);
  const todays = learned.length ? content.phrases[learned[dayNumber % learned.length]] : null;

  return (
    <main class="screen home with-tabs">
      <header class="home-top">
        <div>
          <p class="hello">{greeting()}</p>
          <h1 class="ahlan">
            {name ? `Ahlan, ${name}!` : 'Ahlan!'}
            <span class="ar" lang="ar" dir="rtl">
              أهلاً
            </span>
          </h1>
        </div>
        {s.count > 0 && (
          <span class="streak">
            <Flame aria-hidden="true" />
            {plural(s.count, 'day')}
          </span>
        )}
      </header>

      {earned && (
        <div class="level-line">
          <TeaGlass xpToday={progress.xpByDay[today] ?? 0} streak={s.count} cubes={sugarCubeCount(progress.xpByDay)} mint={(progress.xpByDay[today] ?? 0) >= GLASS_XP} />
          <a class="level-btn" href="#/sufra">
            <span class="level-n">Level {lv.n}</span> · <span class="level-title">{lv.title}</span>{' '}
            <span class="ar" lang="ar" dir="rtl">
              {lv.titleAr}
            </span>
          </a>
        </div>
      )}

      <a class={listed ? 'review-card due' : 'review-card'} href="#/review">
        <span class="review-icon">
          <RotateCcw aria-hidden="true" />
        </span>
        <span class="row-text">
          <strong>Today's review</strong>
          <small>{reviewLine(content, progress, today, listed, waiting)}</small>
        </span>
        <ChevronRight class="row-go" aria-hidden="true" />
      </a>

      {next && nextUnit ? (
        <NextCard
          lesson={next}
          unit={nextUnit}
          content={content}
          progress={progress}
          resume={loadPlace(storage(), next.id, content) !== null}
          waiting={waiting}
        />
      ) : (
        <p class="all-done">Every lesson is done. Mabrook!</p>
      )}

      {todays && <TodaysPhrase phrase={todays} helper={progress.settings.helper !== 'off'} />}

      {earned && <SufraRow content={content} progress={progress} />}

      {content.units.map((u) => (
        <UnitSection key={u.n} unit={u} content={content} progress={progress} next={next} earned={earned} />
      ))}
    </main>
  );
}

/** Your sufra on Home: the dishes won so far (design 6.10), linking to the table. */
function SufraRow({ content, progress }: { content: Content; progress: Progress }) {
  const units = finishedUnits(content, progress);
  const dishes = units.map(dishFor).filter((d) => d !== undefined);
  const prizes = Object.keys(progress.badges).filter((id) => badgePrize(id)).length;
  const firstOpen = content.units.find((u) => !units.includes(u.n));
  const line = dishes.length
    ? `${dishes.length === 1 ? '1 dish' : `${dishes.length} dishes`} · ${plural(prizes, 'prize')}`
    : `Finish Unit ${firstOpen?.n ?? 1} for its first dish`;
  return (
    <a class="sufra-row" href="#/sufra">
      <span class="sufra-thumbs">
        {dishes.slice(-4).map((d) => (
          <img key={d.id} src={artUrl(d.id)} alt={d.name} width={36} height={36} />
        ))}
        {!dishes.length && <span class="sufra-empty" aria-hidden="true" />}
      </span>
      <span class="row-text">
        <strong>Your sufra</strong>
        <small>{line}</small>
      </span>
      <ChevronRight class="row-go" aria-hidden="true" />
    </a>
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

function TodaysPhrase({ phrase, helper }: { phrase: Phrase; helper: boolean }) {
  return (
    <section class="today-card" aria-label="Today's phrase">
      <div class="today-text">
        <p class="label">Today's phrase</p>
        {helper && <p class="today-tr">{phrase.tr}</p>}
        <p class="today-en">{phrase.en}</p>
        <p class="today-ar ar" lang="ar" dir="rtl">
          {phrase.ar}
        </p>
      </div>
      <PlayButton clip={phraseClip(phrase.id)} size="small" />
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
  const chatDone = u.dialogue ? u.dialogue.id in progress.dialoguesDone : false;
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
      <ol class="rows" aria-label={`Unit ${u.n} lessons`}>
        {u.lessons.map((l) => {
          const done = l.id in progress.lessonsDone;
          const isNext = next?.id === l.id;
          const count = plural(teachingItems(l, content).length, 'phrase');
          return (
            <li key={l.id}>
              <a
                class={`row${done ? ' done' : ''}${isNext ? ' next' : ''}`}
                href={`#/lesson/${l.id}`}
                aria-label={`Lesson ${l.n}: ${l.title}${done ? ', done' : isNext ? ', up next' : ''}`}
                aria-current={isNext ? 'step' : undefined}
              >
                <span class="row-mark" aria-hidden="true">
                  {done ? <Check /> : l.n}
                </span>
                <span class="row-text">
                  <strong>{l.title}</strong>
                  <small>{done ? `Done · ${count}` : isNext ? `Up next · ${count}` : count}</small>
                </span>
                <ChevronRight class="row-go" aria-hidden="true" />
              </a>
            </li>
          );
        })}
        {u.dialogue && (
          <li>
            <a
              class={`row talk${chatDone ? ' done' : ''}`}
              href={`#/dialogue/${u.n}`}
              aria-label={`Chat: ${u.dialogue.title}${chatDone ? ', done' : ''}`}
            >
              <span class="row-mark" aria-hidden="true">
                {chatDone ? <Check /> : <MessageCircle />}
              </span>
              <span class="row-text">
                <strong>Chat: {u.dialogue.title}</strong>
                <small>{chatDone ? 'Done · the whole conversation' : 'The whole conversation, line by line'}</small>
              </span>
              <ChevronRight class="row-go" aria-hidden="true" />
            </a>
          </li>
        )}
      </ol>
    </section>
  );
}

/** The review card's line: what's waiting today, or that it's done and when phrases come back. */
function reviewLine(c: Content, p: Progress, today: Day, listed: number, waiting: number): string {
  if (listed) return `${plural(listed, 'phrase')} · about ${Math.max(1, Math.round(listed / 4))} min`;
  if (waiting) return `Done for today · ${waiting} wait for tomorrow`;
  if (p.reviewsByDay[today]) {
    const next = nextBack(c, p.cards, today);
    return next ? `All clear · ${next.n} more ${next.when}` : 'All clear';
  }
  return 'Nothing due today';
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
