import { useState } from 'preact/hooks';
import type { Prize, PrizeLine, SummaryPrizes } from '../domain/prizes';
import { glassLine } from './Summary';
import { GLASS_XP } from '../domain/streak';
import { TeaGlass } from './TeaGlass';

/** A prize picture's address (public/art). */
export const artUrl = (id: string) => `${import.meta.env.BASE_URL}art/${id}.webp`;

/** A prize's Masri line: Arabic, transliteration, meaning. */
export function MasriLine({ line }: { line: PrizeLine }) {
  return (
    <p class="masri-line">
      <span class="ar" lang="ar" dir="rtl">
        {line.ar}
      </span>
      <span class="tr">{line.tr}</span>
      <span class="en">{line.en}</span>
    </p>
  );
}

/** The summary's glass: it pours from the XP before to now, and takes today's cube if this made the goal. */
export function GlassMoment({ xpToday, streak, prizes }: { xpToday: number; streak: number; prizes: SummaryPrizes }) {
  return (
    <section class="summary-glass">
      <TeaGlass xpToday={xpToday} streak={streak} from={prizes.from} cubes={prizes.cubes} mint={prizes.to >= GLASS_XP} drop={prizes.full} />
      <p>
        {glassLine(xpToday)}
        {prizes.full && <strong class="cube-news">A sugar cube for today</strong>}
      </p>
    </section>
  );
}

/** A unit just finished: its dish slides onto a little sufra. */
export function NewDish({ dish }: { dish: Prize }) {
  return (
    <section class="new-dish" aria-label="A new dish for your sufra">
      <p class="label">A new dish for your sufra</p>
      <div class="mini-sufra">
        <img class="dish-in" src={artUrl(dish.id)} alt={dish.name} width={120} height={120} />
      </div>
      <h2>
        {dish.name}{' '}
        <span class="ar" lang="ar" dir="rtl">
          {dish.ar}
        </span>
      </h2>
      <MasriLine line={dish.line} />
      <a class="text-link" href="#/sufra">
        See your sufra
      </a>
    </section>
  );
}

/** A drink or postcard that flips over to its Masri line when tapped. */
export function PrizeCard({ prize, title, note }: { prize: Prize; title: string; note?: string }) {
  const [back, setBack] = useState(false);
  return (
    <button
      type="button"
      class={`prize-card ${prize.kind}${back ? ' flipped' : ''}`}
      aria-pressed={back}
      onClick={() => setBack(!back)}
    >
      <span class="prize-front">
        <img src={artUrl(prize.id)} alt={prize.name} />
        <span class="prize-title">
          <strong>{title}</strong>
          <small>{prize.name}</small>
          {note && <small class="prize-note">{note}</small>}
        </span>
      </span>
      <span class="prize-back" aria-hidden={!back}>
        <MasriLine line={prize.line} />
      </span>
    </button>
  );
}
