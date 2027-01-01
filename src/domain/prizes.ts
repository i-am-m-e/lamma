import type { Content } from '../content/types';
import type { Day } from './dates';
import type { Progress } from './progress';
import { stageOf } from './srs';
import { GLASS_XP, goldenCubes } from './tea';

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
  /** A postcard's sign-off: who in the family sent it. */
  from?: string;
}

type Line = [ar: string, tr: string, en: string];

export const prize = (kind: PrizeKind, id: string, name: string, ar: string, line: Line, about?: string): Prize => ({
  id: `${kind}-${id}`,
  kind,
  name,
  ar,
  line: { ar: line[0], tr: line[1], en: line[2] },
  ...(about ? { about } : {}),
});

/** Said with every new dish. */
export const DISH_LINE: PrizeLine = { ar: 'بالهنا والشفا', tr: 'bel-hana wesh-shefa', en: 'Enjoy your meal!' };
/** Tata, at the end of a lesson or a chat (from Unit 5). */
export const PROUD_LINE: PrizeLine = { ar: 'شاطرة!', tr: 'shatra!', en: 'Clever girl! Well done!' };
/** Said when the glass fills and a sugar cube drops in. */
export const CUBE_LINE: PrizeLine = { ar: 'سكر زيادة!', tr: 'sokkar zeyada!', en: 'Extra sugar!' };
/** On the round screen once the glass is full. */
export const GLASS_LINE: PrizeLine = { ar: 'الشاي جاهز!', tr: 'esh-shai gahez!', en: "The tea's ready!" };
/** On the round screen, while the glass fills. */
export const TEA_LINE: PrizeLine = { ar: 'شاي بالنعناع؟', tr: 'shai ben-ne3na3?', en: 'Tea with mint?' };
/** With a breakfast plate: every phrase in a lesson Strong. */
export const PLATE_LINE: PrizeLine = { ar: 'فطار ملوك', tr: 'fetar molook', en: 'A breakfast for kings' };

/**
 * The sufra: one dish per finished unit, in unit order, each with its own Masri line.
 */
export const DISHES: Prize[] = [
  prize('dish', 'koshari', 'Koshari', 'كشري', ['أهلاً بيكي على السفرة!', 'ahlan beeki 3ala es-sofra!', 'Welcome to the table!'], "Rice, lentils and pasta under tomato sauce and crispy onions: Cairo's favourite street food."),
  prize('dish', 'ful', 'Ful', 'فول', ['فول بالزيت والليمون!', 'ful bez-zeit wel-lamoon!', 'Ful with oil and lemon!'], 'Fava beans with oil and cumin, the breakfast every Egyptian grew up on.'),
  prize('dish', 'taameya', "Ta'meya", 'طعمية', ['اتنين طعمية سخنين، لو سمحت!', 'etnein ta3meyya sokhneen, law sama7t!', 'Two hot ta\'meya, please!'], "Egyptian falafel, made with fava beans, so it's green inside."),
  prize('dish', 'molokhia', 'Molokhia', 'ملوخية', ['ملوخية تاتا مفيش زيها!', 'molokheyyet Tata mafeesh zayyaha!', "Nothing beats Tata's molokhia!"], 'A silky green soup of jute leaves and garlic, eaten with rice or bread.'),
  prize('dish', 'feteer', 'Feteer', 'فطير', ['فطير بالعسل للولاد!', 'feteer bel-3asal lel-wlad!', 'Feteer with honey for the kids!'], 'Flaky layered pastry, with honey or with cheese.'),
  prize('dish', 'basbousa', 'Basbousa', 'بسبوسة', ['حلوة زيك!', '7elwa zayyek!', 'Sweet, like you (to a woman)'], 'Semolina cake soaked in syrup, with an almond on every piece.'),
  prize('dish', 'mahshi', 'Mahshi', 'محشي', ['محشي يوم الجمعة، إن شاء الله!', 'ma7shi yom el-gom3a, inshallah!', 'Mahshi on Friday, God willing!'], 'Vine leaves and small vegetables stuffed with herby rice.'),
  prize('dish', 'hawawshi', 'Hawawshi', 'حواوشي', ['عجبني أوي!', '3agabni awi!', 'I loved it!'], 'Flatbread baked with spiced minced meat inside.'),
  prize('dish', 'fatta', 'Fatta', 'فتة', ['كل سنة وإنتي طيبة!', 'kol sana w enti tayyeba!', 'Happy holidays to you! (to a woman)'], 'Rice and crisp bread under a garlic tomato sauce: the feast-day dish.'),
  prize('dish', 'om-ali', 'Om ali', 'أم علي', ['تاتا بتسلم عليكي!', 'Tata betsallem 3aleeki!', 'Tata sends her love!'], 'Baked pastry in hot milk with nuts and raisins.'),
  prize('dish', 'konafa', 'Konafa', 'كنافة', ['جبت معايا كنافة!', 'gebt ma3aya konafa!', 'I brought konafa with me!'], 'Crisp shredded pastry soaked in syrup: the box of sweets you bring when you visit.'),
  prize('dish', 'macarona', 'Macarona bechamel', 'مكرونة بشاميل', ['أنا اللي عملتها!', 'ana elli 3amaltaha!', 'I made it myself!'], 'Baked pasta with minced meat under a baked white sauce: every family has its own recipe.'),
  prize('dish', 'roz-bel-laban', 'Roz be-laban', 'رز بلبن', ['رز بلبن بالقرفة!', 'rozz be-laban bel-2erfa!', 'Rice pudding with cinnamon!'], 'Cold, creamy rice pudding with nuts on top.'),
  prize('dish', 'kofta', 'Kofta', 'كفتة', ['كفتة وطحينة وعيش سخن!', 'kofta w te7eena w 3eish sokhn!', 'Kofta, tahini and hot bread!'], 'Grilled fingers of spiced minced meat, eaten with bread and tahini.'),
  prize('dish', 'shorbet-ads', "Shorbet 'ads", 'شوربة عدس', ['شوربة عدس في البرد!', 'shorbet 3ads fel-bard!', 'Lentil soup for the cold!'], 'Smooth golden lentil soup with cumin and lemon: what everyone wants on a cold night.'),
  prize('dish', 'mesaqaa', "Mesa'a'a", 'مسقعة', ['المسقعة أحلى تاني يوم!', 'el-mesa22a3a a7la tani yom!', "Mesa'a'a is even better the next day!"], 'Fried aubergine and peppers in tomato sauce. Unlike the Greek one, it has no white sauce on top.'),
  prize('dish', 'bissara', 'Bissara', 'بصارة', ['بصارة وبصل وعيش بلدي!', 'besara w basal w 3eish baladi!', 'Bissara, onions and baladi bread!'], 'A green dip of fava beans and herbs, under crispy onions.'),
  prize('dish', 'bamya', 'Bamya', 'بامية', ['البامية دي تحفة!', 'el-bamya di to7fa!', 'This bamya is amazing!'], 'Little okra pods and meat in tomato sauce, spooned over rice.'),
  prize('dish', 'shorbet-freek', 'Shorbet freek', 'شوربة فريك', ['شوربة فريك تدفّي القلب!', 'shorbet freek tedaffi el-2alb!', 'Freek soup warms the heart!'], 'Smoky cracked green wheat simmered in chicken broth: a hug in a bowl on a sick day.'),
  prize('dish', 'roz-bel-khalta', 'Roz bel khalta', 'رز بالخلطة', ['رز بالخلطة في كل فرح!', 'rozz bel-khalta fi kol fara7!', 'Rice with nuts at every wedding!'], 'Golden-brown rice with toasted nuts and raisins, heaped high on wedding tables.'),
];

const from = (p: Prize, sign: string): Prize => ({ ...p, from: sign });

/** Postcards from four cities, each for one achievement (design note), each from someone in the family. */
const POSTCARD_FOR: Record<string, Prize> = {
  'learned-50': from(prize('postcard', 'cairo', 'Cairo', 'القاهرة', ['مصر أم الدنيا!', 'masr omm ed-donya!', 'Egypt, mother of the world!']), 'ba7ebbek, Tata'),
  week: from(prize('postcard', 'alexandria', 'Alexandria', 'إسكندرية', ['البحر حلو أوي النهارده!', 'el-ba7r 7elw awi en-naharda!', 'The sea is so lovely today!']), 'bosat, Dina'),
  'unit-strong': from(prize('postcard', 'luxor', 'Luxor', 'الأقصر', ['المعابد تحفة! نفسي تشوفيها.', 'el-ma3abed to7fa! nefsi teshufeeha.', 'The temples are amazing! I wish you could see them.']), 'salamaat, Karim'),
  'chat-2': from(prize('postcard', 'aswan', 'Aswan', 'أسوان', ['النيل هنا يجنن! تعالي.', 'en-neel hena yegannen! ta3aali.', 'The Nile here is stunning! Come visit. (to a woman)']), 'ba7ebbek, Khalto Samia'),
};

export const POSTCARDS: Prize[] = Object.values(POSTCARD_FOR);


/** Drinks for the other achievements (kept from design 6.10; the note has none), with their own lines. */
const DRINKS: Record<string, Prize> = {
  month: prize('drink', 'ahwa', 'Ahwa', 'قهوة', ['قهوة مظبوط؟', '2ahwa mazboot?', 'Coffee, just right? (medium sugar)']),
  'strong-50': prize('drink', 'karkadeh', 'Karkadeh', 'كركديه', ['كركديه ساقع يرد الروح!', 'karkadeh sa2e3 yerodd er-roo7!', 'Cold hibiscus, so refreshing!']),
  'strong-150': prize('drink', 'asab', "'Asab", 'عصير قصب', ['عصير قصب ساقع!', '3aseer 2asab sa2e3!', 'Cold sugarcane juice!']),
  'strong-300': prize('drink', 'sahlab', 'Sahlab', 'سحلب', ['سحلب سخن في البرد!', 'sa7lab sokhn fel-bard!', 'Hot sahlab for the cold!']),
  'perfect-round': prize('drink', 'lamoon', 'Lamoon', 'لمون', ['لمون بالنعناع!', 'lamoon ben-ne3na3!', 'Lemon with mint!']),
  'welcome-back': prize('drink', 'mango', 'Mango juice', 'عصير مانجا', ['وحشتينا! مانجا؟', 'wa7ashteena! manga?', 'We missed you! Mango? (to a woman)']),
};

export const DRINK_BADGES = Object.keys(DRINKS);

/** Places at the table: ten from the start, then one more for each live unit after the tenth. */
export const tablePlaces = (liveUnits: number): number => Math.max(10, liveUnits);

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
  /** The cube this finish brought is a golden one. */
  golden?: true;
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
  const full = from < GLASS_XP && to >= GLASS_XP;
  const cubes = sugarCubeCount(after.xpByDay);
  return {
    from,
    to,
    full,
    cubes,
    ...(full && goldenCubes(cubes) > goldenCubes(cubes - 1) ? { golden: true as const } : {}),
    ...(unit && dish ? { unit, dish } : {}),
    postcards: fresh.map((id) => POSTCARD_FOR[id]).filter((p) => p !== undefined),
    drinks: fresh.map((id) => DRINKS[id]).filter((p) => p !== undefined),
    plates: strongLessons(c, after).filter((id) => !plated.has(id)),
  };
}
