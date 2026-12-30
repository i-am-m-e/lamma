import { useState } from 'preact/hooks';
import { badgeList, type Badge } from '../domain/badges';
import { badgePrize, dishFor, finishedUnits, platesOf, sugarCubeCount, tablePlaces, type Prize } from '../domain/prizes';
import { tataPlates } from '../domain/cookbook';
import { goldenCubes } from '../domain/tea';
import type { DishId } from '../practice/kitchen';
import { useApp } from './ctx';
import { CookbookLink } from './Cookbook';
import { FromKitchen, KitchenDetail, KitchenLink } from './Kitchen';
import { artUrl, dayLabel, MasriLine, PrizeCard } from './Prizes';
import { Tray } from './Said';
import { SugarCubes } from './TeaGlass';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Where each place sits round the table, in % of the table (design note: ten places on a ring). */
function seat(i: number, n: number): { left: string; top: string; width: string } {
  // As big as leaves a little table between one plate and the next, however many there are.
  const s = Math.sin(Math.PI / n);
  const size = n <= 6 ? 26 : Math.min(19, (92 * s) / (1.04 + s));
  const r = 50 - size / 2 - 4;
  const a = ((-90 + (360 * i) / n) * Math.PI) / 180;
  return { left: `${50 + r * Math.cos(a)}%`, top: `${50 + r * Math.sin(a)}%`, width: `${size}%` };
}

/** Baladi bread in the middle of the table, moved over once something from the kitchen is there too. */
const Bread = ({ aside }: { aside: boolean }) => (
  <svg class={aside ? 'bread aside' : 'bread'} viewBox="0 0 100 100" aria-hidden="true">
    <circle class="bread-crust" cx="50" cy="50" r="46" />
    <circle class="bread-top" cx="50" cy="50" r="36" />
    <path class="bread-mark" d="M32 42 q9 -7 18 0 M54 58 q8 -6 15 0 M38 64 q5 -4 10 0" />
  </svg>
);

/**
 * The sufra tab (design note): a round table with a place for each unit, a dish on each finished
 * one. A dish that has just been won (`arriving`) lands on its place and a gold ring widens round it once.
 */
export function SufraScreen({ arriving }: { arriving?: string }) {
  const { content, progress } = useApp();
  const done = new Set(finishedUnits(content, progress));
  const count = tablePlaces(content.units.length);
  const places = Array.from({ length: count }, (_, i) => i + 1).map((n) => ({ n, dish: done.has(n) ? dishFor(n) : undefined }));
  const won = places.filter((p) => p.dish).map((p) => p.dish!);
  const [pick, setPick] = useState<Prize | undefined>(() => won.find((d) => d.id === arriving) ?? won[won.length - 1]);
  /** One of the kitchen's own, when that is what she tapped (or has just made). */
  const [made, setMade] = useState<DishId | undefined>(() => (['tea', 'molokhia'] as const).find((id) => id === arriving && progress.kitchen[id]));
  const plates = platesOf(content, progress).length;
  const cubes = sugarCubeCount(progress.xpByDay);
  const golden = goldenCubes(cubes);
  const fromTata = tataPlates(progress);
  const prizes = badgeList(content).flatMap((b) => {
    const prize = badgePrize(b.id);
    return prize ? [{ b, prize }] : [];
  });

  return (
    <main class="screen sufra with-tabs">
      <div class="sufra-main">
        <p class="label">
          Your sufra{' '}
          <span class="ar" lang="ar" dir="rtl">
            سفرتك
          </span>
        </p>
        <h1>
          {won.length} of {places.length} dishes
        </h1>
        <p class="sub">{won.length ? 'Each unit you finish puts a dish on the table.' : "Finish a unit's lessons and chat to bring its dish to the table."}</p>
        <div class="sufra-table">
          <Bread aside={Object.keys(progress.kitchen).length > 0} />
          <FromKitchen arriving={arriving} pick={made} onPick={setMade} />
          <ul class="sufra-places" aria-label="The sufra">
            {places.map((p, i) => (
              <li key={p.n} class={`place${p.dish ? ' won' : ''}${p.dish && p.dish.id === arriving ? ' arrive' : ''}`} style={seat(i, places.length)}>
                {p.dish ? (
                  <button
                    type="button"
                    aria-label={p.dish.name}
                    aria-pressed={!made && pick?.id === p.dish.id}
                    onClick={() => {
                      setPick(p.dish);
                      setMade(undefined);
                    }}
                  >
                    <img src={artUrl(p.dish.id)} alt={p.dish.name} />
                  </button>
                ) : (
                  <span class="empty-plate">Unit {p.n}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
        {made && <KitchenDetail id={made} />}
        {!made && pick && (
          <section class="dish-detail" aria-label={pick.name}>
            <h2>
              {pick.name}{' '}
              <span class="ar" lang="ar" dir="rtl">
                {pick.ar}
              </span>
            </h2>
            {pick.about && <p class="sub">{pick.about}</p>}
            <MasriLine line={pick.line} />
            <a class="dish-cook" href={`#/cookbook/${pick.id.replace(/^dish-/, '')}`}>
              Cook it at home
            </a>
          </section>
        )}
        <KitchenLink />
        <CookbookLink />
        <ul class="sufra-counts">
          <li aria-label={plural(plates, 'breakfast plate')}>
            <img src={artUrl('dish-breakfast')} alt="" width={48} height={48} />
            <b aria-hidden="true">{plates}</b>
            <span aria-hidden="true">breakfast {plates === 1 ? 'plate' : 'plates'}</span>
          </li>
          <li aria-label={plural(cubes, 'sugar cube')}>
            <SugarCubes count={3} size={44} />
            <b aria-hidden="true">{cubes}</b>
            <span aria-hidden="true">sugar {cubes === 1 ? 'cube' : 'cubes'}</span>
          </li>
          {golden > 0 && (
            <li class="golden" aria-label={`${golden} of them golden`}>
              <img src={artUrl('kitchen-cube-gold')} alt="" width={48} height={48} />
              <b aria-hidden="true">{golden}</b>
              <span aria-hidden="true">golden sugar {golden === 1 ? 'cube' : 'cubes'}</span>
            </li>
          )}
        </ul>
        <Tray />
        {fromTata.length > 0 && (
          <section class="tray from-tata" aria-labelledby="from-tata-title">
            <h2 id="from-tata-title" class="label">
              From Tata
            </h2>
            <ul>
              {fromTata.map((d) => (
                <li key={d.id}>
                  <a href={`#/cookbook/${d.id.replace(/^dish-/, '')}`}>
                    <img src={artUrl(d.id)} alt="" />
                    <span class="ar" lang="ar" dir="rtl">
                      {d.ar}
                    </span>
                    <small>{d.name}</small>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <div>
        <Gallery id="postcards" title="Postcards" items={prizes.filter((x) => x.prize.kind === 'postcard')} />
        <Gallery id="drinks" title="Drinks" items={prizes.filter((x) => x.prize.kind === 'drink')} />
      </div>
    </main>
  );
}

/** Postcards or drinks: earned ones flip over to their Masri line, the rest say how to earn them. */
function Gallery({ id, title, items }: { id: string; title: string; items: { b: Badge; prize: Prize }[] }) {
  const { progress } = useApp();
  const got = items.filter(({ b }) => progress.badges[b.id]).length;
  return (
    <section class="prize-gallery" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} class="label">
        {title}{' '}
        <span class="gallery-count">
          {got} of {items.length}
        </span>
      </h2>
      <ul>
        {items.map(({ b, prize }) => {
          const day = progress.badges[b.id];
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
  );
}
