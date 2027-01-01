import type { ComponentChildren } from 'preact';
import { toGo, type UpNext } from '../domain/next';
import { badgePrize, dishFor, PROUD_LINE, type SummaryPrizes } from '../domain/prizes';
import { GLASS_XP } from '../domain/tea';
import { NewBadges } from './Badges';
import { SecondButton } from './kit';
import { artUrl, DONE_FOR_NOW, MasriLine, PlateToast, PrizeFlow, StatTiles } from './Prizes';
import { TeaGlass } from './TeaGlass';

export interface Chip {
  ar: string;
  en: string;
}

interface Props {
  title: string;
  xp: number;
  accuracy: number;
  bestRun: number;
  xpToday: number;
  /** How many phrases the lesson taught; shown instead of the best run. */
  phrases?: number;
  /** What she learned, one chip per card. */
  chips?: Chip[];
  /** Where "One more" goes, and the dish it brings closer; without it she is simply done. */
  next?: UpNext;
  missed?: number;
  onPractise?: () => void;
  /** Achievements earned just now. */
  badges?: string[];
  /** The glass's pour and what the finish won (design note): shown as moments after the summary. */
  prizes: SummaryPrizes;
  glasses?: number;
  /** At the end: today's fazzoura. */
  extra?: ComponentChildren;
}

/**
 * The end of a lesson or a chat, warmth first: the glass pours, Tata is proud, one dish is nearly
 * ready, and stopping is as easy as one more. The numbers and what she learned come after, small.
 */
export function Summary({ title, xp, accuracy, bestRun, xpToday, phrases, chips, next, missed = 0, onPractise, badges = [], prizes, glasses = 0, extra }: Props) {
  const plain = badges.filter((id) => !badgePrize(id));

  return (
    <PrizeFlow
      prizes={prizes}
      glasses={glasses}
      final={next ? { label: 'One more', href: next.href } : DONE_FOR_NOW}
      rest={next && DONE_FOR_NOW}
      summary={(ways) => (
        <main class="screen summary">
          <div class="glass-stage">
            <TeaGlass xp={xpToday} from={prizes.from} glasses={glasses} cubes={prizes.cubes} size={150} />
          </div>
          <p class="label">{title}</p>
          <h1>
            Mabrook!{' '}
            <span class="ar" lang="ar" dir="rtl">
              مبروك!
            </span>
          </h1>
          <div class="tata-says" role="group" aria-label="Tata says">
            <img src={artUrl('face-tata')} alt="" width={64} height={64} />
            <MasriLine line={PROUD_LINE} />
          </div>
          {next && !prizes.dish && <DishNear next={next} />}
          {plain.length > 0 && <NewBadges ids={plain} />}
          <div class="summary-actions">{ways}</div>
          <StatTiles
            tiles={[
              phrases !== undefined ? { value: phrases, label: 'phrases' } : { value: bestRun, label: 'best run' },
              { value: Math.round(accuracy * 100), unit: '%', label: 'correct' },
              { value: xp, label: 'XP', plus: true },
            ]}
          />
          <p class="glass-line">{glassLine(xpToday)}</p>
          {missed > 0 && onPractise && <SecondButton label={`Practise the ${missed} I missed`} onClick={onPractise} />}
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
          {extra}
          {prizes.plates.length > 0 && <PlateToast lessons={prizes.plates} />}
        </main>
      )}
    />
  );
}

/** Two steps or fewer to go: near enough to say so. */
const NEARLY = 2;

/** The dish she is cooking, what it still needs, and a small hint of what comes next. */
function DishNear({ next }: { next: UpNext }) {
  const dish = dishFor(next.unit);
  if (!dish) return null;
  return (
    <section class="dish-near" aria-label={dish.name}>
      <img src={artUrl(dish.id)} alt="" width={72} height={72} />
      <div>
        <h2>
          {dish.name} {next.lessons + Number(next.chat) <= NEARLY ? 'is nearly ready' : 'is cooking'}
        </h2>
        <p>{toGo(next)}</p>
        <p class="sub">Next time: {next.title}</p>
      </div>
    </section>
  );
}

/** Today's XP against the tea glass. */
export const glassLine = (xpToday: number): string =>
  xpToday >= GLASS_XP ? "Today's tea glass is full." : `Today's glass: ${xpToday} of ${GLASS_XP} XP`;
