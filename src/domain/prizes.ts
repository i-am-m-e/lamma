import type { Content } from '../content/types';
import { addDays, type Day } from './dates';
import type { Progress } from './progress';
import { stageOf } from './srs';
import { GOAL_XP } from './streak';

export type PrizeKind = 'dish' | 'drink' | 'postcard';

/** A short Masri line that comes with a prize, so the prize also teaches something. */
export interface PrizeLine {
  ar: string;
  tr: string;
  en: string;
}

/** A food prize (design 6.10). Its picture is public/art/<id>.webp. */
export interface Prize {
  id: string;
  kind: PrizeKind;
  name: string;
  ar: string;
  line: PrizeLine;
}

const prize = (kind: PrizeKind, id: string, name: string, ar: string, line: [string, string, string]): Prize => ({
  id: `${kind}-${id}`,
  kind,
  name,
  ar,
  line: { ar: line[0], tr: line[1], en: line[2] },
});

/** The sufra: one dish per finished unit, in unit order. */
export const DISHES: Prize[] = [
  prize('dish', 'ful', 'Ful medames', 'فول مدمس', ['بالهنا والشفا', 'bel-hana wel-shefa', 'Enjoy your meal!']),
  prize('dish', 'taameya', "Ta'meya", 'طعمية', ['سفرة دايمة', 'sofra dayma', 'May your table always be full (said after eating)']),
  prize('dish', 'koshari', 'Koshari', 'كشري', ['تسلم إيدك', 'teslam edek', 'Bless your hands (to the cook)']),
  prize('dish', 'molokhia', 'Molokhia', 'ملوخية', ['أنا شبعت', 'ana shebe3t', "I'm full"]),
  prize('dish', 'mahshi', 'Mahshi', 'محشي', ['كمان شوية؟', 'kaman shwayya?', 'A little more?']),
  prize('dish', 'feteer', 'Feteer meshaltet', 'فطير مشلتت', ['الأكل حلو أوي', 'el-akl 7elw awi', 'The food is really good']),
  prize('dish', 'fatta', 'Fatta', 'فتة', ['كل سنة وانتو طيبين', 'kol sana w ento tayyebeen', 'Happy holidays, everyone']),
  prize('dish', 'hawawshi', 'Hawawshi', 'حواوشي', ['ريحته تجنن', 'ri7to tegannen', 'It smells amazing']),
  prize('dish', 'om-ali', 'Om ali', 'أم علي', ['الحلو جاي', 'el-7elw gayy', "Dessert's coming"]),
  prize('dish', 'konafa', 'Konafa', 'كنافة', ['حلوة زيك', '7elwa zayyek', 'Sweet, like you (to a woman)']),
];

/** Drinks for the streak, strength and review achievements. */
const DRINKS: Record<string, Prize> = {
  week: prize('drink', 'shai', "Shai bel na'na'", 'شاي بالنعناع', ['تشربي شاي؟', 'teshrabi shai?', 'Will you have some tea? (to a woman)']),
  month: prize('drink', 'ahwa', 'Ahwa mazbout', 'قهوة مظبوط', ['قهوتك إيه؟', 'ahwetek eh?', 'How do you take your coffee? (to a woman)']),
  'strong-50': prize('drink', 'karkadeh', 'Karkadeh', 'كركديه', ['ساقع ولا سخن؟', 'sa2e3 walla sokhn?', 'Cold or hot?']),
  'strong-150': prize('drink', 'asab', "'Asab", 'عصير قصب', ['خليها عليّا', 'khalleeha 3alayya', "It's on me"]),
  'strong-300': prize('drink', 'sahlab', 'Sahlab', 'سحلب', ['الجو برد', 'el-gaw bard', "It's cold out"]),
  'perfect-round': prize('drink', 'lamoon', "Lamoon bel na'na'", 'لمون بالنعناع', ['برافو عليكي', 'bravo 3aleki', 'Well done! (to a woman)']),
  'welcome-back': prize('drink', 'mango', 'Mango juice', 'عصير مانجا', ['وحشتينا', 'wa7ashteena', 'We missed you (to a woman)']),
};

/** A postcard for each unit's "all strong" achievement, in unit order. */
export const POSTCARDS: Prize[] = [
  prize('postcard', 'cairo', 'A Cairo street corner', 'القاهرة', ['مصر أم الدنيا', 'masr omm el-donya', 'Egypt, mother of the world']),
  prize('postcard', 'alexandria', 'The Corniche, Alexandria', 'إسكندرية', ['الجو هنا حلو', 'el-gaw hena 7elw', 'The weather is lovely here']),
  prize('postcard', 'felucca', 'A felucca on the Nile', 'فلوكة في النيل', ['اللي يشرب من النيل لازم يرجعله', 'elli yeshrab men el-nil lazem yerga3lo', 'Whoever drinks from the Nile must come back to it']),
  prize('postcard', 'khan', 'Khan el-Khalili', 'خان الخليلي', ['بكام ده؟', 'bekam da?', 'How much is this?']),
  prize('postcard', 'giza', 'The pyramids of Giza', 'الأهرامات', ['يا سلام!', 'ya salam!', 'Wow!']),
  prize('postcard', 'aswan', 'Aswan', 'أسوان', ['إحنا وصلنا', 'e7na wselna', "We've arrived"]),
  prize('postcard', 'luxor', 'Luxor', 'الأقصر', ['نتصور هنا؟', 'netsawwar hena?', 'Shall we take a photo here?']),
  prize('postcard', 'siwa', 'Siwa', 'سيوة', ['هادية أوي', 'hadya awi', "It's so peaceful"]),
  prize('postcard', 'portsaid', 'Port Said', 'بورسعيد', ['يلا بينا', 'yalla beena', "Let's go"]),
  prize('postcard', 'dahab', 'Dahab', 'دهب', ['عايزة أعوم', '3ayza a3oom', 'I want to swim (said by a woman)']),
];

export const dishFor = (unit: number): Prize | undefined => DISHES[unit - 1];

/** The drink or postcard an achievement brings. */
export function badgePrize(badgeId: string): Prize | undefined {
  const unit = /^unit-(\d+)$/.exec(badgeId);
  return unit ? POSTCARDS[Number(unit[1]) - 1] : DRINKS[badgeId];
}

/** Units whose lessons and chat are all done, in order. */
export function finishedUnits(c: Content, p: Progress): number[] {
  return c.units
    .filter((u) => u.lessons.length > 0 && u.lessons.every((l) => l.id in p.lessonsDone) && (!u.dialogue || u.dialogue.id in p.dialoguesDone))
    .map((u) => u.n);
}

/** Days among the last 7 (today included) that met the daily goal, oldest first. */
export function sugarCubes(xpByDay: Record<Day, number>, today: Day): Day[] {
  return [6, 5, 4, 3, 2, 1, 0].map((n) => addDays(today, -n)).filter((d) => (xpByDay[d] ?? 0) >= GOAL_XP);
}

/** What's on a lesson's breakfast plate: ful, egg, cheese, bread, one per quarter of its phrases at Strong. */
export const PLATE = ['ful', 'egg', 'cheese', 'bread'] as const;

export function plateFor(c: Content, p: Progress, lessonId: string): number {
  const lesson = c.units.flatMap((u) => u.lessons).find((l) => l.id === lessonId);
  if (!lesson || !lesson.phraseIds.length) return 0;
  const strong = lesson.phraseIds.filter((id) => stageOf(p.cards[id]) >= 3).length;
  return Math.floor((strong / lesson.phraseIds.length) * PLATE.length);
}

/** What a finish just won: the dish of a unit it completed, and today's sugar cube if it first met the goal. */
export function prizeNews(c: Content, before: Progress, after: Progress, today: Day): { dish: Prize | undefined; cube: boolean } {
  const had = new Set(finishedUnits(c, before));
  const unit = finishedUnits(c, after).find((n) => !had.has(n));
  const cube = (before.xpByDay[today] ?? 0) < GOAL_XP && (after.xpByDay[today] ?? 0) >= GOAL_XP;
  return { dish: unit ? dishFor(unit) : undefined, cube };
}

/** What a summary shows of the prizes: the dish won, the pour, the week's cubes and the mint. */
export interface SummaryPrizes {
  dish?: Prize;
  /** This finish first met today's goal: a cube drops in. */
  cube: boolean;
  /** Today's XP before this finish, where the pour starts. */
  from: number;
  cubes: number;
  mint: boolean;
}

export function summaryPrizes(c: Content, before: Progress, after: Progress, today: Day, fresh: string[]): SummaryPrizes {
  const { dish, cube } = prizeNews(c, before, after, today);
  return {
    dish,
    cube,
    from: before.xpByDay[today] ?? 0,
    cubes: sugarCubes(after.xpByDay, today).length,
    mint: 'week' in before.badges || fresh.includes('week'),
  };
}
