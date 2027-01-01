import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

// Read from disk: Vitest hands CSS imports to tests as empty strings.
const css = readFileSync(join(process.cwd(), 'src/styles.css'), 'utf8');

/** The spec's Look section, plus white for cards. No other colour may appear. */
const PALETTE = [
  '#faf7f2', '#1b1f24', '#6b7280', '#e8e2d8', '#f0ebe3', // background, ink, muted, lines, sunken
  '#0f5e59', '#e3efec', // teal and soft teal
  '#d9693f', '#fbe9e0', '#b4532c', // terracotta, soft, dark for small text
  '#2e8b57', '#1f6b42', '#e4f3ea', '#b3261e', '#fbe4e2', // right and wrong
  '#2b5f8a', '#e3edf6', '#6b4f8f', '#eee8f6', // to a man, to a group
  '#c8552c', '#e07a45', '#c9a15a', '#e9d3a8', '#e2a23b', // prize colours: tea, sufra rim and top, gold (design note)
  '#fff', '#ffffff',
];

/** Each rule as [selector, body]. */
const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => [m[1].trim(), m[2]]);

test('the stylesheet is read', () => {
  expect(rules.length).toBeGreaterThan(100);
});

test('the stylesheet uses only the spec palette', () => {
  const used = new Set((css.match(/#[0-9a-f]{3,8}\b/gi) ?? []).map((c) => c.toLowerCase()));
  expect([...used].filter((c) => !PALETTE.includes(c))).toEqual([]);
});

test('teal is the only action colour: nothing restyles the main button', () => {
  const recoloured = rules.filter(([sel, body]) => /\.btn-main/.test(sel) && /background:\s*var\(--(ok|bad)\)/.test(body));
  expect(recoloured.map(([sel]) => sel)).toEqual([]);
});

test('nothing is given a tap height under 44 px', () => {
  const small = rules.filter(([, body]) => /min-height:\s*([0-9]+)px/.test(body) && Number(/min-height:\s*([0-9]+)px/.exec(body)![1]) < 44);
  expect(small.map(([sel]) => sel)).toEqual([]);
});

test('the lesson and chat header (close button and progress) stays at the top while she scrolls', () => {
  const head = rules.find(([sel]) => sel === '.lesson-head');
  expect(head?.[1]).toMatch(/position:\s*sticky/);
  expect(head?.[1]).toMatch(/background:\s*var\(--bg\)/);
});

test('the tea rests: nothing on the glass moves for ever', () => {
  const glass = rules.filter(([sel]) => /\.(tea-(glass|mint|steam|level|surface))\b/.test(sel));
  expect(glass.some(([, body]) => /animation/.test(body))).toBe(true);
  expect(glass.filter(([, body]) => /infinite/.test(body)).map(([sel]) => sel)).toEqual([]);
});

test("steam is pale on the green card, where the glass's own green would vanish", () => {
  const card = rules.find(([sel]) => sel === '.tea-card .tea-glass')?.[1];
  expect(card).toMatch(/--steam:\s*var\(--surface\)/);
});

test('the steam has room above the glass: the top of the page used to cut it off after a lesson', () => {
  const margin = rules.find(([sel]) => sel === '.glass-stage')?.[1].match(/margin:\s*(\d+)px/)?.[1];
  expect(Number(margin)).toBeGreaterThanOrEqual(28);
});

test('a postcard grows to fit its message: 3:2 is its smallest shape, never a crop', () => {
  const body = (sel: string) => rules.filter(([s]) => s === sel).map(([, b]) => b).join(';');
  // A fixed ratio on the outer card, with faces pinned inside it, cut long messages off (Luxor, 18 Dec).
  expect(body('.pc')).not.toMatch(/aspect-ratio/);
  expect(body('.pc-face')).not.toMatch(/position:\s*absolute/);
  // Both faces share one grid cell, so the card is as tall as the taller face, and at least 3:2.
  expect(body('.pc-card')).toMatch(/display:\s*grid/);
  expect(body('.pc-card')).toMatch(/aspect-ratio:\s*3\s*\/\s*2/);
  expect(body('.pc-face')).toMatch(/grid-area:\s*1\s*\/\s*1/);
  // Only the photo side clips (to its rounded corners); a clipped message side can't grow.
  expect(body('.pc-face')).not.toMatch(/overflow:\s*hidden/);
  expect(body('.pc-front')).toMatch(/overflow:\s*hidden/);
});

test('a new dish lands on the table with one soft ring', () => {
  const ring = rules.find(([sel]) => sel === '.place.arrive::after')?.[1];
  expect(ring).toMatch(/animation: ring [^;]*;/);
  expect(ring).not.toMatch(/animation: ring [^;]*(\s\d+|infinite);/);
});

test('nothing loops except the bars of a clip that is playing and the dots of someone typing', () => {
  expect(rules.filter(([, body]) => /infinite/.test(body)).map(([sel]) => sel)).toEqual(['.bars i', '.dots i']);
});

test('dragging an ingredient never scrolls the page, and what is under the finger does not catch it', () => {
  expect(rules.find(([sel]) => sel === '.kitchen-shelf button')?.[1]).toMatch(/touch-action:\s*none/);
  expect(rules.find(([sel]) => sel === '.kitchen-ghost')?.[1]).toMatch(/pointer-events:\s*none/);
});

test('nothing in the kitchen moves inside the card with the Arabic', () => {
  expect(rules.filter(([sel, body]) => /kitchen-(card|praise|fun)/.test(sel) && /animation|transition/.test(body)).map(([sel]) => sel)).toEqual([]);
});

const PRESS = ':where(button:not(.word), summary, a)';

test('everything she can tap gives a little when pressed, except the words of a phrase', () => {
  const pressed = rules.filter(([sel]) => /:active/.test(sel) && !sel.startsWith('.calm'));
  expect(pressed.map(([sel]) => sel)).toEqual([`${PRESS}:active:not(:disabled)`]); // one press, the same everywhere
  expect(pressed[0][1]).toMatch(/scale:\s*var\(--press/);
  expect(rules.find(([sel]) => sel === PRESS)?.[1]).toMatch(/transition:\s*scale/);
});

test("a button with its own colour changes keeps the press as smooth as the rest", () => {
  const own = rules.filter(([, body]) => /cursor:\s*pointer/.test(body) && /transition:/.test(body));
  expect(own.length).toBeGreaterThan(1);
  expect(own.filter(([, body]) => !/transition:[^;]*\bscale\b/.test(body)).map(([sel]) => sel)).toEqual([]);
});

test('Reduce Motion stops the press too', () => {
  expect(rules.find(([sel]) => sel === '.calm :active')?.[1]).toMatch(/scale:\s*none\s*!important/);
});

test('a wrong answer never moves; a right one only settles its tick, and a matched pair its English tile', () => {
  const answer = rules.filter(([sel, body]) => /\.(option|tile)\b/.test(sel) && /animation/.test(body));
  expect(answer.map(([sel]) => sel.replace(/\s+/g, ' '))).toEqual(['.option.picked.right .radio, .tile.en.matched']);
});

test('what flies across the kitchen never catches a tap', () => {
  expect(rules.find(([sel]) => sel === '.kitchen-fly')?.[1]).toMatch(/pointer-events:\s*none/);
});

test("the glass, its steam, the guest and the cook stay behind Tata's card, however small the phone", () => {
  const z = (sel: string) => Number(/z-index:\s*(\d+)/.exec(rules.filter(([s]) => s === sel).map(([, body]) => body).join(' '))?.[1] ?? 0);
  expect(z('.kitchen-card')).toBeGreaterThan(z('.kitchen-vessel'));
  expect(z('.kitchen-card')).toBeGreaterThan(z('.kitchen-guest'));
  expect(z('.kitchen-card')).toBeGreaterThan(z('.kitchen-cook'));
  expect(rules.some(([sel]) => sel === '.kitchen-cook')).toBe(true);
});

test('in the kitchen the pictures share one row and one scale, so they fit any screen without touching', () => {
  const css = (sel: string) => rules.filter(([s]) => s === sel).map(([, body]) => body).join(' ');
  expect(css('.kitchen-stage')).toMatch(/container-type:\s*size/);
  expect(css('.kitchen-stage')).toMatch(/display:\s*flex/);
  for (const sel of ['.kitchen-vessel', '.kitchen-stage > .kitchen-cook', '.kitchen-seat']) {
    expect(css(sel)).not.toMatch(/position:\s*(absolute|fixed)|margin[^;]*-\d/);
    expect(css(sel)).toMatch(/flex:\s*none/);
  }
  for (const sel of ['.kitchen-vessel.glass', '.kitchen-vessel.pot', '.kitchen-vessel.plate', '.kitchen-stage > .kitchen-cook', '.kitchen-seat', '.kitchen-feast .prize-hero', '.kitchen-feast .kitchen-cook'])
    expect(css(sel)).toMatch(/var\(--u\)/);
});

// Leaving the kitchen on an iPhone, the cooks counted at their full size for a moment, and pushed the page wider than the phone.
test('columns share the width there is, and never grow with the pictures in them', () => {
  expect(rules.filter(([, body]) => /repeat\(\d+,\s*1fr\)/.test(body)).map(([sel]) => sel)).toEqual([]);
});

test("the kitchen's button never fades from one meaning to the next", () => {
  const own = rules.filter(([s]) => s === '.kitchen-wood > .btn-main').map(([, body]) => body).join(' ');
  expect(own).toMatch(/transition:\s*scale/);
  expect(own).not.toMatch(/background-color/);
});
