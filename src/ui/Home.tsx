import { phraseClip } from '../audio/clips';
import type { Content, Lesson, Phrase } from '../content/types';
import type { Day } from '../domain/dates';
import { dishFor, finishedUnits, glassLevel, sugarCubeCount, tablePlaces } from '../domain/prizes';
import { TYPING_AFTER, type Progress } from '../domain/progress';
import { stageOf } from '../domain/srs';
import { GLASS_XP, glassCount, glassesOfTea } from '../domain/tea';
import { loadPlace } from '../practice/place';
import { todaysList, waitingCount } from '../practice/today';
import { storage } from '../state';
import { useApp } from './ctx';
import { ChevronRight, MainButton, PlayButton, SecondButton } from './kit';
import { KitchenLink } from './Kitchen';
import { LessonRows } from './LessonRows';
import { artUrl } from './Prizes';
import { nextBack } from './Review';
import { FazzouraLink } from './Fazzoura';
import { GlassIcon, TeaGlass } from './TeaGlass';

/** The first lesson not done yet, from her starting unit on, then in the units she skipped. */
export function nextLesson(c: Content, p: Progress): Lesson | null {
  const from = p.settings.startUnit;
  const order = [...c.units.filter((u) => u.n >= from), ...c.units.filter((u) => u.n < from)];
  for (const u of order) for (const l of u.lessons) if (!(l.id in p.lessonsDone)) return l;
  return null;
}

/** The greeting for the time of day, in English and Masri. */
export function greeting(hour = new Date().getHours()): { en: string; tr: string; ar: string } {
  if (hour < 12) return { en: 'Good morning', tr: 'saba7 el-kheir!', ar: 'صباح الخير' };
  if (hour < 18) return { en: 'Good afternoon', tr: 'masa2 el-kheir!', ar: 'مساء الخير' };
  return { en: 'Good evening', tr: 'masa2 el-kheir!', ar: 'مساء الخير' };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * Today (design note): the review first, inside today's tea card; then how strong her phrases
 * are, today's phrase and the sufra. Every lesson opens from here too, unit by unit.
 */
export function Home({ content, progress, today }: { content: Content; progress: Progress; today: Day }) {
  const next = nextLesson(content, progress);
  const listed = todaysList(content, progress, today).length;
  const waiting = waitingCount(content, progress, today);
  const glasses = glassCount(progress.xpByDay);
  const name = progress.settings.name.trim();
  const g = greeting();
  const learned = Object.keys(progress.cards)
    .filter((id) => id in content.phrases)
    .sort();
  const dayNumber = Math.floor(Date.parse(`${today}T00:00:00Z`) / 86_400_000);
  const todays = learned.length ? content.phrases[learned[dayNumber % learned.length]] : null;

  return (
    <main class="screen home with-tabs">
      <header class="home-top">
        <div>
          <h1>
            {g.en}
            {name ? `, ${name}` : ''}
          </h1>
          <p class="sub">
            {g.tr}{' '}
            <span class="ar" lang="ar" dir="rtl">
              {g.ar}
            </span>
          </p>
        </div>
        {glasses > 0 && (
          <span class="pill glasses-pill" role="img" aria-label={`${glassesOfTea(glasses)} so far`}>
            <GlassIcon />
            {glasses}
          </span>
        )}
      </header>

      <TeaCard
        xp={progress.xpByDay[today] ?? 0}
        glasses={glasses}
        cubes={sugarCubeCount(progress.xpByDay)}
        listed={listed}
        next={next}
        resume={next ? loadPlace(storage(), next.id, content) !== null : false}
        reviewLine={reviewLine(content, progress, today, waiting)}
      />

      <FazzouraLink />

      <KitchenLink fresh />

      {offerTyping(progress) && <TypingOffer />}

      <AllLessons content={content} progress={progress} next={next} />

      {learned.length > 0 && <PhrasesCard content={content} progress={progress} today={today} learned={learned.length} />}

      {todays && <TodaysPhrase phrase={todays} helper={progress.settings.helper !== 'off'} />}

      <SufraCard content={content} progress={progress} />
    </main>
  );
}

interface TeaProps {
  xp: number;
  glasses: number;
  cubes: number;
  /** Phrases in today's review. */
  listed: number;
  next: Lesson | null;
  resume: boolean;
  /** When nothing is listed: where the review stands. */
  reviewLine: string;
}

/** Today's glass: how full it is and the one step that fills it, the review first. */
function TeaCard({ xp, glasses, cubes, listed, next, resume, reviewLine }: TeaProps) {
  const level = glassLevel(xp);
  const full = xp >= GLASS_XP;
  const state = full ? 'Full. Well done!' : level >= 0.6 ? 'Nearly full' : level >= 0.45 ? 'Half full' : xp > 0 ? 'Started' : 'Ready to fill';
  const lessonHref = next ? `#/lesson/${next.id}` : undefined;
  let line: string;
  let action: { label: string; href: string } | undefined;
  if (listed > 0) {
    line = full ? "Today's review is still waiting." : `Review ${plural(listed, 'phrase')}, then one new lesson fills it.`;
    action = { label: `Start review · ${listed}`, href: '#/review' };
  } else if (next && lessonHref) {
    line = full ? 'Anything more today is extra.' : 'One new lesson fills it.';
    action = { label: resume ? 'Carry on' : full ? 'Next lesson' : 'Start a lesson', href: lessonHref };
  } else {
    line = 'Every lesson is done. Mabrook!';
  }
  return (
    <section class="tea-card" aria-label="Today's glass">
      <TeaGlass xp={xp} glasses={glasses} cubes={cubes} size={104} />
      <div class="tea-text">
        <p class="label">Today's glass</p>
        <p class="big">{state}</p>
        <p>{line}</p>
        {action && (
          <a class="btn-white" href={action.href}>
            {action.label}
          </a>
        )}
        {listed > 0 && next && lessonHref ? (
          <a class="tea-more" href={lessonHref}>
            {resume ? 'Or carry on' : 'Or start'}: {next.title}
          </a>
        ) : (
          listed === 0 && <p class="tea-more">Today's review: {reviewLine}</p>
        )}
      </div>
    </section>
  );
}

const offerTyping = (p: Progress) =>
  !p.settings.typing && !p.settings.typingAsked && Object.keys(p.lessonsDone).length >= TYPING_AFTER;

/** Asked once, after her first few lessons: typing needs an Arabic keyboard, so it says how to add one. */
function TypingOffer() {
  const { update } = useApp();
  const answer = (typing: boolean) => update((p) => ({ ...p, settings: { ...p.settings, typing, typingAsked: true } }));
  return (
    <section class="card typing-offer" aria-labelledby="typing-offer-title">
      <h2 id="typing-offer-title">Try typing in Arabic?</h2>
      <p>Typing a word helps you remember it. You'll need an Arabic keyboard on your phone or computer.</p>
      <p class="typing-how">
        On an iPhone: Settings → General → Keyboard → Keyboards → Add New Keyboard → Arabic. Then the globe key switches between keyboards.
      </p>
      <div class="btn-pair">
        <SecondButton label="Not now" onClick={() => answer(false)} />
        <MainButton label="Turn on typing" onClick={() => answer(true)} />
      </div>
      <p class="sub">You can change this any time in Settings.</p>
    </section>
  );
}

/** Every unit, closed to one row each so Home stays short; a tap shows its lessons and chat. */
function AllLessons({ content, progress, next }: { content: Content; progress: Progress; next: Lesson | null }) {
  const done = (ls: Lesson[]) => ls.filter((l) => l.id in progress.lessonsDone).length;
  const all = content.units.flatMap((u) => u.lessons);
  return (
    <section class="card all-lessons" aria-labelledby="all-lessons-title">
      <div class="card-head">
        <h2 id="all-lessons-title">All lessons</h2>
        <span class="sub">
          {done(all)} of {all.length} done
        </span>
      </div>
      {content.units.map((u) => (
        <details key={u.n}>
          <summary>
            <span class="unit-name">
              Unit {u.n} · {u.title}
            </span>
            <span class="unit-count">
              {done(u.lessons)}/{u.lessons.length}
            </span>
            <ChevronRight aria-hidden="true" />
          </summary>
          <LessonRows unit={u} content={content} progress={progress} next={next} />
        </details>
      ))}
      <a class="text-link" href="#/start/check">
        Find my starting point
      </a>
    </section>
  );
}

const TAG = { strong: 'Strong', grow: 'Growing', due: 'Due today' } as const;

/** How strong her phrases are, lesson by lesson: the last four lessons she has met. */
function PhrasesCard({ content, progress, today, learned }: { content: Content; progress: Progress; today: Day; learned: number }) {
  const due = new Set(todaysList(content, progress, today));
  const rows = content.units
    .flatMap((u) => u.lessons)
    .flatMap((l) => {
      const ids = l.phraseIds.filter((id) => progress.cards[id]);
      if (!ids.length) return [];
      const stages = ids.map((id) => stageOf(progress.cards[id]));
      const bars = Math.max(1, Math.min(5, Math.round(stages.reduce<number>((a, b) => a + b, 0) / stages.length) + 1));
      const tag: keyof typeof TAG = ids.some((id) => due.has(id)) ? 'due' : stages.every((st) => st >= 3) ? 'strong' : 'grow';
      return [{ l, bars, tag }];
    })
    .slice(-4);
  const unit = rows.length ? rows[rows.length - 1].l.unit : 1;
  return (
    <section class="card phrases-card" aria-labelledby="phrases-title">
      <div class="card-head">
        <h2 id="phrases-title">Your phrases</h2>
        <span class="sub">{learned} learned</span>
      </div>
      <ul class="lesson-rows">
        {rows.map(({ l, bars, tag }) => (
          <li key={l.id} class="lesson-row">
            <span>{l.title}</span>
            <span class="row-end">
              <span class={`strength${tag === 'due' ? ' due' : ''}`} role="img" aria-label={`Strength ${bars} of 5`}>
                {[1, 2, 3, 4, 5].map((i) => (
                  <i key={i} class={i <= bars ? 'on' : ''} />
                ))}
              </span>
              <span class={`tag ${tag}`}>{TAG[tag]}</span>
            </span>
          </li>
        ))}
      </ul>
      <a class="btn-second review-all" href="#/review/all">
        Review everything · {learned}
      </a>
      <a class="text-link" href={`#/phrases/${unit}`}>
        See every phrase
      </a>
      <a class="text-link" href="#/said">
        I said one for real
      </a>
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

/** Your sufra: the dishes won so far, linking to the table. */
function SufraCard({ content, progress }: { content: Content; progress: Progress }) {
  const dishes = finishedUnits(content, progress)
    .map(dishFor)
    .filter((d) => d !== undefined);
  const places = tablePlaces(content.units.length);
  return (
    <a class="card sufra-card" href="#/sufra">
      <span class="row-text">
        <span class="label">Your sufra</span>
        <strong>
          {dishes.length} of {places} dishes
        </strong>
        <small>A new dish for every unit you finish.</small>
      </span>
      <span class="sufra-thumbs">
        {dishes.slice(-3).map((d) => (
          <img key={d.id} src={artUrl(d.id)} alt={d.name} width={44} height={44} />
        ))}
        {Array.from({ length: Math.max(0, 3 - dishes.length) }, (_, i) => (
          <span key={i} class="sufra-empty" aria-hidden="true" />
        ))}
      </span>
    </a>
  );
}

/** Where today's review stands once nothing is listed: done, all clear, or nothing due. */
function reviewLine(c: Content, p: Progress, today: Day, waiting: number): string {
  if (waiting) return `done for today · ${waiting} wait for tomorrow`;
  if (p.reviewsByDay[today]) {
    const next = nextBack(c, p.cards, today);
    return next ? `all clear · ${next.n} more ${next.when}` : 'all clear';
  }
  return 'nothing due today';
}
