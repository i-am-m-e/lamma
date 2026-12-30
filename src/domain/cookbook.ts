import type { Day } from './dates';
import { DISHES, prize, type Prize } from './prizes';
import type { Progress } from './progress';

/** A dish she can cook: its picture and line, and a recipe on a food site. */
export interface CookDish {
  id: string;
  prize: Prize;
  recipe: { name: string; url: string };
}

const amira = (path: string) => ({ name: "Amira's Pantry", url: `https://amiraspantry.com/${path}/` });
const medDish = (path: string) => ({ name: 'The Mediterranean Dish', url: `https://www.themediterraneandish.com/${path}/` });

/**
 * Where each recipe is (all opened 27 Dec 2026). Linked, never copied.
 * No feseekh on purpose: made at home it can cause botulism.
 */
const RECIPES: Record<string, CookDish['recipe']> = {
  koshari: medDish('egyptian-koshari-recipe'),
  ful: medDish('foul-mudammas-recipe'),
  taameya: amira('falafel'),
  molokhia: medDish('molokhia'),
  feteer: amira('egyptian-feteer-meshaltet'),
  basbousa: amira('basbousa'),
  mahshi: amira('rice-stuffed-veggies-aka-mahshi'),
  hawawshi: amira('hawawshi-stuffed-pita-bread'),
  fatta: amira('egyptian-fattah'),
  'om-ali': amira('egyptian-dessert-omm-ali-om-ali-or-alis-mom'),
  konafa: amira('knafeh'),
  macarona: amira('egyptian-baked-bechamel-pasta'),
  'shorbet-ads': amira('red-lentil-soup-revisited'),
  bamya: amira('bamya-okra'),
  mesaqaa: medDish('egyptian-moussaka'),
  kofta: medDish('kofta-kebab-recipe'),
  gollash: amira('ground-beef-goulash-phyllo-pie'),
  bissara: medDish('egyptian-fava-bean-dip-bissara'),
  'roz-bel-laban': amira('rice-p-easy-creamy-rice-pudding'),
  kahk: amira('kahk-eid-cookies-pistachios'),
};

/** Dishes that aren't on the sufra. Their lines were checked by a native speaker on 27 Dec 2026. */
const MORE: Prize[] = [
  prize('dish', 'shorbet-ads', "Shorbet 'ads", 'شوربة عدس', ['شوربة عدس في البرد!', 'shorbet 3ads fel-bard!', 'Lentil soup for the cold!'], 'Smooth golden lentil soup with cumin and lemon: what everyone wants on a cold night.'),
  prize('dish', 'bamya', 'Bamya', 'بامية', ['البامية دي تحفة!', 'el-bamya di to7fa!', 'This bamya is amazing!'], 'Little okra pods and meat in tomato sauce, spooned over rice.'),
  prize('dish', 'mesaqaa', "Mesa'a'a", 'مسقعة', ['المسقعة أحلى تاني يوم!', 'el-mesa22a3a a7la tani yom!', "Mesa'a'a is even better the next day!"], 'Fried aubergine and peppers in tomato sauce. Unlike the Greek one, it has no white sauce on top.'),
  prize('dish', 'kofta', 'Kofta', 'كفتة', ['كفتة وطحينة وعيش سخن!', 'kofta w te7eena w 3eish sokhn!', 'Kofta, tahini and hot bread!'], 'Grilled fingers of spiced minced meat, eaten with bread and tahini.'),
  prize('dish', 'gollash', 'Gollash', 'جلاش', ['ممكن حتة جلاش كمان؟', 'momken 7ettet gollash kaman?', 'Could I have another piece of gollash?'], 'Crisp layers of thin pastry with minced meat inside. No relation to the Hungarian stew.'),
  prize('dish', 'bissara', 'Bissara', 'بصارة', ['بصارة وبصل وعيش بلدي!', 'besara w basal w 3eish baladi!', 'Bissara, onions and baladi bread!'], 'A green dip of fava beans and herbs, under crispy onions.'),
  prize('dish', 'roz-bel-laban', 'Roz be-laban', 'رز بلبن', ['رز بلبن بالقرفة!', 'rozz be-laban bel-2erfa!', 'Rice pudding with cinnamon!'], 'Cold, creamy rice pudding with nuts on top.'),
  prize('dish', 'kahk', 'Kahk', 'كحك', ['كحك العيد وصل!', 'ka7k el-3eed wesel!', 'The Eid kahk is here!'], 'Buttery Eid cookies under a cloud of sugar, baked by the trayful with the whole family.'),
];

/** Plates Tata sends home, and after how many times in her kitchen, whatever was made. Kept out of DISHES, so no unit gives one away. */
const PLATES = [
  { after: 4, id: 'dish-gollash' },
  { after: 9, id: 'dish-kahk' },
];

/** Tata's plates so far. Like the golden cubes: worked out from what is saved, never lost, never announced. */
export function tataPlates(p: Progress): Prize[] {
  const times = Object.values(p.kitchen).reduce((sum, k) => sum + k.n, 0);
  return PLATES.filter((x) => times >= x.after).map((x) => MORE.find((d) => d.id === x.id)!);
}

/** The plate this time in the kitchen brought, if any. */
export const plateNow = (before: Progress, after: Progress): Prize | undefined => tataPlates(after)[tataPlates(before).length];

export const COOKBOOK: CookDish[] = [...DISHES, ...MORE].map((p) => {
  const id = p.id.replace(/^dish-/, '');
  return { id, prize: p, recipe: RECIPES[id] };
});

/** Cooking achievements: how many dishes, and what it's called. */
export interface CookStep {
  n: number;
  title: string;
}

export const COOK_STEPS: CookStep[] = [
  { n: 1, title: 'First dish' },
  { n: 5, title: 'Home cook' },
  { n: 10, title: 'Ready for guests' },
  { n: COOKBOOK.length, title: 'Tata would be proud' },
];

export const cookedCount = (p: Progress): number => COOKBOOK.filter((d) => d.id in p.cooked).length;

/** Adds a dish to the ones she has cooked. The first day stays. */
export function markCooked(p: Progress, id: string, today: Day): Progress {
  if (id in p.cooked || !COOKBOOK.some((d) => d.id === id)) return p;
  return { ...p, cooked: { ...p.cooked, [id]: today } };
}

/** The achievement reached by going from `before` dishes to `after`, if any. */
export const newStep = (before: number, after: number): CookStep | undefined => COOK_STEPS.find((s) => before < s.n && after >= s.n);
