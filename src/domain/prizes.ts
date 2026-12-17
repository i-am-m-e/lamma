import type { Content } from '../content/types';
import type { Day } from './dates';
import type { Progress } from './progress';
import { stageOf } from './srs';
import { GLASS_XP } from './streak';

export type PrizeKind = 'dish' | 'drink' | 'postcard';

/** A short Masri line that comes with a prize, so the prize also teaches something. */
export interface PrizeLine {
  ar: string;
  tr: string;
  en: string;
}

/** A food or travel prize (the design note's prize rules). Its picture is public/art/<id>.webp. */
export interface Prize {
  id: string;
  kind: PrizeKind;
  name: string;
  ar: string;
  line: PrizeLine;
  /** One line about it in English, for the new-dish screen. */
  about?: string;
}

type Line = [ar: string, tr: string, en: string];

const prize = (kind: PrizeKind, id: string, name: string, ar: string, line: Line, about?: string): Prize => ({
  id: `${kind}-${id}`,
  kind,
  name,
  ar,
  line: { ar: line[0], tr: line[1], en: line[2] },
  ...(about ? { about } : {}),
});

/** Said with every new dish. */
export const DISH_LINE: PrizeLine = { ar: 'بالهنا والشفا', tr: 'bel-hana wel-shefa', en: 'Enjoy your meal!' };
/** Said when the glass fills and a sugar cube drops in. */
export const CUBE_LINE: PrizeLine = { ar: 'سكر زيادة!', tr: 'sokkar zeyada!', en: 'Extra sugar!' };
/** On the round screen, while the glass fills. */
export const TEA_LINE: PrizeLine = { ar: 'شاي بالنعناع؟', tr: 'shai bel-ne3na3?', en: 'Tea with mint?' };
/** With a breakfast plate: every phrase in a lesson Strong. */
export const PLATE_LINE: PrizeLine = { ar: 'فطار ملوك', tr: 'fetar molook', en: 'A breakfast for kings' };

/**
 * The sufra: one dish per finished unit, in unit order. Units 1 to 6 are the design note's;
 * 7 to 10 are placeholders for the owner to choose.
 */
export const DISHES: Prize[] = [
  prize('dish', 'koshari', 'Koshari', 'كشري', ['تسلم إيدك', 'teslam edek', 'Bless your hands (to the cook)'], "Rice, lentils and pasta under tomato sauce and crispy onions: Cairo's favourite street food."),
  prize('dish', 'ful', 'Ful', 'فول', ['صباح الفل', 'saba7 el-foll', 'A morning of jasmine (a cheerful good morning)'], 'Fava beans with oil and cumin, the breakfast every Egyptian grew up on.'),
  prize('dish', 'taameya', "Ta'meya", 'طعمية', ['سفرة دايمة', 'sofra dayma', 'May your table always be full (said after eating)'], "Egyptian falafel, made with fava beans, so it's green inside."),
  prize('dish', 'molokhia', 'Molokhia', 'ملوخية', ['أنا شبعت', 'ana shebe3t', "I'm full"], 'A silky green soup of jute leaves and garlic, eaten with rice or bread.'),
  prize('dish', 'feteer', 'Feteer', 'فطير', ['الأكل حلو أوي', 'el-akl 7elw awi', 'The food is really good'], 'Flaky layered pastry, with honey or with cheese.'),
  prize('dish', 'basbousa', 'Basbousa', 'بسبوسة', ['حلوة زيك', '7elwa zayyek', 'Sweet, like you (to a woman)'], 'Semolina cake soaked in syrup, with an almond on every piece.'),
  prize('dish', 'mahshi', 'Mahshi', 'محشي', ['كمان شوية؟', 'kaman shwayya?', 'A little more?'], 'Vine leaves and small vegetables stuffed with herby rice.'),
  prize('dish', 'hawawshi', 'Hawawshi', 'حواوشي', ['ريحته تجنن', 'ri7to tegannen', 'It smells amazing'], 'Flatbread baked with spiced minced meat inside.'),
  prize('dish', 'fatta', 'Fatta', 'فتة', ['كل سنة وانتو طيبين', 'kol sana w ento tayyebeen', 'Happy holidays, everyone'], 'Rice and crisp bread under a garlic tomato sauce: the feast-day dish.'),
  prize('dish', 'om-ali', 'Om ali', 'أم علي', ['الحلو جاي', 'el-7elw gayy', "Dessert's coming"], 'Baked pastry in hot milk with nuts and raisins.'),
];

/** Postcards from four cities, each for one achievement (design note). */
const POSTCARD_FOR: Record<string, Prize> = {
  'learned-50': prize('postcard', 'cairo', 'Cairo', 'القاهرة', ['سلامات من مصر', 'salamat men masr!', 'Greetings from Cairo!']),
  week: prize('postcard', 'alexandria', 'Alexandria', 'إسكندرية', ['سلامات من إسكندرية', 'salamat men eskendereyya!', 'Greetings from Alexandria!']),
  'unit-strong': prize('postcard', 'luxor', 'Luxor', 'الأقصر', ['سلامات من الأقصر', 'salamat men el-o2sor!', 'Greetings from Luxor!']),
  'chat-2': prize('postcard', 'aswan', 'Aswan', 'أسوان', ['سلامات من أسوان', 'salamat men aswan!', 'Greetings from Aswan!']),
};

export const POSTCARDS: Prize[] = Object.values(POSTCARD_FOR);


/** Drinks for the other achievements (kept from design 6.10; the note has none). */
const DRINKS: Record<string, Prize> = {
  month: prize('drink', 'ahwa', 'Ahwa mazbout', 'قهوة مظبوط', ['قهوتك إيه؟', 'ahwetek eh?', 'How do you take your coffee? (to a woman)']),
  'strong-50': prize('drink', 'karkadeh', 'Karkadeh', 'كركديه', ['ساقع ولا سخن؟', 'sa2e3 walla sokhn?', 'Cold or hot?']),
  'strong-150': prize('drink', 'asab', "'Asab", 'عصير قصب', ['خليها عليّا', 'khalleeha 3alayya', "It's on me"]),
  'strong-300': prize('drink', 'sahlab', 'Sahlab', 'سحلب', ['الجو برد', 'el-gaw bard', "It's cold out"]),
  'perfect-round': prize('drink', 'lamoon', "Lamoon bel na'na'", 'لمون بالنعناع', ['برافو عليكي', 'bravo 3aleki', 'Well done! (to a woman)']),
  'welcome-back': prize('drink', 'mango', 'Mango juice', 'عصير مانجا', ['وحشتينا', 'wa7ashteena', 'We missed you (to a woman)']),
};

export const DRINK_BADGES = Object.keys(DRINKS);

export const dishFor = (unit: number): Prize | undefined => DISHES[unit - 1];

/** The postcard or drink an achievement brings, if any. */
export const badgePrize = (badgeId: string): Prize | undefined => POSTCARD_FOR[badgeId] ?? DRINKS[badgeId];

/** The achievement a postcard or drink comes with. */
export const prizeBadge = (prizeId: string): string | undefined =>
  Object.entries({ ...POSTCARD_FOR, ...DRINKS }).find(([, p]) => p.id === prizeId)?.[0];

/** The full-screen moments a finish brings, in order: the full glass, postcards, drinks, then the dish (its button goes to the sufra). */
export type Moment =
  | { kind: 'full' }
  | { kind: 'postcard'; prize: Prize }
  | { kind: 'drink'; prize: Prize }
  | { kind: 'dish'; prize: Prize; unit: number };

export function momentsOf(p: SummaryPrizes | undefined): Moment[] {
  if (!p) return [];
  return [
    ...(p.full ? [{ kind: 'full' as const }] : []),
    ...p.postcards.map((prize) => ({ kind: 'postcard' as const, prize })),
    ...p.drinks.map((prize) => ({ kind: 'drink' as const, prize })),
    ...(p.dish && p.unit ? [{ kind: 'dish' as const, prize: p.dish, unit: p.unit }] : []),
  ];
}

/** Units whose lessons and chat are all done, in order. */
export function finishedUnits(c: Content, p: Progress): number[] {
  return c.units
    .filter((u) => u.lessons.length > 0 && u.lessons.every((l) => l.id in p.lessonsDone) && (!u.dialogue || u.dialogue.id in p.dialoguesDone))
    .map((u) => u.n);
}

/** How full today's glass is, 0 to 1: it fills with the day's review and one lesson (GLASS_XP). */
export const glassLevel = (xp: number): number => Math.min(1, Math.max(0, xp / GLASS_XP));

/** One sugar cube for every day the glass was full. Days only gain XP, so a cube is never taken away. */
export const sugarCubeCount = (xpByDay: Record<Day, number>): number =>
  Object.values(xpByDay).filter((xp) => xp >= GLASS_XP).length;

/** Lessons whose every phrase is Strong: one breakfast plate each, in lesson order. */
export function strongLessons(c: Content, p: Progress): string[] {
  return c.units
    .flatMap((u) => u.lessons)
    .filter((l) => l.phraseIds.length > 0 && l.phraseIds.every((id) => stageOf(p.cards[id]) >= 3))
    .map((l) => l.id);
}

/** Every breakfast plate she has: the saved ones, and any lesson all Strong now, in lesson order. */
export function platesOf(c: Content, p: Progress): string[] {
  const strong = new Set(strongLessons(c, p));
  return c.units
    .flatMap((u) => u.lessons)
    .map((l) => l.id)
    .filter((id) => id in p.plates || strong.has(id));
}

/** Saves the plates of lessons now all Strong with today's day; ones she has keep their first day. */
export function awardPlates(c: Content, p: Progress, today: Day): Progress {
  const fresh = strongLessons(c, p).filter((id) => !(id in p.plates));
  return fresh.length ? { ...p, plates: { ...p.plates, ...Object.fromEntries(fresh.map((id) => [id, today])) } } : p;
}

/** What a finish won, for the summary and the prize screens that follow it. */
export interface SummaryPrizes {
  /** Today's XP before this finish, where the pour starts, and after it. */
  from: number;
  to: number;
  /** This finish filled today's glass: mint, steam and a sugar cube. */
  full: boolean;
  /** Sugar cubes after this finish. */
  cubes: number;
  /** A unit this finish completed, and its dish. */
  unit?: number;
  dish?: Prize;
  postcards: Prize[];
  drinks: Prize[];
  /** Lessons that just became all Strong: a breakfast plate each. */
  plates: string[];
}

export function summaryPrizes(c: Content, before: Progress, after: Progress, today: Day, fresh: string[]): SummaryPrizes {
  const had = new Set(finishedUnits(c, before));
  const unit = finishedUnits(c, after).find((n) => !had.has(n));
  const dish = unit ? dishFor(unit) : undefined;
  const from = before.xpByDay[today] ?? 0;
  const to = after.xpByDay[today] ?? 0;
  const plated = new Set(platesOf(c, before));
  return {
    from,
    to,
    full: from < GLASS_XP && to >= GLASS_XP,
    cubes: sugarCubeCount(after.xpByDay),
    ...(unit && dish ? { unit, dish } : {}),
    postcards: fresh.map((id) => POSTCARD_FOR[id]).filter((p) => p !== undefined),
    drinks: fresh.map((id) => DRINKS[id]).filter((p) => p !== undefined),
    plates: strongLessons(c, after).filter((id) => !plated.has(id)),
  };
}
