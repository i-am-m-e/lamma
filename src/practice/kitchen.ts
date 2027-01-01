import type { Day } from '../domain/dates';
import { finishedUnits } from '../domain/prizes';
import type { KitchenMade, Progress } from '../domain/progress';
import type { Content } from '../content/types';
import { shuffle } from './rng';

/**
 * Tata's Kitchen: she asks for something in Arabic, and the learner makes it. Nothing on the screen
 * says what or how many, so the listening is the game. No timer and nothing to lose: a wrong thing
 * goes back to its place and the rest stays.
 */

export type DishId = 'tea' | 'molokhia';

/** Everything on the shelf, by its picture (public/art/kitchen-<id>.webp), with the name a screen reader says. */
export const ITEMS = {
  tea: 'Tea',
  sugar: 'A spoon of sugar',
  salt: 'A spoon of salt',
  mint: 'Mint',
  bread: 'Bread',
  onion: 'Onion',
  garlic: 'Garlic',
  coriander: 'Coriander',
  broth: 'Broth',
  molokhia: 'A handful of molokhia',
  tomato: 'Tomato',
  rice: 'Rice',
  chicken: 'Chicken',
} as const;

export type Item = keyof typeof ITEMS;

/** These go in by the spoon or the handful, up to MOST; everything else goes in once. */
const BY_THE_SPOON: readonly Item[] = ['sugar', 'salt', 'molokhia'];
export const MOST = 5;
export const mostOf = (item: Item): number => (BY_THE_SPOON.includes(item) ? MOST : 1);

/** Something Tata says, with its recording. */
export interface Say {
  clip: string;
  ar: string;
  tr: string;
  en: string;
}

/** How many of each thing she wants, at least and at most. Anything not here is wrong. */
export type Needs = Partial<Record<Item, [least: number, most: number]>>;

export interface Step {
  say: Say;
  /** The question on the card. It never gives the answer away. */
  ask: string;
  needs: Needs;
  shelf: Item[];
  /** Who it's for, by their face (public/art/face-<guest>.webp). Not there when it's Tata's own. */
  guest?: string;
  /** What she says when it's right. */
  praise?: Say;
  /** Nothing to put in: just for fun, and this says why. */
  fun?: string;
}

export interface Round {
  /** What she says before the first step. */
  opening?: Say;
  steps: Step[];
  /** Her last word, once everything is served. */
  ending: Say;
}

export interface Dish {
  id: DishId;
  name: string;
  about: string;
  /** Opens once this unit is finished. */
  opens: number;
  /** What the menu says until then. */
  closed: string;
  /** What the green button moves on to after each step. */
  next: string;
}

export const KITCHEN: readonly Dish[] = [
  { id: 'tea', name: 'Tea for the guests', about: 'Four guests, four glasses. Listen for who wants what.', opens: 5, closed: 'Finish Unit 5 and Tata will put the kettle on.', next: 'Next glass' },
  { id: 'molokhia', name: 'Molokhia with Tata', about: 'One big pot, a step at a time.', opens: 12, closed: 'Finish Unit 12 and the big pot comes out.', next: "What's next?" },
];

/** مطبخ تاتا, for the top of the page. Not recorded. */
export const KITCHEN_AR = 'مطبخ تاتا';

const one: [number, number] = [1, 1];
const spoons = (n: number): [number, number] => [n, n];

type Order = [line: string, ask: string, needs: Needs];

const TEA: { easy: Order[]; amounts: Order[]; without: Order[] } = {
  easy: [
    ['want-tea', 'What does Tata want?', { tea: one }],
    ['dina', 'What would Dina like?', { tea: one, mint: one }],
  ],
  amounts: [
    ['mai', 'What would Mai like?', { tea: one, sugar: spoons(1) }],
    ['samia', 'What would Khalto Samia like?', { tea: one, sugar: spoons(2) }],
    ['hany', 'What would Hany like?', { tea: one, sugar: spoons(3) }],
  ],
  without: [
    ['karim', 'What would Karim like?', { tea: one, mint: one }],
    ['salma', 'What would Salma like?', { tea: one, sugar: spoons(1) }],
  ],
};
const TEA_SHELF: Item[] = ['bread', 'tea', 'salt', 'sugar', 'onion', 'mint'];

const POT: Order[] = [
  ['broth', 'What goes in first?', { broth: one }],
  ['salt', 'What else?', { salt: spoons(2) }],
  ['leaves', 'What goes in now?', { molokhia: [2, 4] }], // "little by little": no exact number
  ['garlic', 'And then?', { garlic: one, coriander: one }],
  ['gasp', 'And before we eat?', {}],
];
const POT_SHELF: Item[] = ['tomato', 'garlic', 'broth', 'coriander', 'sugar', 'molokhia', 'salt', 'onion'];
const PLATE: Order = ['serve', 'What does Tata want on the plate?', { rice: one, chicken: one }];
const PLATE_SHELF: Item[] = ['bread', 'rice', 'tomato', 'chicken', 'onion', 'mint'];

const GASP_WHY = "Every Egyptian cook gasps out loud as the garlic goes in. Without the gasp, they say, it won't taste right.";

/** The Unit 12 chat it grew out of: Tata's own lines start and end it. */
const CHAT = { unit: 12, start: 'l01', end: 'l11' };

/** What Tata says to each kind of answer. The rest of the lines are the orders above. */
const REACTS = {
  tea: ['right', 'what', 'salt-tea', 'lunch', 'more', 'enough', 'best-tea', 'better'],
  molokhia: ['right', 'what', 'sugar-soup', 'more', 'enough', 'smell', 'neighbours'],
} as const;
export type React = (typeof REACTS)[DishId][number];

/** The kitchen's own recordings a dish needs (its chat lines come with their unit). */
export function kitchenClips(dish: DishId): string[] {
  const orders = dish === 'tea' ? [...TEA.easy, ...TEA.amounts, ...TEA.without] : [...POT, PLATE];
  return [...orders.map(([line]) => line), ...REACTS[dish]].map((id) => `k/${id}`);
}

export function kitchenSay(c: Content, id: string): Say {
  const { ar, tr, en } = c.kitchen[id];
  return { clip: `k/${id}`, ar, tr, en };
}

/** Every way she sends something back (taste, below). */
export const teases = (dish: DishId, c: Content): Say[] => ['what', ...(dish === 'tea' ? ['salt-tea', 'lunch'] : ['sugar-soup']), 'more', 'enough'].map((id) => kitchenSay(c, id));

/** One of Tata's lines in the Unit 12 chat. */
function chatSay(c: Content, id: string): Say {
  const chat = c.units.find((u) => u.n === CHAT.unit)!.dialogue!;
  const { ar, tr, en } = chat.lines.find((l) => l.id === id)!;
  return { clip: `d/${chat.id}/${id}`, ar, tr, en };
}

/** One round. `surprise` swaps one of her last words for a rare one. */
export function roundOf(dish: DishId, c: Content, rand: () => number, surprise = false): Round {
  const say = (id: string) => kitchenSay(c, id);
  const pick = (orders: Order[]) => orders[Math.floor(rand() * orders.length)];
  const step = ([line, ask, needs]: Order, shelf: Item[]): Step => ({ say: say(line), ask, needs, shelf, praise: say('right') });
  if (dish === 'tea') {
    const shelf = shuffle(TEA_SHELF, rand);
    // A guest's order is recorded under their name.
    const steps = [...TEA.easy, pick(TEA.amounts), pick(TEA.without)].map((o) => ({ ...step(o, shelf), guest: o[0] === 'want-tea' ? undefined : o[0] }));
    return { steps, ending: say(surprise ? 'better' : 'best-tea') };
  }
  const shelf = shuffle(POT_SHELF, rand);
  const steps = [...POT.map((o) => step(o, shelf)), step(PLATE, shuffle(PLATE_SHELF, rand))].map((s) => {
    if (s.say.clip === 'k/garlic') return { ...s, praise: say(surprise ? 'neighbours' : 'smell') };
    if (s.say.clip === 'k/gasp') return { ...s, fun: GASP_WHY };
    return s;
  });
  return { opening: chatSay(c, CHAT.start), steps, ending: chatSay(c, CHAT.end) };
}

export type Verdict = { ok: true } | { ok: false; react: React; back: Item[] };

/** Tata tastes it. What doesn't belong goes `back` to its place; an amount is hers to put right. */
export function taste(dish: DishId, needs: Needs, inside: readonly Item[]): Verdict {
  const back = [...new Set(inside)].filter((i) => !(i in needs));
  if (back.length) {
    const has = (...items: Item[]) => items.some((i) => back.includes(i));
    if (dish === 'tea') return { ok: false, react: has('salt') ? 'salt-tea' : has('onion', 'bread') ? 'lunch' : 'what', back };
    return { ok: false, react: has('sugar') ? 'sugar-soup' : 'what', back };
  }
  const counts = Object.entries(needs).map(([i, [least, most]]) => {
    const n = inside.filter((x) => x === i).length;
    return n > most ? 'enough' : n < least ? 'more' : 'right';
  });
  const react = counts.includes('enough') ? 'enough' : counts.includes('more') ? 'more' : undefined;
  return react ? { ok: false, react, back: [] } : { ok: true };
}

/** soon: a line isn't recorded yet, so it isn't offered. locked: its unit isn't finished (or live). */
export type DishState = 'soon' | 'locked' | 'open';

export function dishState(d: Dish, c: Content, p: Progress, clips: ReadonlySet<string>): DishState {
  if (!kitchenClips(d.id).every((id) => clips.has(id))) return 'soon';
  const live = c.units.some((u) => u.n === d.opens);
  return live && (p.settings.startUnit > d.opens || finishedUnits(c, p).includes(d.opens)) ? 'open' : 'locked';
}

/** Adds one more time to a dish she has made. The first day stays. */
export function markMade(p: Progress, dish: DishId, today: Day): Progress {
  const had: KitchenMade | undefined = p.kitchen[dish];
  return { ...p, kitchen: { ...p.kitchen, [dish]: { day: had?.day ?? today, n: (had?.n ?? 0) + 1 } } };
}

/** Whether this time brings the rare line, `made` times in: now and then, and always by the third. Never announced. */
export const surpriseNow = (made: number, rand: () => number): boolean => made === 2 || (made > 2 && rand() < 0.25);
