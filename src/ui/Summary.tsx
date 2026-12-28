import { RUN_BONUS, RUN_LENGTH } from '../domain/game';
import { badgePrize, type SummaryPrizes } from '../domain/prizes';
import { GLASS_XP, GOAL_XP } from '../domain/streak';
import type { ComponentChildren } from 'preact';
import { NewBadges } from './Badges';
import { ActionButton, PlateToast, PrizeFlow, StatTiles, type Action } from './Prizes';
import { Check, SecondButton } from './kit';
import { TeaGlass } from './TeaGlass';

export interface Chip {
  ar: string;
  en: string;
}

interface Props {
  title: string;
  xp: { total: number; base: number; perfect: number; runs: number };
  baseLabel?: string;
  accuracy: number;
  bestRun: number;
  xpToday: number;
  /** How many phrases the lesson taught; shown instead of the best run. */
  phrases?: number;
  /** What she learned, one chip per card. */
  chips?: Chip[];
  /** Where "Next lesson" goes; Home is the main button without it. */
  next?: string;
  missed?: number;
  onPractise?: () => void;
  /** Achievements earned just now. */
  badges?: string[];
  /** The glass's pour and what the finish won (design note): shown as moments after the summary. */
  prizes?: SummaryPrizes;
  streak?: number;
  /** Shown above the buttons: today's fazzoura. */
  extra?: ComponentChildren;
}

/** The end of a lesson, review or chat: the glass pours, the numbers count up, then what she won and what's next. */
export function Summary({ title, xp, baseLabel = 'Lesson', accuracy, bestRun, xpToday, phrases, chips, next, missed = 0, onPractise, badges = [], prizes, streak = 0, extra }: Props) {
  const runs = xp.runs / RUN_BONUS;
  const final: Action = next ? { label: 'Next lesson', href: next } : { label: 'Home', href: '#/' };
  const plain = badges.filter((id) => !badgePrize(id));

  return (
    <PrizeFlow
      prizes={prizes}
      streak={streak}
      final={final}
      summary={(main) => (
        <main class="screen summary">
          {prizes ? (
            <div class="glass-stage">
              <TeaGlass xp={xpToday} from={prizes.from} streak={streak} cubes={prizes.cubes} size={150} />
            </div>
          ) : (
            <div class="done-mark" aria-hidden="true">
              <Check />
            </div>
          )}
          <h1>{title}</h1>
          <p class="mabrook">
            <span class="ar" lang="ar" dir="rtl">
              مبروك!
            </span>{' '}
            Mabrook!
          </p>
          <StatTiles
            tiles={[
              phrases !== undefined ? { value: phrases, label: 'phrases' } : { value: bestRun, label: 'best run' },
              { value: Math.round(accuracy * 100), unit: '%', label: 'correct' },
              { value: xp.total, label: 'XP', plus: true },
            ]}
          />
          <ul class="xp-lines">
            <li>
              {baseLabel} <b>+{xp.base}</b>
            </li>
            {xp.perfect > 0 && (
              <li>
                Perfect lesson <b>+{xp.perfect}</b>
              </li>
            )}
            {xp.runs > 0 && (
              <li>
                {runs} {runs === 1 ? 'run' : 'runs'} of {RUN_LENGTH} in a row <b>+{xp.runs}</b>
              </li>
            )}
            <li class="goal">{glassLine(xpToday)}</li>
          </ul>
          {chips && chips.length > 0 && (
            <section class="learned">
              <h2 class="label" id="learned">
                What you learned
              </h2>
              <ul class="chips" aria-labelledby="learned">
                {chips.map((c) => (
                  <li key={c.ar} class="chip">
                    <span class="ar" lang="ar" dir="rtl">
                      {c.ar}
                    </span>
                    <span>{c.en}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {plain.length > 0 && <NewBadges ids={plain} />}
          {extra}
          <div class="summary-actions">
            <ActionButton action={main} />
            {missed > 0 && onPractise && <SecondButton label={`Practise the ${missed} I missed`} onClick={onPractise} />}
            {next && (
              <a class="text-link" href="#/">
                Home
              </a>
            )}
          </div>
          {prizes && prizes.plates.length > 0 && <PlateToast lessons={prizes.plates} />}
        </main>
      )}
    />
  );
}

/** Today's XP against the tea glass: full at 40, the streak safe at 20. */
export function glassLine(xpToday: number): string {
  if (xpToday >= GLASS_XP) return "Today's tea glass is full.";
  if (xpToday >= GOAL_XP) return `Streak safe · ${xpToday} of ${GLASS_XP} XP today`;
  return `Today: ${xpToday} of ${GLASS_XP} XP`;
}
