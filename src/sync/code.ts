/**
 * Progress codes: three short words and four digits, e.g. olive-tram-lantern-4821. A code is the only
 * key to a learner's saved progress, so it is made with crypto randomness: 512³ × 10⁴ ≈ 1.3 × 10¹² codes.
 */

export const WORDS: readonly string[] = `
  able acorn actor adobe agent air alarm album alley almond amber ample angle ankle apple apron arch arena
  arrow aspen atlas attic aunt autumn award axle bacon badge bagel baker balm bamboo banjo barn basil basin
  batch beach beam bean bear beaver bell belt bench berry bike birch bird bison blade blaze bloom blue board
  boat bonus book boot bowl box brave bread breeze brick bridge brook broom brush bucket buddy bugle bunny
  butter button cabin cable cactus cake camel camera camp canal candle canoe canyon cape cargo carpet carrot
  castle cedar cello chair chalk charm cheese cherry chess cider cinema circle city clay cliff clock cloud
  clover coast cobalt cocoa coffee comet copper coral corn cotton cove crane crayon cream creek crown cube
  daisy dance delta denim desert diary dinner donkey door dove dragon drum dune eagle easel echo elbow elm
  ember engine fable fabric falcon farm feast fern ferry fiddle field fig finch fire fjord flag flame flute
  focus fog forest fork fossil fox frame fresh frost fruit galaxy garden garlic gate gecko gem giant ginger
  glove goat gold goose grape grass gravel green grove guitar gull hammer harbor harp hat hazel heart hedge
  helmet herb heron hill hive honey hoop horse house husky igloo index ink iris island ivory ivy jacket jade
  jam jar jazz jelly jewel jigsaw juice jungle kayak kettle key kite kitten kiwi koala ladder lake lamb lamp
  laurel lava lawn leaf lemon lens lilac lily lime linen lion lizard llama locket lotus lunar lunch magnet
  mango maple marble market meadow melon mesa meteor milk mint mirror mitten moon moose moss mouse muffin
  mural music nectar needle nest nickel noodle north nutmeg oak oasis ocean olive onion opal orange orbit
  orchid otter oven owl oyster paddle palm panda paper parade park parrot pasta peach peanut pearl pebble
  pecan pencil pepper piano pickle pigeon pillow pine pizza planet plum pocket poem polar pond poppy potato
  prism pulse puppy quail quartz quest quiet quilt rabbit radar radio rain raisin raven reef ribbon rice ridge
  river robin rocket rose ruby saddle sage sail salad salmon salt sand satin scarf school seal seed shell ship
  shore silk silver sketch sky sled slope snow soap sofa solar soup spice spoon spring spruce square star
  stone storm straw stream sugar summer sun swan table tango tea teapot tiger timber toast tomato topaz torch
  tower trail train tram tree trout tulip tuna tunnel turtle twig valley velvet violin voyage wafer wagon
  walnut walrus water wave wheat whale willow window winter wizard wool yacht yarn yogurt zebra zinc zipper
  acre alpine anchor arctic bakery ball banana barley basket beet blush bobcat bonnet branch brass bronze
  bubble canary cashew chapel cherub chili cinder citrus clam collar cookie cosmos cougar crab cumin dahlia
  dew dingo dome duck dusk elk emu fawn flint flora frog fudge gazebo glade gnome gopher gourd gravy guava
  gumbo hamlet hawk hiking holly hornet icicle iguana inlet jaguar jockey kernel kiln lagoon lark latte ledge
  lemur lichen lynx macaw manor marsh mason medal melody merit mocha molar mole mosaic muesli nacho nomad
`
  .trim()
  .split(/\s+/);

const CODE = /^[a-z]+-[a-z]+-[a-z]+-\d{4}$/;

/** A random whole number from 0 to n − 1, from the browser's crypto randomness. */
export function cryptoInt(n: number): number {
  const limit = Math.floor(0x1_0000_0000 / n) * n; // reject the tail so every value is equally likely
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % n;
}

export function newCode(rand: (n: number) => number = cryptoInt): string {
  const words = [rand(WORDS.length), rand(WORDS.length), rand(WORDS.length)].map((i) => WORDS[i]);
  return [...words, String(rand(10_000)).padStart(4, '0')].join('-');
}

/** What she typed, tidied: lower case, and any run of spaces, dashes or underscores becomes one dash. */
export function normalizeCode(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '-');
}

export function isCode(text: string): boolean {
  return CODE.test(text);
}
