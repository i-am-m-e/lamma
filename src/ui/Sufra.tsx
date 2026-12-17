import { useState } from 'preact/hooks';
import { badgeList } from '../domain/badges';
import { badgePrize, dishFor, finishedUnits, type Prize } from '../domain/prizes';
import { useApp } from './ctx';
import { artUrl, MasriLine, PrizeCard } from './Prizes';

const dayLabel = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

/** Where each place sits on the round table, in % of the table: round the edge, one in the middle alone. */
function seat(i: number, n: number): { left: string; top: string; width: string } {
  const size = n <= 4 ? 34 : n <= 6 ? 28 : 23;
  const r = n === 1 ? 0 : 50 - size / 2 - 5;
  const a = ((-90 + (360 * i) / n) * Math.PI) / 180;
  return { left: `${50 + r * Math.cos(a)}%`, top: `${50 + r * Math.sin(a)}%`, width: `${size}%` };
}

/** The sufra (design 6.10): a dish for each finished unit, then the drinks and postcards. */
export function SufraScreen() {
  const { content, progress } = useApp();
  const done = new Set(finishedUnits(content, progress));
  const places = content.units.map((u) => ({ n: u.n, dish: done.has(u.n) ? dishFor(u.n) : undefined }));
  const won = places.filter((p) => p.dish).map((p) => p.dish!);
  const [pick, setPick] = useState<Prize | undefined>(won[won.length - 1]);

  return (
    <main class="screen sufra">
      <a class="back" href="#/">
        ← Home
      </a>
      <h1>
        Your sufra{' '}
        <span class="ar" lang="ar" dir="rtl">
          سفرتك
        </span>
      </h1>
      <p class="sufra-sum">
        {won.length ? `${won.length} of ${places.length} dishes on the table` : "Finish a unit's lessons and chat to bring its dish to the table."}
      </p>
      <div class="sufra-table">
        <ul class="sufra-places" aria-label="The sufra">
          {places.map((p, i) => (
            <li key={p.n} class={p.dish ? 'place won' : 'place'} style={{ ...seat(i, places.length), '--i': i }}>
              {p.dish ? (
                <button type="button" aria-label={p.dish.name} aria-pressed={pick?.id === p.dish.id} onClick={() => setPick(p.dish)}>
                  <img src={artUrl(p.dish.id)} alt={p.dish.name} />
                </button>
              ) : (
                <span class="empty-plate">Unit {p.n}</span>
              )}
            </li>
          ))}
        </ul>
      </div>
      {pick && (
        <section class="dish-detail" aria-label={pick.name}>
          <h2>
            {pick.name}{' '}
            <span class="ar" lang="ar" dir="rtl">
              {pick.ar}
            </span>
          </h2>
          <MasriLine line={pick.line} />
        </section>
      )}
      <section class="prize-gallery" aria-labelledby="prize-gallery-title">
        <h2 id="prize-gallery-title" class="label">
          Drinks and postcards
        </h2>
        <ul>
          {badgeList(content).map((b) => {
            const prize = badgePrize(b.id);
            const day = progress.badges[b.id];
            if (!prize) return null;
            return day ? (
              <li key={b.id} class={`earned ${prize.kind}`}>
                <PrizeCard prize={prize} title={b.title} note={`Earned ${dayLabel(day)}`} />
              </li>
            ) : (
              <li key={b.id} class={`locked ${prize.kind}`}>
                <img src={artUrl(prize.id)} alt="" />
                <span class="prize-title">
                  <strong>{b.title}</strong>
                  <small>{b.how}</small>
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}
