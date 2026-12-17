import { useEffect, useState } from 'preact/hooks';
import { RUN_BONUS, RUN_LENGTH } from '../domain/game';
import { GLASS_XP, GOAL_XP } from '../domain/streak';
import type { SummaryPrizes } from '../domain/prizes';
import { NewBadges } from './Badges';
import { GlassMoment, NewDish } from './Prizes';
import { Check, MainButton, SecondButton } from './kit';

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
  /** The glass's pour, today's cube and a dish won (design 6.10). */
  prizes?: SummaryPrizes;
  streak?: number;
}

/** The end of a lesson, review or chat: what she did, the XP counting up, and what's next. */
export function Summary({ title, xp, baseLabel = 'Lesson', accuracy, bestRun, xpToday, phrases, chips, next, missed = 0, onPractise, badges = [], prizes, streak = 0 }: Props) {
  const [shown, setShown] = useState(0);
  const runs = xp.runs / RUN_BONUS;

  useEffect(() => {
    if (matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setShown(xp.total);
      return;
    }
    const id = setInterval(() => {
      setShown((n) => {
        if (n >= xp.total) {
          clearInterval(id);
          return xp.total;
        }
        return n + 1;
      });
    }, 40);
    return () => clearInterval(id);
  }, [xp.total]);

  return (
    <main class="screen summary">
      <div class="done-mark" aria-hidden="true">
        <Check />
      </div>
      <h1>{title}</h1>
      <p class="mabrook">
        <span class="ar" lang="ar" dir="rtl">
          مبروك!
        </span>{' '}
        Mabrook!
      </p>
      <dl class="stats">
        {phrases !== undefined ? (
          <div>
            <dt>Phrases</dt>
            <dd>{phrases}</dd>
          </div>
        ) : (
          <div>
            <dt>Best run</dt>
            <dd>{bestRun}</dd>
          </div>
        )}
        <div>
          <dt>Correct</dt>
          <dd>{Math.round(accuracy * 100)}%</dd>
        </div>
        <div>
          <dt>XP</dt>
          <dd aria-label={`${xp.total} XP`}>+{shown}</dd>
        </div>
      </dl>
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
        {!prizes && <li class="goal">{glassLine(xpToday)}</li>}
      </ul>
      {prizes && <GlassMoment xpToday={xpToday} streak={streak} prizes={prizes} />}
      {prizes?.dish && <NewDish dish={prizes.dish} />}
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
      {badges.length > 0 && <NewBadges ids={badges} />}
      <div class="summary-actions">
        <MainButton label={next ? 'Next lesson' : 'Home'} href={next ?? '#/'} />
        {missed > 0 && onPractise && <SecondButton label={`Practise the ${missed} I missed`} onClick={onPractise} />}
        {next && (
          <a class="text-link" href="#/">
            Home
          </a>
        )}
      </div>
    </main>
  );
}

/** Today's XP against the tea glass: full at 40, the streak safe at 20. */
export function glassLine(xpToday: number): string {
  if (xpToday >= GLASS_XP) return "Today's tea glass is full.";
  if (xpToday >= GOAL_XP) return `Streak safe · ${xpToday} of ${GLASS_XP} XP today`;
  return `Today: ${xpToday} of ${GLASS_XP} XP`;
}
