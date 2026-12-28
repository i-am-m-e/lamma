/**
 * Which usernames are refused for swearing, in English and Franco-Arabic. The app checks before
 * sending, and the store checks again (worker/src/accounts.ts), so it can't be skipped.
 */

/** Refused anywhere in a name: words that don't turn up inside ordinary ones. */
const ANYWHERE = [
  'fuck', 'bullshit', 'shithead', 'bitch', 'asshole', 'arsehole', 'dickhead', 'motherf', 'nigger', 'nigga', 'faggot', 'whore', 'bastard',
  'kosomak', 'kosommak', 'kosomek', 'kosommek', 'koshomak', 'sharmoot', 'sharmout', 'sharmuta', 'sharmota', 'shrmota', 'shrmoot', '4armoot', '4armout', '4armota',
  'metnak', 'mitnak', 'teezak', 'tizak', 'teezek', 'manyook', 'manyouk', 'ebnelkalb', 'ibnelkalb', 'bentelkalb', 'wladelkalb',
];

/** Refused only as a whole word, since ordinary names contain them (Hassan, Harshit, Khawaldeh). */
const WHOLE = [
  'shit', 'shits', 'shitty', 'cunt', 'cunts', 'ass', 'arse', 'cock', 'cocks', 'dick', 'dicks', 'pussy', 'slut', 'sluts', 'cum', 'tits', 'fag', 'fags', 'rape',
  'rapist', 'porn', 'porno', 'sex', 'sexy', 'anal', 'penis', 'vagina', 'wank', 'wanker', 'twat', 'nazi', 'hitler',
  'a7a', '3ars', 'm3ras', 'me3ras', 'ma3ras', 'khawal', '5awal', 'khwal', 'manyak', 'maniak', 'mnayek', 'nayek', 'teez', 'tiz', 'zebi', 'zeby', 'zebbi', 'zobr', 'zobry', 'zobri',
  'koss', 'labwa', 'wes5a', 'weskha',
];

const LOOKALIKE: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g' };
const unmask = (s: string) => s.replace(/[0-9]/g, (d) => LOOKALIKE[d] ?? d);

/** Stretched letters still count: "fuuuck". */
const stretchy = (word: string) => [...word].map((c) => `${c}+`).join('');
const anywhere = new RegExp(ANYWHERE.map(stretchy).join('|'));
const whole = new RegExp(`^[0-9]*(?:${WHOLE.map(stretchy).join('|')})[0-9]*$`);

/** Whether a username (letters, digits, `.`, `_`, `-`) is free of swear words. */
export function nameAllowed(username: string): boolean {
  const name = username.trim().toLowerCase();
  const joined = name.replace(/[._-]+/g, '');
  if (anywhere.test(joined) || anywhere.test(unmask(joined))) return false;
  // Digits can be letters (sh1t, a7a) or just a number on the end (shit99), so each word is read both ways.
  return ![joined, ...name.split(/[._-]+/)].some((w) => whole.test(w) || whole.test(unmask(w.replace(/^[0-9]+|[0-9]+$/g, ''))));
}
