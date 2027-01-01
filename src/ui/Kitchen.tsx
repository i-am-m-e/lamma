import type { ComponentChildren, Ref } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { play, playToEnd, stopAudio } from '../audio/player';
import { recorded } from '../audio/recorded';
import { plateNow } from '../domain/cookbook';
import type { Prize } from '../domain/prizes';
import {
  dishState,
  ITEMS,
  KITCHEN,
  KITCHEN_AR,
  kitchenSay,
  markMade,
  mostOf,
  roundOf,
  surpriseNow,
  taste,
  teases,
  type Dish,
  type DishId,
  type Item,
  type Say,
} from '../practice/kitchen';
import { Helper, MeetTheCooks, type CookId, type Pose } from './Cooks';
import { useApp } from './ctx';
import { BackBar, ChevronRight, LessonHeader, MainButton, PlayButton, SecondButton, SlowButton } from './kit';
import { isCalm } from './motion';
import { MusicButton, MusicControls, useMusic } from './Music';
import { artUrl, dayLabel, MasriLine } from './Prizes';
import { chime, plop } from './sfx';
import { TabBar } from './TabBar';

const behind = (name: string) => ({ backgroundImage: `url(${artUrl(`kitchen-${name}`)})` });
const itemArt = (item: Item) => artUrl(`kitchen-${item}`);
/** Once in, sugar is a cube; its bowl stays on the shelf. */
const inArt = (item: Item) => (item === 'sugar' ? artUrl('kitchen-cube') : itemArt(item));
const DISH_ART: Record<DishId, string> = { tea: 'kitchen-glass-mint', molokhia: 'kitchen-pot-garlic' };
/** Who helps with each dish. The last one brings the plate. */
const HELPERS: Record<DishId, CookId[]> = { tea: ['basbousa'], molokhia: ['hodhod', 'simsim'] };

/** Tata's Kitchen (`#/kitchen`), the cooking game: a menu, and a round of each dish. No XP: the dish is the prize. */
export function KitchenScreen({ dish }: { dish?: string }) {
  const { content, progress } = useApp();
  useMusic(progress.settings);
  const [n, setN] = useState(0);
  const found = KITCHEN.find((d) => d.id === dish);
  return found && dishState(found, content, progress, recorded) === 'open' ? (
    <Cook key={n} dish={found} onAgain={() => setN(n + 1)} />
  ) : (
    <Menu />
  );
}

/** Changes the music's settings, from the menu or in the middle of cooking. */
function useMusicSettings() {
  const { progress, update } = useApp();
  return { settings: progress.settings, set: (key: 'music' | 'musicVolume', value: boolean | number) => update((p) => ({ ...p, settings: { ...p.settings, [key]: value } })) };
}

function Menu() {
  const { content, progress } = useApp();
  const music = useMusicSettings();
  return (
    <>
      <main class="screen with-tabs kitchen-menu">
        <BackBar />
        <h1>
          Tata's Kitchen{' '}
          <span class="ar" lang="ar" dir="rtl">
            {KITCHEN_AR}
          </span>
        </h1>
        <p class="lead">Tata's cooking, and she needs a hand! Listen closely, then pop in what she asks for. Mix it up, and you'll hear about it.</p>
        <MeetTheCooks />
        <ul class="kitchen-dishes" aria-label="Dishes">
          {KITCHEN.map((d) => {
            const open = dishState(d, content, progress, recorded) === 'open';
            const made = progress.kitchen[d.id];
            const body = (
              <>
                <img src={artUrl(DISH_ART[d.id])} alt="" width={96} height={96} />
                <span class="row-text">
                  <strong>{d.name}</strong>
                  <small>{open ? d.about : d.closed}</small>
                  {made && <small class="kitchen-made">First made {dayLabel(made.day)}</small>}
                </span>
              </>
            );
            return (
              <li key={d.id}>
                {open ? (
                  <a class="card" href={`#/kitchen/${d.id}`}>
                    {body}
                    <ChevronRight class="row-go" aria-hidden="true" />
                  </a>
                ) : (
                  <div class="card locked">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
        <MusicControls {...music} />
      </main>
      <TabBar current="lessons" />
    </>
  );
}

/** Where one order stands. */
interface Try {
  inside: Item[];
  shown: boolean;
  misses: number;
  /** On their way back to the shelf. */
  hop: Item[];
  tease?: Say;
  right: boolean;
  /** The phone wouldn't play this order by itself: the speaker is outlined until she taps it. */
  quiet?: boolean;
}
const FRESH: Try = { inside: [], shown: false, misses: 0, hop: [], right: false };

/** How long each small move takes, as in styles.css. Tata speaks once it's over: nothing moves while she is being listened to. */
const FLY = 340;
const HOP = 450;
const ENTER = 480;
const GIVE = 620;
const GASP = 420;
const CHEER = 420;
/** How long a line Tata opens with stays up when the phone won't play it: time to read it. */
const READ = 3500;
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, isCalm() ? 0 : ms));

interface Spot {
  x: number;
  y: number;
}
/** The middle of something on the page, or `down` of the way down it. */
function middle(el: Element | null, down = 0.5): Spot {
  const r = el?.getBoundingClientRect();
  return r ? { x: r.left + r.width / 2, y: r.top + r.height * down } : { x: 0, y: 0 };
}

const isFull = (inside: Item[], item: Item) => inside.filter((i) => i === item).length >= mostOf(item);

/** Something on its way into the glass, or back to its place. */
interface Flight {
  id: number;
  item: Item;
  from: Spot;
  to: Spot;
  back: boolean;
}

const BY_EAR = 'You got that by ear.';
const SQUASH = ['none', 'scale(1.07, 0.92)', 'scale(0.97, 1.04)', 'none'].map((transform) => ({ transform }));
const STARTLE = ['none', 'scale(1.05, 0.93)', 'translateY(-16px) scale(0.97, 1.05)', 'scale(1.05, 0.95)', 'none'].map((transform) => ({ transform }));

function Cook({ dish, onAgain }: { dish: Dish; onAgain: () => void }) {
  const { content, progress, update, now } = useApp();
  const { speed, helper, sfx } = progress.settings;
  const music = useMusicSettings();
  const [made] = useState(progress.kitchen[dish.id]?.n ?? 0);
  const [round] = useState(() => roundOf(dish.id, content, Math.random, surpriseNow(made, Math.random)));
  /** -1 is the how-to, before the first time only. */
  const [at, setAt] = useState(made ? 0 : -1);
  /** A plate Tata sends home this time. Nothing shows it until the end. */
  const [gift] = useState(() => plateNow(progress, markMade(progress, dish.id, now())));
  const [opening, setOpening] = useState(!!round.opening);
  const [t, setTry] = useState<Try>(FRESH);
  const [ears, setEars] = useState(0);
  const [steam, setSteam] = useState(false);
  const [served, setServed] = useState(false);
  const [flights, setFlights] = useState<Flight[]>([]);
  const flown = useRef(0);
  const [splash, setSplash] = useState(0);
  const scene = useRef<HTMLDivElement>(null);
  const vessel = useRef<HTMLDivElement>(null);
  /** Which order this is, so nothing late (a clip, a timer) touches the next one. */
  const turn = useRef(0);
  /** The last order she played herself: after that, a late refusal means nothing. */
  const tapped = useRef(-1);
  const { steps } = round;
  /** All she may say this time: the card and the worktop keep room for it, so nothing jumps between orders. */
  const [room] = useState(() => {
    const says = [round.opening, ...steps.map((s) => s.say), ...teases(dish.id, content)].filter((s) => !!s);
    return { asks: steps.map((s) => s.ask), says: helper === 'off' ? says.map((s) => ({ ...s, tr: '' })) : says, praise: [...new Map(steps.map((s) => [s.praise!.clip, s.praise!])).values()], fun: steps.flatMap((s) => s.fun ?? []) };
  });
  const step = steps[at];
  const plate = step?.say.clip === 'k/serve';
  /** A new glass, guest or plate comes in for this order. The pot just stays where it is. */
  const arrives = at > 0 && (dish.id === 'tea' || plate);
  const change = (more: Partial<Try>) => setTry((old) => ({ ...old, ...more }));

  useEffect(
    () => () => {
      turn.current = -1;
      stopAudio();
    },
    [],
  );

  // Each order says itself. If the phone won't play it, the question stays just as it is: swapping in the
  // words would flash past her and give the answer away. The speaker is pointed out, and the words are a tap away.
  useEffect(() => {
    if (!step) return;
    const mine = ++turn.current;
    void (async () => {
      if (at === 0 && round.opening) {
        const heard = await playToEnd(round.opening.clip, speed);
        if (!heard && mine === turn.current) await new Promise((done) => setTimeout(done, READ));
        if (mine !== turn.current) return;
        setOpening(false);
      }
      if (arrives) await wait(ENTER);
      if (mine !== turn.current) return;
      const ok = await play(step.say.clip, speed);
      if (!ok && mine === turn.current && tapped.current !== at) change({ quiet: true });
    })();
  }, [at]);

  if (served) return <Served dish={dish} first={made === 0} ears={ears} asked={steps.filter((s) => !s.fun).length} guests={dish.id === 'tea' ? steps.map((s) => s.guest ?? 'tata') : []} ending={round.ending} gift={gift} onAgain={onAgain} />;

  const last = at === steps.length - 1;

  // The pot builds up from step to step; every guest gets a fresh glass.
  const before = dish.id === 'molokhia' ? steps.slice(0, Math.max(0, at)).flatMap((s) => Object.keys(s.needs) as Item[]) : [];
  const holds = new Set([...before, ...t.inside]);

  /** She plays the order herself. */
  const hearing = () => {
    tapped.current = at;
    change({ tease: undefined, quiet: false });
  };

  /** The glass or the pot gives a little. */
  const give = (frames: Keyframe[], duration: number) => {
    if (!isCalm()) vessel.current?.querySelector('.kitchen-layers')?.animate?.(frames, { duration, easing: 'ease-out' });
  };

  /** It counts at once, and flies over while she carries on. */
  function add(item: Item, from: Spot) {
    if (t.right || isFull(t.inside, item)) return;
    plop(sfx, isCalm() ? 0 : FLY);
    // From what is in by then: a second finger can land before the screen has caught up.
    setTry((old) => (isFull(old.inside, item) ? old : { ...old, inside: [...old.inside, item], tease: undefined }));
    if (isCalm()) return;
    const mine = turn.current;
    const id = ++flown.current;
    const wet = !plate && holds.has(dish.id === 'tea' ? 'tea' : 'broth');
    setFlights((all) => [...all, { id, item, from, to: middle(vessel.current, 0.25), back: false }]);
    setTimeout(() => {
      if (turn.current === -1) return;
      setFlights((all) => all.filter((f) => f.id !== id));
      if (mine !== turn.current) return;
      give(SQUASH, 300);
      if (wet) setSplash(id);
    }, FLY);
  }

  async function praise(after = 0) {
    const mine = turn.current;
    if (after) await wait(after);
    if (mine !== turn.current) return;
    void playToEnd(step.praise!.clip, speed).then(() => mine === turn.current && setSteam(true));
  }

  function hand() {
    if (t.hop.length) return;
    const verdict = taste(dish.id, step.needs, t.inside);
    if (verdict.ok) {
      if (!t.shown && !t.misses) setEars(ears + 1);
      if (last) update((p) => markMade(p, dish.id, now()));
      change({ right: true, tease: undefined });
      chime(true, sfx);
      void praise(step.guest ? GIVE : CHEER);
      return;
    }
    const { back } = verdict;
    const tease = kitchenSay(content, verdict.react);
    change({ inside: t.inside.filter((i) => !back.includes(i)), hop: back, misses: t.misses + 1, tease: undefined });
    const mine = turn.current;
    const say = () => {
      if (turn.current !== -1) setFlights((all) => all.filter((f) => !f.back));
      if (mine !== turn.current) return;
      change({ hop: [], tease });
      void play(tease.clip, speed);
    };
    if (!back.length || isCalm()) return say();
    const from = middle(vessel.current, 0.25);
    const place = (item: Item) => middle(document.querySelector(`.kitchen-shelf [data-item="${item}"]`));
    setFlights((all) => [...all, ...back.map((item) => ({ id: ++flown.current, item, from, to: place(item), back: true }))]);
    setTimeout(say, HOP);
  }

  function gasp() {
    change({ right: true });
    give(STARTLE, GASP);
    void praise(GASP);
  }

  function next() {
    turn.current++; // whatever is still playing or on its way belongs to this order
    stopAudio();
    if (last) {
      setServed(true);
      return;
    }
    setSteam(false);
    setSplash(0);
    setTry(FRESH);
    setAt(at + 1);
  }

  const picture = (
    <Vessel key={dish.id === 'tea' ? at : `${plate}`} at={vessel} dish={dish.id} plate={plate} inside={holds} how={`${arrives ? 'enters' : ''} ${t.right && step.guest ? 'given' : ''}`}>
      {splash > 0 && <Splash key={splash} />}
      {steam && <Steam />}
    </Vessel>
  );

  if (!step) {
    return (
      <main class="kitchen">
        <LessonHeader step={0} total={steps.length} onQuit={leave}>
          <MusicButton {...music} />
        </LessonHeader>
        <div class="kitchen-scene" style={behind('backdrop')}>
          <Card room={room}>
            <b>{dish.name}</b>
            <span>{dish.about}</span>
          </Card>
          <div class={`kitchen-stage ${dish.id}`}>
            <Helper who={HELPERS[dish.id][0]} pose="idle" />
            {picture}
            {dish.id === 'tea' && <div class="kitchen-seat" />}
          </div>
        </div>
        <div class="kitchen-wood" style={behind('wood')}>
          <ol class="kitchen-how">
            <li>Listen to what Tata wants.</li>
            <li>Tap what goes in, or drag it. Tap it again to take it out.</li>
            <li>Then tap "Here you go".</li>
          </ol>
          <MainButton label="Start" onClick={() => setAt(0)} />
        </div>
      </main>
    );
  }

  const words = t.shown || t.misses >= 2 || t.right || !!step.fun;
  const meaning = t.misses >= 3 || t.right || !!step.fun;
  const order = { ...step.say, tr: helper === 'off' ? '' : step.say.tr, en: meaning ? step.say.en : '' };
  const byEar = t.right && !step.fun && !t.shown && !t.misses;
  const wants = step.fun ? undefined : step.shelf;
  const who = plate ? HELPERS[dish.id].at(-1)! : HELPERS[dish.id][0];
  // It wonders with her, and knows no more than she does: nothing in its face says right or wrong before Tata has it.
  const pose: Pose = t.right ? (step.fun ? 'oops' : last ? 'cheer' : 'happy') : t.tease || t.hop.length ? 'oops' : step.fun || t.inside.length ? 'idle' : 'think';
  const move = t.right ? (step.guest || step.fun ? '' : 'hops') : plate ? 'enters' : '';

  return (
    <main class="kitchen">
      <LessonHeader step={at + (t.right ? 1 : 0)} total={steps.length} onQuit={leave}>
        <MusicButton {...music} />
      </LessonHeader>
      <div class="kitchen-scene" ref={scene} style={behind('backdrop')}>
        {opening && at === 0 ? (
          <Card room={room} about={round.opening!.clip}>
            <Words say={round.opening!} />
          </Card>
        ) : (
          <Card
            room={room}
            about={(t.tease ?? step.say).clip}
            quiet={t.quiet && !t.right}
            hear={<PlayButton clip={step.say.clip} size="small" label="Hear it again" onPlay={hearing} />}
          >
            {t.tease ? <Words say={t.tease} /> : words ? <Words say={order} /> : <b>{step.ask}</b>}
            {!t.tease && !words && (
              <span class="kitchen-help">
                <button type="button" onClick={() => change({ shown: true })}>
                  Show the words
                </button>
                {speed === 'n' && <SlowButton clip={step.say.clip} label="Hear it slowly" onPlay={hearing} />}
              </span>
            )}
          </Card>
        )}
        <div class={`kitchen-stage ${dish.id}`}>
          <Helper key={who} who={who} pose={pose} how={move} />
          {picture}
          {dish.id === 'tea' && (
            <div class="kitchen-seat">{step.guest && <img key={at} class={t.right ? 'kitchen-guest happy' : 'kitchen-guest'} src={artUrl(`face-${step.guest}`)} alt="" />}</div>
          )}
        </div>
      </div>
      <div class="kitchen-wood" style={behind('wood')}>
        <div class="kitchen-in">
          {t.inside.map((item, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Take out: ${ITEMS[item]}`}
              disabled={t.right}
              onClick={() => change({ inside: t.inside.filter((_, j) => j !== i), tease: undefined })}
            >
              <img src={inArt(item)} alt="" draggable={false} />
            </button>
          ))}
        </div>
        <div class="kitchen-work">
          {wants && <Shelf items={wants} inside={t.inside} away={t.hop} over={scene} resting={t.right} onAdd={add} />}
          {step.fun && !t.right && <p class="kitchen-fun">{step.fun}</p>}
          <div role="status">
            {t.right && (
              <div class="kitchen-praise">
                <MasriLine line={step.praise!} />
                {byEar && <p>{BY_EAR}</p>}
              </div>
            )}
          </div>
          {room.praise.map((say) => (
            <div key={say.clip} class="kitchen-praise held" aria-hidden="true">
              <p class="masri-line">
                <HeldWords say={say} />
              </p>
              <p data-w={BY_EAR} />
            </div>
          ))}
          {room.fun.map((why) => (
            <p key={why} class="kitchen-fun held" aria-hidden="true">
              <span data-w={why} />
            </p>
          ))}
        </div>
        {t.right ? (
          <MainButton key="go" label={last ? 'All done' : dish.next} onClick={next} />
        ) : step.fun ? (
          <MainButton key="go" label="Gasp!" onClick={gasp} />
        ) : (
          <MainButton key="go" label="Here you go" disabled={t.inside.length === 0} onClick={hand} />
        )}
      </div>
      {flights.map(({ id, item, from, to, back }) => (
        <span
          key={id}
          class={back ? 'kitchen-fly kitchen-hop' : 'kitchen-fly'}
          style={{ left: `${to.x}px`, top: `${to.y}px`, '--dx': `${from.x - to.x}px`, '--dy': `${from.y - to.y}px` }}
        >
          <img src={inArt(item)} alt="" />
        </span>
      ))}
    </main>
  );
}

const leave = () => {
  location.hash = '#/kitchen';
};

/** Tata's card at the top of the scene: her face, then what she says or the question. */
function Card({ room, about, hear, quiet, children }: { room: { asks: string[]; says: Say[] }; about?: string; hear?: ComponentChildren; quiet?: boolean; children: ComponentChildren }) {
  return (
    <section class={quiet ? 'kitchen-card kitchen-quiet' : 'kitchen-card'} data-about={about} aria-label="Tata">
      <img src={artUrl('face-tata')} alt="" width={52} height={52} />
      <div class="kitchen-says">
        <div>{children}</div>
        {room.asks.map((ask) => (
          <div key={ask} class="held" aria-hidden="true">
            <b data-w={ask} />
            <span class="kitchen-help" />
          </div>
        ))}
        {room.says.map((say) => (
          <div key={say.clip} class="held" aria-hidden="true">
            <HeldWords say={say} />
          </div>
        ))}
      </div>
      {hear ?? <span class="kitchen-hear" />}
    </section>
  );
}

/** Words she can't see yet, taking up their room: styles.css draws them, unseen, and they are not text on the page. */
const HeldWords = ({ say }: { say: Omit<Say, 'clip'> }) => (
  <>
    <span class="ar" lang="ar" dir="rtl" data-w={say.ar} />
    {say.tr && <span class="tr" data-w={say.tr} />}
    <span class="en" data-w={say.en} />
  </>
);

const Words = ({ say }: { say: Omit<Say, 'clip'> }) => (
  <>
    <span class="ar" lang="ar" dir="rtl">
      {say.ar}
    </span>
    {say.tr && <span class="tr">{say.tr}</span>}
    {say.en && <span class="en">{say.en}</span>}
  </>
);

/**
 * The glass, the pot or the plate, with what is in it so far. Each picture lies over the one below and
 * fits it exactly, so the glass can fill from the bottom and the pot can change without moving.
 */
function Vessel({ dish, ...rest }: VesselProps) {
  const kind = dish === 'tea' ? 'glass' : rest.plate ? 'plate' : 'pot';
  return (
    <div ref={rest.at} class={`kitchen-vessel ${kind} ${rest.how}`} aria-hidden="true">
      <div class="kitchen-layers">
        <Layers dish={dish} {...rest} />
      </div>
      {rest.children}
    </div>
  );
}

interface VesselProps {
  at: Ref<HTMLDivElement>;
  dish: DishId;
  plate: boolean;
  inside: ReadonlySet<Item>;
  /** enters: slides in for this order. given: slides over to the guest. */
  how: string;
  children?: ComponentChildren;
}

function Layers({ dish, plate, inside }: Pick<VesselProps, 'dish' | 'plate' | 'inside'>) {
  const layer = (name: string, on: boolean, how = '') => <img key={name} class={`${on ? 'on' : ''} ${how}`.trim()} src={artUrl(`kitchen-${name}`)} alt="" draggable={false} />;
  if (dish === 'tea') {
    const tea = inside.has('tea');
    return (
      <>
        {layer('glass-empty', true)}
        {layer('glass-tea', tea, 'fills')}
        {layer('glass-mint', tea && inside.has('mint'))}
      </>
    );
  }
  if (plate) {
    return (
      <>
        {layer('plate', true)}
        {layer('rice', inside.has('rice'), 'left')}
        {layer('chicken', inside.has('chicken'), 'right')}
      </>
    );
  }
  return (
    <>
      {layer('pot-empty', true)}
      {layer('pot-broth', inside.has('broth'))}
      {layer('pot-molokhia', inside.has('broth') && inside.has('molokhia'))}
      {layer('pot-garlic', inside.has('molokhia') && inside.has('garlic'))}
    </>
  );
}

/** Two ripples and a few drops where something fell in. */
const Splash = () => (
  <svg class="kitchen-splash" viewBox="0 0 100 60" aria-hidden="true">
    <ellipse cx="50" cy="44" rx="30" ry="8" />
    <circle cx="38" cy="38" r="2.6" />
    <circle cx="50" cy="34" r="3.2" />
    <circle cx="63" cy="38" r="2.4" />
  </svg>
);

/** Three wisps for a few breaths, then still; only once Tata has finished talking. */
const Steam = () => (
  <svg class="kitchen-steam" viewBox="0 0 90 70" aria-hidden="true">
    <path d="M20 66C10 52 28 42 19 26" />
    <path d="M45 66C33 48 56 34 45 8" />
    <path d="M70 66C60 52 78 42 69 26" />
  </svg>
);

interface ShelfProps {
  items: Item[];
  inside: Item[];
  /** On their way back: their places wait empty. */
  away: Item[];
  /** Letting go over this drops a thing in. */
  over: { current: HTMLElement | null };
  /** The order is right: out of sight, but keeping its room so the kitchen doesn't jump. */
  resting: boolean;
  onAdd: (item: Item, from: Spot) => void;
}

/** Further than this and a press is a drag, not a tap. */
const DRAG = 10;

/** The ingredients: tap one, drag it up, or press Enter on it. They have no labels to read: only a screen reader names them. */
function Shelf({ items, inside, away, over, resting, onAdd }: ShelfProps) {
  const held = useRef<{ item: Item; x: number; y: number; moving: boolean } | null>(null);
  const spot = useRef('');
  const ghost = useRef<HTMLImageElement>(null);
  /** A drag also ends in a click on some browsers; that one isn't a tap. */
  const dragged = useRef(false);
  const [carrying, setCarrying] = useState<Item | null>(null);
  const full = (item: Item) => isFull(inside, item);

  function down(e: PointerEvent, item: Item) {
    dragged.current = false;
    if (e.button || full(item)) return;
    held.current = { item, x: e.clientX, y: e.clientY, moving: false };
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      // The finger is already up: it was a tap.
    }
  }
  function move(e: PointerEvent) {
    const h = held.current;
    if (!h || (!h.moving && Math.hypot(e.clientX - h.x, e.clientY - h.y) < DRAG)) return;
    spot.current = `translate(${e.clientX}px, ${e.clientY}px)`;
    if (ghost.current) ghost.current.style.transform = spot.current;
    if (h.moving) return;
    h.moving = true;
    setCarrying(h.item);
  }
  function up(e: PointerEvent) {
    const h = held.current;
    held.current = null;
    if (!h?.moving) return;
    dragged.current = true;
    setCarrying(null);
    const r = over.current?.getBoundingClientRect();
    if (r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) onAdd(h.item, { x: e.clientX, y: e.clientY - 18 }); // where the picture is, just above her finger
  }
  function cancel() {
    held.current = null;
    setCarrying(null);
  }

  return (
    <>
      <div class={items.length > 6 ? 'kitchen-shelf four' : 'kitchen-shelf'} role="group" aria-label="Ingredients" inert={resting}>
        {items.map((item) => (
          <button
            key={item}
            type="button"
            data-item={item}
            class={away.includes(item) ? 'away' : ''}
            aria-label={ITEMS[item]}
            aria-disabled={full(item)}
            onPointerDown={(e) => down(e, item)}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={cancel}
            onClick={(e) => {
              if (dragged.current && e.detail > 0) return;
              onAdd(item, middle(e.currentTarget));
            }}
          >
            <img src={itemArt(item)} alt="" draggable={false} />
          </button>
        ))}
      </div>
      {carrying && <img ref={ghost} class="kitchen-ghost" src={itemArt(carrying)} alt="" style={{ transform: spot.current }} />}
    </>
  );
}

/** How long the dish and the guests take to settle at the end. */
const GATHER = 1150;
const IN_WORDS: Record<number, string> = { 4: 'four', 5: 'five' };

interface ServedProps {
  dish: Dish;
  first: boolean;
  ears: number;
  asked: number;
  /** The faces of everyone who had some. */
  guests: string[];
  ending: Say;
  /** A plate Tata sends home. */
  gift?: Prize;
  onAgain: () => void;
}

/** Everything is served: everyone gathers, then Tata's last word, and the way on. */
function Served({ dish, first, ears, asked, guests, ending, gift, onAgain }: ServedProps) {
  const { content, progress } = useApp();
  useEffect(() => {
    scrollTo(0, 0);
    let here = true;
    void wait(GATHER).then(() => here && play(ending.clip, progress.settings.speed));
    return () => void (here = false);
  }, []);
  const [left, right] = HELPERS[dish.id];
  const other = KITCHEN.find((d) => d.id !== dish.id && !progress.kitchen[d.id]);
  const waits = other && dishState(other, content, progress, recorded);
  return (
    <main class="screen moment kitchen-served" data-about={ending.clip}>
      <p class="label">Tata's Kitchen</p>
      <h1>{dish.id === 'tea' ? "The guests have their tea" : 'You made molokhia!'}</h1>
      <div class={`kitchen-feast ${dish.id}`}>
        <Helper who={left} pose="cheer" how="hops" still />
        <div class="prize-hero">
          <img class="dish-drop" src={artUrl(DISH_ART[dish.id])} alt="" />
        </div>
        {right && <Helper who={right} pose="cheer" how="hops" still />}
      </div>
      {guests.length > 0 && (
        <div class="kitchen-guests" aria-hidden="true">
          {guests.map((g) => (
            <img key={g} src={artUrl(`face-${g}`)} alt="" width={52} height={52} />
          ))}
        </div>
      )}
      <MasriLine line={ending} />
      <PlayButton clip={ending.clip} size="small" label={`Play ${ending.tr}`} />
      {ears > 0 && <p class="kitchen-ears">{ears === asked ? `You got all ${IN_WORDS[asked] ?? asked} by ear.` : `You got ${ears} of ${asked} by ear.`}</p>}
      {gift && (
        <section class="kitchen-plate" aria-label="A plate from Tata">
          <img src={artUrl(gift.id)} alt="" width={64} height={64} />
          <p>
            And a plate from Tata: <b>{gift.name}</b>{' '}
            <span class="ar" lang="ar" dir="rtl">
              {gift.ar}
            </span>
          </p>
        </section>
      )}
      <div class="moment-foot">
        {other && waits !== 'soon' && (
          <p class="sub">
            Next in the kitchen: {other.name}
            {waits === 'locked' ? `, once Unit ${other.opens} is done` : ''}.
          </p>
        )}
        {first ? (
          <MainButton label="Put it on the table" href={`#/sufra/${dish.id}`} />
        ) : (
          <div class="btn-pair">
            <SecondButton label="Make it again" onClick={onAgain} />
            <MainButton label="Done" href="#/kitchen" />
          </div>
        )}
      </div>
    </main>
  );
}

/** What each dish left on the table says when she taps it. */
const SAID: Record<DishId, string> = { tea: 'best-tea', molokhia: 'smell' };

/** What she made in the kitchen, beside the bread in the middle of the table. */
export function FromKitchen({ arriving, pick, onPick }: { arriving?: string; pick?: DishId; onPick: (id: DishId) => void }) {
  const { progress } = useApp();
  return (
    <>
      {KITCHEN.filter((d) => progress.kitchen[d.id]).map((d) => (
        <button key={d.id} type="button" class={`from-kitchen ${d.id}${d.id === arriving ? ' arrive' : ''}`} aria-label={d.name} aria-pressed={pick === d.id} onClick={() => onPick(d.id)}>
          <img src={artUrl(DISH_ART[d.id])} alt="" />
        </button>
      ))}
    </>
  );
}

export function KitchenDetail({ id }: { id: DishId }) {
  const { content, progress } = useApp();
  const d = KITCHEN.find((x) => x.id === id)!;
  return (
    <section class="dish-detail" aria-label={d.name}>
      <h2>{d.name}</h2>
      <p class="sub">You made it in Tata's kitchen on {dayLabel(progress.kitchen[id].day)}.</p>
      <MasriLine line={kitchenSay(content, SAID[id])} />
      <a class="dish-cook" href={`#/kitchen/${id}`}>
        Make it again
      </a>
    </section>
  );
}

/** On the molokhia recipe, once the game's is open. Making it here is not cooking it: that stays hers to say. */
export function MakeWithTata({ recipe }: { recipe: string }) {
  const { content, progress } = useApp();
  const d = KITCHEN.find((x) => x.id === recipe);
  if (!d || dishState(d, content, progress, recorded) !== 'open') return null;
  const made = progress.kitchen[d.id];
  return (
    <a class="row kitchen-link" href={`#/kitchen/${d.id}`}>
      <img src={artUrl(DISH_ART[d.id])} alt="" width={48} height={48} />
      <span class="row-text">
        <strong>Make it with Tata</strong>
        <small>{made ? `You made it with her on ${dayLabel(made.day)}` : "In Tata's Kitchen, the game"}</small>
      </span>
      <ChevronRight class="row-go" aria-hidden="true" />
    </a>
  );
}

/**
 * A way in. Not there until Tata's lines are recorded. `fresh`: only while something is open that she
 * hasn't made yet, for Today.
 */
export function KitchenLink({ fresh = false }: { fresh?: boolean }) {
  const { content, progress } = useApp();
  const states = KITCHEN.map((d) => ({ d, state: dishState(d, content, progress, recorded) }));
  if (states[0].state === 'soon') return null;
  const waiting = states.find(({ d, state }) => state === 'open' && !progress.kitchen[d.id])?.d;
  if (fresh && !waiting) return null;
  const made = KITCHEN.filter((d) => progress.kitchen[d.id]).length;
  return (
    <a class="row kitchen-link" href={waiting ? `#/kitchen/${waiting.id}` : '#/kitchen'}>
      <img src={artUrl(DISH_ART[waiting?.id ?? 'tea'])} alt="" width={48} height={48} />
      <span class="row-text">
        <strong>Tata's Kitchen</strong>
        <small>{waiting ? waiting.name : made ? `${made} of ${KITCHEN.length} made` : `Opens after Unit ${KITCHEN[0].opens}`}</small>
      </span>
      <ChevronRight class="row-go" aria-hidden="true" />
    </a>
  );
}
