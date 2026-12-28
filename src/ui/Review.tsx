import { useState } from 'preact/hooks';
import { stopAudio } from '../audio/player';
import type { Content } from '../content/types';
import { addDays, type Day } from '../domain/dates';
import { awardBadges, earnedBadges } from '../domain/badges';
import { awardPlates, badgePrize, GLASS_LINE, summaryPrizes, TEA_LINE, type SummaryPrizes } from '../domain/prizes';
import { GLASS_XP, streak } from '../domain/streak';
import { ActionButton, MasriLine, PlateToast, PrizeFlow, StatTiles } from './Prizes';
import { FazzouraLink } from './Fazzoura';
import { glassLine } from './Summary';
import { TeaGlass } from './TeaGlass';
import { ALL_CLEAR_XP, reviewRoundXp } from '../domain/game';
import { addXp, type Progress } from '../domain/progress';
import { grade, isTricky, memoryOf, stageOf, type Card } from '../domain/srs';
import { buildReviewQuestions, type Q } from '../practice/questions';
import { mulberry32 } from '../practice/rng';
import { countReviews, everyLearned, ROUND_SIZE, roundsOf, todaysList, waitingCount } from '../practice/today';
import { NewBadges } from './Badges';
import { useApp } from './ctx';
import { BackBar, LeaveSheet, LessonHeader, MainButton, RotateCcw } from './kit';
import { PhraseCard } from './PhraseCard';
import { Practice, type PracticeResult } from './Practice';
import { TabBar } from './TabBar';

export interface Round {
  ids: string[];
  questions: Q[];
  /** Tricky phrases, asked once more at the end of the round; never graded. */
  encore: Q[];
  /** Tricky phrases, whose cards show before the round. */
  tricky: string[];
}

/** Round `n` of today's review: one question per phrase, harder as it gets stronger. */
export function roundQuestions(ids: string[], n: number, c: Content, p: Progress, seed: number): Round {
  const rand = mulberry32(seed + n);
  const opts = { typing: p.settings.typing, stageOf: (id: string) => stageOf(p.cards[id]) };
  const questions = buildReviewQuestions(ids, c, rand, opts);
  const tricky = ids.filter((id) => isTricky(p.cards[id]));
  const encore = tricky.length ? buildReviewQuestions(tricky, c, rand, opts) : [];
  return { ids, questions, encore, tricky };
}

type Phase = { kind: 'teach'; at: number } | { kind: 'ask' } | { kind: 'break' } | { kind: 'end' };

interface RoundResult {
  answered: number;
  /** Right on the first try. */
  right: number;
  xp: number;
  stronger: number;
  nowStrong: number;
  /** Achievements earned with this round. */
  badges: string[];
  /** The glass's pour and what this round won (design note). */
  prizes: SummaryPrizes;
  xpToday: number;
  streak: number;
}

interface Tally {
  answered: number;
  right: number;
  base: number;
  runs: number;
  stronger: number;
  nowStrong: number;
  cleared: boolean;
}

const EMPTY: Tally = { answered: 0, right: 0, base: 0, runs: 0, stronger: 0, nowStrong: 0, cleared: false };
const startOf = (r: Round): Phase => (r.tricky.length ? { kind: 'teach', at: 0 } : { kind: 'ask' });

/**
 * Today's review (design 6.3): the phrases most likely forgotten, up to 100 a day, in rounds of 20.
 * Each round is graded and saved when it ends; leaving mid-round loses only that round.
 * With `all`, review everything: every learned phrase, due or not, outside the daily 100 and its All clear.
 */
export function ReviewScreen({ seed, all = false }: { seed?: number; all?: boolean }) {
  const { content, progress, update, today, now } = useApp();
  const [base] = useState(() => seed ?? Date.now());
  const [plan] = useState(() => roundsOf((all ? everyLearned : todaysList)(content, progress, today)));
  const [n, setN] = useState(0);
  const [round, setRound] = useState<Round | null>(() => (plan.length ? roundQuestions(plan[0], 0, content, progress, base) : null));
  const [phase, setPhase] = useState<Phase>(() => (round ? startOf(round) : { kind: 'ask' }));
  const [last, setLast] = useState<RoundResult>({
    answered: 0,
    right: 0,
    xp: 0,
    stronger: 0,
    nowStrong: 0,
    badges: [],
    prizes: { full: false, from: 0, to: 0, cubes: 0, postcards: [], drinks: [], plates: [] },
    xpToday: 0,
    streak: 0,
  });
  const [won, setWon] = useState<string[]>([]);
  const [tally, setTally] = useState<Tally>(EMPTY);
  const [asking, setAsking] = useState(false);
  /** The tricky card she has gone back to; null on the step she is up to. */
  const [look, setLook] = useState<number | null>(null);

  if (!round) return <NothingToReview content={content} progress={progress} today={today} />;

  const left = plan.slice(n + 1).flat().length;

  function finishRound(r: PracticeResult) {
    if (!round) return;
    const day = now();
    const before = progress.cards;
    const graded: Record<string, Card> = {};
    const easy = new Set(r.easy);
    for (const id of round.ids) if (before[id]) graded[id] = grade(before[id], r.firstTry[id] ?? true, day, easy.has(id));
    const changed = Object.keys(graded);
    const stronger = changed.filter((id) => memoryOf(graded[id]).s > memoryOf(before[id]).s).length;
    const nowStrong = changed.filter((id) => stageOf(before[id]) < 3 && stageOf(graded[id]) >= 3).length;
    const xp = reviewRoundXp(round.ids.length, r.bestRun);
    const counted = (q: Progress, k: number) => (all ? q : countReviews(q, day, k));
    const after = counted({ ...progress, cards: { ...before, ...graded } }, round.ids.length);
    const isLast = n === plan.length - 1;
    const cleared = !all && isLast && todaysList(content, after, day).length === 0;
    const gained = xp.total + (cleared ? ALL_CLEAR_XP : 0);
    const ids = round.ids;
    const events = { perfectRound: ids.length >= ROUND_SIZE && ids.every((id) => r.firstTry[id] ?? true) };
    const finished = addXp(after, gained, day);
    const badges = earnedBadges(content, finished, day, events);
    const prizes = summaryPrizes(content, progress, finished, day, badges);
    update((p) => {
      const cards = { ...p.cards };
      for (const id of ids) if (p.cards[id]) cards[id] = grade(p.cards[id], r.firstTry[id] ?? true, day, easy.has(id));
      return awardPlates(content, awardBadges(content, addXp(counted({ ...p, cards }, ids.length), gained, day), day, events).p, day);
    });
    setLast({ answered: ids.length, right: ids.filter((id) => r.firstTry[id] ?? true).length, xp: xp.total, stronger, nowStrong, badges, prizes, xpToday: finished.xpByDay[day] ?? 0, streak: streak(finished.xpByDay, day).count });
    setWon((w) => [...w, ...badges]);
    setTally((t) => ({
      answered: t.answered + ids.length,
      right: t.right + ids.filter((id) => r.firstTry[id] ?? true).length,
      base: t.base + xp.base,
      runs: t.runs + xp.runs,
      stronger: t.stronger + stronger,
      nowStrong: t.nowStrong + nowStrong,
      cleared,
    }));
    setPhase(isLast ? { kind: 'end' } : { kind: 'break' });
  }

  function keepGoing() {
    const next = n + 1;
    const r = roundQuestions(plan[next], next, content, progress, base);
    window.scrollTo(0, 0);
    setN(next);
    setRound(r);
    setPhase(startOf(r));
  }

  if (phase.kind === 'break') {
    const done = tally.answered;
    const plain = last.badges.filter((id) => !badgePrize(id));
    return (
      <PrizeFlow
        prizes={last.prizes}
        streak={last.streak}
        final={{ label: 'Keep going', onClick: keepGoing }}
        summary={(main) => (
          <main class="screen summary round-break">
            <p class="label">Round {n + 1} done</p>
            <h1>{last.xpToday >= GLASS_XP ? 'Your glass is full' : 'Your glass is filling up'}</h1>
            <p class="sub">
              {last.answered} phrases reviewed. {last.stronger} got stronger.
            </p>
            <div class="glass-stage">
              <TeaGlass xp={last.xpToday} from={last.prizes.from} streak={last.streak} cubes={last.prizes.cubes} size={180} />
            </div>
            <StatTiles
              tiles={[
                { value: last.answered, label: 'reviewed' },
                { value: percent(last.right, last.answered), unit: '%', label: 'right first try' },
                { value: last.stronger, label: 'stronger', plus: true },
              ]}
            />
            <p class="round-xp">+{last.xp} XP</p>
            <div
              class="today-bar"
              role="progressbar"
              aria-label="Today's review"
              aria-valuemin={0}
              aria-valuemax={done + left}
              aria-valuenow={done}
            >
              <span style={{ width: `${(100 * done) / (done + left)}%` }} />
            </div>
            <p class="left-today">
              {left} left{all ? '' : ' today'}{last.nowStrong > 0 ? ` · ${last.nowStrong} now strong` : ''}
            </p>
            <MasriLine line={last.xpToday >= GLASS_XP ? GLASS_LINE : TEA_LINE} />
            {plain.length > 0 && <NewBadges ids={plain} />}
            <div class="summary-actions">
              <ActionButton action={main} />
              <a class="text-link" href="#/">
                Done for now
              </a>
            </div>
            {last.prizes.plates.length > 0 && <PlateToast lessons={last.prizes.plates} />}
          </main>
        )}
      />
    );
  }

  if (phase.kind === 'end') {
    const waiting = waitingCount(content, progress, now());
    const xpToday = progress.xpByDay[now()] ?? 0;
    const plain = won.filter((id) => !badgePrize(id));
    return (
      <PrizeFlow
        prizes={last.prizes}
        streak={last.streak}
        final={{ label: 'Home', href: '#/' }}
        summary={(main) => (
          <main class="screen summary">
            <div class="glass-stage">
              <TeaGlass xp={xpToday} from={last.prizes.from} streak={last.streak} cubes={last.prizes.cubes} size={150} />
            </div>
            <h1>{tally.cleared ? 'All clear' : all ? 'Everything reviewed' : "That's today's review"}</h1>
            <p class="mabrook">
              <span class="ar" lang="ar" dir="rtl">
                مبروك!
              </span>{' '}
              Mabrook!
            </p>
            <StatTiles
              tiles={[
                { value: tally.answered, label: 'reviewed' },
                { value: percent(tally.right, tally.answered), unit: '%', label: 'right first try' },
                { value: tally.stronger, label: 'stronger', plus: true },
              ]}
            />
            <ul class="xp-lines">
              <li>
                Review <b>+{tally.base}</b>
              </li>
              {tally.runs > 0 && (
                <li>
                  Runs in a row <b>+{tally.runs}</b>
                </li>
              )}
              {tally.cleared && (
                <li>
                  All clear <b>+{ALL_CLEAR_XP}</b>
                </li>
              )}
              <li class="goal">{glassLine(xpToday)}</li>
            </ul>
            {tally.nowStrong > 0 && <p class="left-today">Now strong: {tally.nowStrong}</p>}
            {waiting > 0 && <p class="left-today">{waiting} more wait for tomorrow.</p>}
            {plain.length > 0 && <NewBadges ids={plain} />}
            <FazzouraLink />
            <div class="summary-actions">
              <ActionButton action={main} />
            </div>
            {last.prizes.plates.length > 0 && <PlateToast lessons={last.prizes.plates} />}
          </main>
        )}
      />
    );
  }

  const sheet = asking && (
    <LeaveSheet
      what="review"
      body={n === 0 ? undefined : "This round won't be saved. The rounds you finished are kept."}
      onStay={() => setAsking(false)}
      onLeave={() => {
        location.hash = '#/';
      }}
    />
  );

  const cards = round.tricky;
  const at = phase.kind === 'teach' ? phase.at : cards.length;
  const shown = look ?? at;
  const show = (i: number) => {
    stopAudio();
    window.scrollTo(0, 0);
    setLook(i < at ? i : null);
  };
  const onBack = shown > 0 ? () => show(shown - 1) : undefined;

  return (
    <main class="screen lesson">
      {shown < cards.length && (
        <>
          <LessonHeader
            step={shown}
            total={cards.length + round.questions.length + round.encore.length}
            onQuit={() => setAsking(true)}
            onBack={onBack}
          />
          <PhraseCard key={cards[shown]} item={[cards[shown]]} autoPlay label="Tricky one · a quick look first" />
          <div class="bottom-bar">
            <MainButton
              label="Got it, next"
              onClick={() => {
                if (look !== null) show(look + 1);
                else setPhase(at + 1 < cards.length ? { kind: 'teach', at: at + 1 } : { kind: 'ask' });
              }}
            />
          </div>
        </>
      )}
      {phase.kind === 'ask' && (
        <div hidden={look !== null}>
          <Practice
            key={n}
            questions={round.questions}
            encore={round.encore}
            before={cards.length}
            onFinish={finishRound}
            onQuit={() => setAsking(true)}
            onBack={onBack}
            stageOf={(id) => stageOf(progress.cards[id])}
            rate
          />
        </div>
      )}
      {sheet}
    </main>
  );
}

const percent = (part: number, whole: number) => Math.round((100 * part) / Math.max(whole, 1));

function NothingToReview({ content, progress, today }: { content: Content; progress: Progress; today: Day }) {
  const waiting = waitingCount(content, progress, today);
  return (
    <main class="screen with-tabs">
      <BackBar />
      <h1>Review</h1>
      <section class="card empty-card">
        <div class="empty-icon" aria-hidden="true">
          <RotateCcw />
        </div>
        {waiting > 0 ? (
          <>
            <h2>That's today's review</h2>
            <p>{waiting} more wait for tomorrow.</p>
          </>
        ) : (
          <>
            <h2>Nothing due today</h2>
            <p>{comingBack(content, progress.cards, today)}</p>
          </>
        )}
      </section>
      <TabBar current="today" />
    </main>
  );
}

/** How many phrases come back next, and when ("tomorrow", "on Monday", "on 3 January"). */
export function nextBack(c: Content, cards: Record<string, Card>, today: Day): { n: number; when: string } | null {
  const due = Object.entries(cards)
    .filter(([id, card]) => id in c.phrases && card.due > today)
    .map(([, card]) => card.due)
    .sort();
  const first = due[0];
  if (!first) return null;
  const date = new Date(`${first}T12:00:00`);
  const when =
    first === addDays(today, 1)
      ? 'tomorrow'
      : first <= addDays(today, 6)
        ? `on ${date.toLocaleDateString('en-GB', { weekday: 'long' })}`
        : `on ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`;
  return { n: due.filter((d) => d === first).length, when };
}

/** When the next phrases come back, for the empty review screen. */
export function comingBack(c: Content, cards: Record<string, Card>, today: Day): string {
  const next = nextBack(c, cards, today);
  if (!next) return "Finish a lesson and its phrases will come back here just before you'd forget them.";
  return next.n === 1 ? `1 phrase comes back ${next.when}.` : `${next.n} phrases come back ${next.when}.`;
}
