import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { badgeList } from '../domain/badges';
import { CUBE_LINE, DISH_LINE, momentsOf, PLATE_LINE, POSTCARDS, prizeBadge, type Prize, type PrizeLine, type SummaryPrizes } from '../domain/prizes';
import { GLASS_XP } from '../domain/streak';
import { useApp } from './ctx';
import { MainButton } from './kit';
import { isCalm, useCountUp } from './motion';
import { clink } from './sfx';
import { SugarCubes, TeaGlass } from './TeaGlass';

/** "27 December". */
export const dayLabel = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

/** A prize picture's address (public/art). */
export const artUrl = (id: string) => `${import.meta.env.BASE_URL}art/${id}.webp`;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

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

/** A screen's main step: a link or a button. */
export interface Action {
  label: string;
  href?: string;
  onClick?: () => void;
}

export const ActionButton = ({ action }: { action: Action }) => <MainButton label={action.label} href={action.href} onClick={action.onClick} />;

/**
 * After a finish: the summary first; if the finish won something, its main button is
 * "See what you earned" and leads through the moments (design note: glass full, postcard,
 * drink, then the new dish, whose button puts it on the sufra). The last moment's button
 * is the summary's own next step.
 */
export function PrizeFlow({ prizes, streak, final, summary }: { prizes?: SummaryPrizes; streak: number; final: Action; summary: (main: Action) => ComponentChildren }) {
  const moments = momentsOf(prizes);
  const [at, setAt] = useState(-1);
  useEffect(() => {
    if (at >= 0) document.documentElement.scrollTop = 0;
  }, [at]);
  if (at < 0 || !prizes) return <>{summary(moments.length > 0 ? { label: 'See what you earned', onClick: () => setAt(0) } : final)}</>;

  const m = moments[at];
  const last = at === moments.length - 1;
  const next = (label: string): Action => (last ? { ...final, label: label === 'See what you earned' ? final.label : label } : { label, onClick: () => setAt(at + 1) });
  if (m.kind === 'full') return <GlassFull key={at} prizes={prizes} streak={streak} next={next('See what you earned')} />;
  if (m.kind === 'postcard') return <NewPostcard key={at} prize={m.prize} next={next('Keep it')} />;
  if (m.kind === 'drink') return <NewDrink key={at} prize={m.prize} next={next('Keep it')} />;
  return <NewDish key={at} dish={m.prize} unit={m.unit} />;
}

/** When the falling cube meets the tea (cube-fall in styles.css: 1700 ms in, then 650 ms to the surface). */
const CUBE_LANDS = 2350;

/** Today's glass fills: the tea rises, a sugar cube drops in with a quiet clink, the count goes up by one. */
function GlassFull({ prizes, streak, next }: { prizes: SummaryPrizes; streak: number; next: Action }) {
  const { progress } = useApp();
  const [landed, setLanded] = useState(isCalm);
  useEffect(() => {
    if (landed) return;
    const id = setTimeout(() => {
      setLanded(true);
      clink(progress.settings.sfx);
    }, CUBE_LANDS);
    return () => clearTimeout(id);
  }, []);
  const shown = landed ? prizes.cubes : Math.max(0, prizes.cubes - 1);
  return (
    <main class="screen moment">
      <p class="label">Today's tea</p>
      <h1>Today's glass is full</h1>
      <p class="sub">{streak > 1 ? `That's ${streak} days of tea in a row.` : "That's your first full glass."}</p>
      <div class="glass-stage">
        <div class="glow" aria-hidden="true" />
        <TeaGlass xp={GLASS_XP} from={Math.min(prizes.from, GLASS_XP)} delay={400} drop streak={streak} cubes={prizes.cubes} size={220} />
      </div>
      <p class="pill cube-pill" aria-label={plural(prizes.cubes, 'sugar cube')}>
        <SugarCubes count={Math.min(2, prizes.cubes)} size={36} />
        <b class={landed && !isCalm() ? 'count-pop' : ''} key={shown} aria-hidden="true">
          {shown}
        </b>
        <span aria-hidden="true">{prizes.cubes === 1 ? 'sugar cube' : 'sugar cubes'}</span>
      </p>
      <MasriLine line={CUBE_LINE} />
      <p class="sub">Missing a day never takes a cube away.</p>
      <div class="moment-foot">
        <ActionButton action={next} />
      </div>
    </main>
  );
}

/** What an achievement was for, as "For a 7-day streak." */
function useFor(prize: Prize): string | undefined {
  const { content } = useApp();
  const id = prizeBadge(prize.id);
  const badge = badgeList(content).find((b) => b.id === id);
  return badge && `For ${lowerFirst(badge.how)}.`;
}

/** A postcard rises in; a tap turns it over to its greeting from whoever in the family sent it. */
function NewPostcard({ prize, next }: { prize: Prize; next: Action }) {
  const { progress } = useApp();
  const [back, setBack] = useState(false);
  const why = useFor(prize);
  const owned = (p: Prize) => p.id === prize.id || prizeBadge(p.id)! in progress.badges;
  return (
    <main class="screen moment">
      <p class="label">New postcard</p>
      <h1>A postcard from {prize.name}</h1>
      {why && <p class="sub">{why}</p>}
      <button type="button" class={`pc${back ? ' flipped' : ''}`} aria-pressed={back} aria-label="Turn the postcard over" onClick={() => setBack(!back)}>
        <span class="pc-card">
          <span class="pc-face pc-front">
            <img src={artUrl(prize.id)} alt="" width={300} height={200} />
          </span>
          <span class="pc-face pc-back" aria-hidden={!back}>
            <span class="pc-msg">
              <span class="ar" lang="ar" dir="rtl">
                {prize.line.ar}
              </span>
              <b>{prize.line.tr}</b>
              <small>{prize.line.en}</small>
              {prize.from && <span class="pc-sign">{prize.from}</span>}
            </span>
            <span class="pc-to">
              <img class="stamp" src={artUrl('dish-koshari')} alt="" width={46} height={46} />
              <span>To: {progress.settings.name.trim() || 'you'}</span>
            </span>
          </span>
        </span>
      </button>
      <p class="sub">Tap the card to turn it over.</p>
      <ul class="pc-collection" aria-label="Your postcards">
        {POSTCARDS.map((p) => (
          <li key={p.id} class={owned(p) ? '' : 'locked'}>
            <img src={artUrl(p.id)} alt="" width={72} height={48} />
            <small>{p.name}</small>
          </li>
        ))}
      </ul>
      <div class="moment-foot">
        <ActionButton action={next} />
      </div>
    </main>
  );
}

/** A drink for an achievement: it pops in with its Masri line. */
function NewDrink({ prize, next }: { prize: Prize; next: Action }) {
  const { content } = useApp();
  const badge = badgeList(content).find((b) => b.id === prizeBadge(prize.id));
  const why = useFor(prize);
  return (
    <main class="screen moment">
      <p class="label">A new drink</p>
      <h1>{badge?.title ?? prize.name}</h1>
      {why && <p class="sub">{why}</p>}
      <div class="prize-hero">
        <img class="drink-pop" src={artUrl(prize.id)} alt={prize.name} width={170} height={170} />
      </div>
      <p class="prize-name">
        <b>{prize.name}</b> ·{' '}
        <span class="ar" lang="ar" dir="rtl">
          {prize.ar}
        </span>
      </p>
      <MasriLine line={prize.line} />
      <div class="moment-foot">
        <ActionButton action={next} />
      </div>
    </main>
  );
}

/** A unit finished: its dish drops in with a soft bounce; the button carries it to the sufra. */
function NewDish({ dish, unit }: { dish: Prize; unit: number }) {
  const { content } = useApp();
  const title = content.units.find((u) => u.n === unit)?.title;
  return (
    <main class="screen moment">
      <p class="label">
        Unit {unit} complete{title ? ` · ${title}` : ''}
      </p>
      <h1>A new dish for your sufra!</h1>
      <div class="prize-hero">
        <img class="dish-drop" src={artUrl(dish.id)} alt={dish.name} width={190} height={190} />
      </div>
      <p class="prize-name">
        <b>{dish.name}</b> ·{' '}
        <span class="ar" lang="ar" dir="rtl">
          {dish.ar}
        </span>
      </p>
      {dish.about && <p class="sub">{dish.about}</p>}
      <MasriLine line={DISH_LINE} />
      <div class="moment-foot">
        <MainButton label="Put it on the table" href={`#/sufra/${dish.id}`} />
      </div>
    </main>
  );
}

export interface Tile {
  value: number;
  label: string;
  unit?: string;
  plus?: boolean;
}

/** The round's numbers, counting up one after another (design note: 800 ms each, 300/400/500 ms in). */
export function StatTiles({ tiles }: { tiles: Tile[] }) {
  return (
    <ul class="stat-tiles">
      {tiles.map((t, i) => (
        <StatTile key={t.label} tile={t} delay={300 + i * 100} />
      ))}
    </ul>
  );
}

function StatTile({ tile, delay }: { tile: Tile; delay: number }) {
  const n = useCountUp(tile.value, 800, delay);
  return (
    <li aria-label={`${tile.value}${tile.unit ?? ''} ${tile.label}`}>
      <b aria-hidden="true">
        {tile.plus ? '+' : ''}
        {n}
        {tile.unit}
      </b>
      <span aria-hidden="true">{tile.label}</span>
    </li>
  );
}

/** A lesson whose phrases are all Strong: a breakfast plate slides up for a few seconds. */
export function PlateToast({ lessons }: { lessons: string[] }) {
  const { content } = useApp();
  const [stage, setStage] = useState<'wait' | 'in' | 'out' | 'gone'>('wait');
  useEffect(() => {
    const ids = [setTimeout(() => setStage('in'), 2600), setTimeout(() => setStage('out'), 2600 + 4200), setTimeout(() => setStage('gone'), 2600 + 4200 + 300)];
    return () => ids.forEach(clearTimeout);
  }, []);
  if (lessons.length === 0 || stage === 'wait' || stage === 'gone') return null;
  const titles = lessons
    .map((id) => content.units.flatMap((u) => u.lessons).find((l) => l.id === id)?.title)
    .filter(Boolean)
    .join(', ');
  return (
    <div class={`toast${stage === 'out' ? ' out' : ''}`} role="status" onClick={() => setStage('out')}>
      <img src={artUrl('dish-breakfast')} alt="" width={56} height={56} />
      <span>
        <b>Breakfast plate: {titles}</b>
        <span>
          Every phrase in it is strong.{' '}
          <span class="ar" lang="ar" dir="rtl">
            {PLATE_LINE.ar}
          </span>{' '}
          {PLATE_LINE.tr}, {lowerFirst(PLATE_LINE.en)}.
        </span>
      </span>
    </div>
  );
}

/** A drink or postcard on the sufra page that flips over to its Masri line when tapped. */
export function PrizeCard({ prize, title, note }: { prize: Prize; title: string; note?: string }) {
  const [back, setBack] = useState(false);
  return (
    <button type="button" class={`prize-card ${prize.kind}${back ? ' flipped' : ''}`} aria-pressed={back} onClick={() => setBack(!back)}>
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
        {prize.from && <span class="pc-sign">{prize.from}</span>}
      </span>
    </button>
  );
}
