import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { play, playingClip, playToEnd, stopAudio } from '../audio/player';
import { recorded } from '../audio/recorded';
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
  type Dish,
  type DishId,
  type Item,
  type Say,
} from '../practice/kitchen';
import { useApp } from './ctx';
import { BackBar, ChevronRight, LessonHeader, MainButton, PlayButton, SecondButton, SlowButton } from './kit';
import { isCalm } from './motion';
import { artUrl, dayLabel, MasriLine } from './Prizes';
import { chime, plop } from './sfx';
import { TabBar } from './TabBar';

const behind = (name: string) => ({ backgroundImage: `url(${artUrl(`kitchen-${name}`)})` });
const itemArt = (item: Item) => artUrl(`kitchen-${item}`);
/** Once in, sugar is a cube; its bowl stays on the shelf. */
const inArt = (item: Item) => (item === 'sugar' ? artUrl('kitchen-cube') : itemArt(item));
const DISH_ART: Record<DishId, string> = { tea: 'kitchen-glass-mint', molokhia: 'kitchen-pot-garlic' };

/** Tata's Kitchen (`#/kitchen`), the cooking game: a menu, and a round of each dish. No XP: the dish is the prize. */
export function KitchenScreen({ dish }: { dish?: string }) {
  const { content, progress } = useApp();
  const [n, setN] = useState(0);
  const found = KITCHEN.find((d) => d.id === dish);
  return found && dishState(found, content, progress, recorded) === 'open' ? (
    <Cook key={n} dish={found} onAgain={() => setN(n + 1)} />
  ) : (
    <Menu />
  );
}

function Menu() {
  const { content, progress } = useApp();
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
        <p class="lead">Tata tells you what she needs. Listen, and put it in.</p>
        <ul class="kitchen-dishes" aria-label="Dishes">
          {KITCHEN.map((d) => {
            const open = dishState(d, content, progress, recorded) === 'open';
            const made = progress.kitchen[d.id];
            const body = (
              <>
                <img src={artUrl(DISH_ART[d.id])} alt="" width={96} height={96} />
                <span class="row-text">
                  <strong>{d.name}</strong>
                  <small>{open ? d.about : `Opens after Unit ${d.opens}`}</small>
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
}
const FRESH: Try = { inside: [], shown: false, misses: 0, hop: [], right: false };

/** How long a wrong thing takes to hop out (kitchen-hop in styles.css). Tata speaks once it has. */
const HOP = 450;

function Cook({ dish, onAgain }: { dish: Dish; onAgain: () => void }) {
  const { content, progress, update, now } = useApp();
  const { speed, helper, sfx } = progress.settings;
  const [made] = useState(progress.kitchen[dish.id]?.n ?? 0);
  const [round] = useState(() => roundOf(dish.id, content, Math.random, surpriseNow(made, Math.random)));
  /** -1 is the how-to, before the first time only. */
  const [at, setAt] = useState(made ? 0 : -1);
  const [opening, setOpening] = useState(!!round.opening);
  const [t, setTry] = useState<Try>(FRESH);
  const [ears, setEars] = useState(0);
  const [steam, setSteam] = useState(false);
  const [served, setServed] = useState(false);
  const scene = useRef<HTMLDivElement>(null);
  /** Which order this is, so nothing late (a clip, a timer) touches the next one. */
  const turn = useRef(0);
  const { steps } = round;
  const step = steps[at];
  const change = (more: Partial<Try>) => setTry((old) => ({ ...old, ...more }));

  useEffect(
    () => () => {
      turn.current = -1;
      stopAudio();
    },
    [],
  );

  // Each order says itself. If the phone won't play it, the words show, so she is never stuck.
  useEffect(() => {
    if (!step) return;
    const mine = ++turn.current;
    void (async () => {
      if (at === 0 && round.opening) {
        await playToEnd(round.opening.clip, speed);
        if (mine !== turn.current) return;
        setOpening(false);
      }
      const ok = await play(step.say.clip, speed);
      if (!ok && mine === turn.current && playingClip() === null) change({ shown: true });
    })();
  }, [at]);

  if (served) return <Served dish={dish} first={made === 0} ears={ears} asked={steps.filter((s) => !s.fun).length} ending={round.ending} onAgain={onAgain} />;

  const last = at === steps.length - 1;

  function add(item: Item) {
    if (t.right || t.inside.filter((i) => i === item).length >= mostOf(item)) return;
    plop(sfx);
    change({ inside: [...t.inside, item], tease: undefined });
  }

  function praise() {
    const mine = turn.current;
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
      praise();
      return;
    }
    const { back } = verdict;
    const tease = kitchenSay(content, verdict.react);
    change({ inside: t.inside.filter((i) => !back.includes(i)), hop: back, misses: t.misses + 1, tease: undefined });
    const mine = turn.current;
    const say = () => {
      if (mine !== turn.current) return;
      change({ hop: [], tease });
      void play(tease.clip, speed);
    };
    if (back.length && !isCalm()) setTimeout(say, HOP);
    else say();
  }

  function gasp() {
    change({ right: true });
    praise();
  }

  function next() {
    turn.current++; // whatever is still playing or on its way belongs to this order
    stopAudio();
    if (last) {
      setServed(true);
      return;
    }
    setSteam(false);
    setTry(FRESH);
    setAt(at + 1);
  }

  // The pot builds up from step to step; every guest gets a fresh glass.
  const before = dish.id === 'molokhia' ? steps.slice(0, Math.max(0, at)).flatMap((s) => Object.keys(s.needs) as Item[]) : [];
  const picture = <Vessel dish={dish.id} plate={step?.say.clip === 'k/serve'} inside={new Set([...before, ...t.inside])} />;

  if (!step) {
    return (
      <main class="kitchen">
        <LessonHeader step={0} total={steps.length} onQuit={leave} />
        <div class="kitchen-scene" style={behind('backdrop')}>
          <Card>
            <b>{dish.name}</b>
            <span>{dish.about}</span>
          </Card>
          {picture}
        </div>
        <div class="kitchen-wood" style={behind('wood')}>
          <ol class="kitchen-how">
            <li>Listen to what Tata wants.</li>
            <li>Tap what goes in, or drag it. Tap it again to take it out.</li>
            <li>Then give it to her. A wrong guess costs nothing.</li>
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

  return (
    <main class="kitchen">
      <LessonHeader step={at + (t.right ? 1 : 0)} total={steps.length} onQuit={leave} />
      <div class="kitchen-scene" ref={scene} style={behind('backdrop')}>
        {opening && at === 0 ? (
          <Card about={round.opening!.clip}>
            <Words say={round.opening!} />
          </Card>
        ) : (
          <Card
            about={(t.tease ?? step.say).clip}
            hear={<PlayButton clip={step.say.clip} size="small" label="Hear it again" onPlay={() => change({ tease: undefined })} />}
          >
            {t.tease ? <Words say={t.tease} /> : words ? <Words say={order} /> : <b>{step.ask}</b>}
            {!t.tease && !words && (
              <span class="kitchen-help">
                <button type="button" onClick={() => change({ shown: true })}>
                  Show the words
                </button>
                {speed === 'n' && <SlowButton clip={step.say.clip} label="Hear it slowly" />}
              </span>
            )}
          </Card>
        )}
        {picture}
        {steam && <Steam />}
        {t.hop.length > 0 && !isCalm() && <img key={t.misses} class="kitchen-hop" src={itemArt(t.hop[0])} alt="" />}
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
          {wants && <Shelf items={wants} inside={t.inside} over={scene} resting={t.right} onAdd={add} />}
          {step.fun && !t.right && <p class="kitchen-fun">{step.fun}</p>}
          <div role="status">
            {t.right && (
              <div class="kitchen-praise">
                <MasriLine line={step.praise!} />
                {byEar && <p>You got that by ear.</p>}
              </div>
            )}
          </div>
        </div>
        {t.right ? (
          <MainButton key="go" label={last ? 'All done' : dish.next} onClick={next} />
        ) : step.fun ? (
          <MainButton key="go" label="Gasp!" onClick={gasp} />
        ) : (
          <MainButton key="go" label="Here you go" disabled={t.inside.length === 0} onClick={hand} />
        )}
      </div>
    </main>
  );
}

const leave = () => {
  location.hash = '#/kitchen';
};

/** Tata's card at the top of the scene: her face, then what she says or the question. */
function Card({ about, hear, children }: { about?: string; hear?: ComponentChildren; children: ComponentChildren }) {
  return (
    <section class="kitchen-card" data-about={about} aria-label="Tata">
      <img src={artUrl('face-tata')} alt="" width={52} height={52} />
      <div>{children}</div>
      {hear}
    </section>
  );
}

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
function Vessel({ dish, plate, inside }: { dish: DishId; plate: boolean; inside: ReadonlySet<Item> }) {
  const layer = (name: string, on: boolean, how = '') => <img key={name} class={`${on ? 'on' : ''} ${how}`.trim()} src={artUrl(`kitchen-${name}`)} alt="" draggable={false} />;
  if (dish === 'tea') {
    const tea = inside.has('tea');
    return (
      <div class="kitchen-vessel glass" aria-hidden="true">
        {layer('glass-empty', true)}
        {layer('glass-tea', tea, 'fills')}
        {layer('glass-mint', tea && inside.has('mint'))}
      </div>
    );
  }
  if (plate) {
    return (
      <div class="kitchen-vessel plate" aria-hidden="true">
        {layer('plate', true)}
        {layer('rice', inside.has('rice'), 'left')}
        {layer('chicken', inside.has('chicken'), 'right')}
      </div>
    );
  }
  return (
    <div class="kitchen-vessel pot" aria-hidden="true">
      {layer('pot-empty', true)}
      {layer('pot-broth', inside.has('broth'))}
      {layer('pot-molokhia', inside.has('broth') && inside.has('molokhia'))}
      {layer('pot-garlic', inside.has('molokhia') && inside.has('garlic'))}
    </div>
  );
}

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
  /** Letting go over this drops a thing in. */
  over: { current: HTMLElement | null };
  /** The order is right: out of sight, but keeping its room so the kitchen doesn't jump. */
  resting: boolean;
  onAdd: (item: Item) => void;
}

/** Further than this and a press is a drag, not a tap. */
const DRAG = 10;

/** The ingredients: tap one, drag it up, or press Enter on it. They have no labels to read: only a screen reader names them. */
function Shelf({ items, inside, over, resting, onAdd }: ShelfProps) {
  const held = useRef<{ item: Item; x: number; y: number; moving: boolean } | null>(null);
  const spot = useRef('');
  const ghost = useRef<HTMLImageElement>(null);
  /** A drag also ends in a click on some browsers; that one isn't a tap. */
  const dragged = useRef(false);
  const [carrying, setCarrying] = useState<Item | null>(null);
  const full = (item: Item) => inside.filter((i) => i === item).length >= mostOf(item);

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
    if (r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) onAdd(h.item);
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
            aria-label={ITEMS[item]}
            aria-disabled={full(item)}
            onPointerDown={(e) => down(e, item)}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={cancel}
            onClick={(e) => {
              if (dragged.current && e.detail > 0) return;
              onAdd(item);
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

const IN_WORDS: Record<number, string> = { 4: 'four', 5: 'five' };

/** Everything is served: Tata's last word, and the way on. */
function Served({ dish, first, ears, asked, ending, onAgain }: { dish: Dish; first: boolean; ears: number; asked: number; ending: Say; onAgain: () => void }) {
  const { content, progress } = useApp();
  useEffect(() => {
    scrollTo(0, 0);
    void play(ending.clip, progress.settings.speed);
  }, []);
  const other = KITCHEN.find((d) => d.id !== dish.id && !progress.kitchen[d.id]);
  const waits = other && dishState(other, content, progress, recorded);
  return (
    <main class="screen moment kitchen-served" data-about={ending.clip}>
      <p class="label">Tata's Kitchen</p>
      <h1>{dish.id === 'tea' ? "The guests have their tea" : 'You made molokhia!'}</h1>
      <div class="prize-hero">
        <img class="dish-drop" src={artUrl(DISH_ART[dish.id])} alt="" width={190} height={190} />
      </div>
      <MasriLine line={ending} />
      <PlayButton clip={ending.clip} size="small" label={`Play ${ending.tr}`} />
      {ears > 0 && <p class="kitchen-ears">{ears === asked ? `You got all ${IN_WORDS[asked] ?? asked} by ear.` : `You got ${ears} of ${asked} by ear.`}</p>}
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
