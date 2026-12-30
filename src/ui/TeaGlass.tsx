import { useId } from 'preact/hooks';
import { glassLevel } from '../domain/prizes';
import { GLASS_XP, glassesOfTea } from '../domain/tea';
import { isCalm, useArrive } from './motion';

/** The glass in its own 400 × 400 units (the design note's Figma layer tea/glass-*). */
const GLASS = 'M110 70 L290 70 L262 322 Q260 336 246 336 L154 336 Q140 336 138 322 Z';
const TOP = 95;
const BOTTOM = 336;
/** Where the tea's surface sits for a level from 0 to 1. */
const surfaceY = (level: number) => BOTTOM - level * (BOTTOM - TOP);

/** How long the tea takes to rise (styles.css, .tea-level), and when the falling cube's splash is over. */
const POUR = 1200;
const SPLASH_OVER = 2950;

/** The steam's wisps, from just above the lip upwards; each stroke fades out at both ends. */
const WISPS = [
  'M152 58 C130 36 174 16 152 -8 C144 -18 148 -28 154 -36',
  'M190 60 C166 36 212 12 190 -14 C180 -26 186 -38 194 -48',
  'M228 60 C208 42 246 24 228 2 C220 -8 224 -16 229 -22',
];

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

interface Props {
  /** Today's XP: the glass is full at GLASS_XP, the day's review and one lesson. */
  xp: number;
  /** XP before a finish: the glass pours from here up to `xp` after `delay` ms (design note: 1200 ms, out). */
  from?: number;
  delay?: number;
  /** A sugar cube falls in, splashes and dissolves (the glass just filled). */
  drop?: boolean;
  /** The falling cube is a golden one. */
  golden?: boolean;
  /** For the label: glasses of tea so far and sugar cubes. */
  glasses?: number;
  cubes?: number;
  size?: number;
}

/**
 * An Egyptian tea glass on a saucer that fills with the day's tea. Once full, mint and steam
 * appear; a cube can fall in. One thing moves at a time: the steam waits for the tea and the
 * cube, rises for a few breaths, then rests as faint still wisps.
 */
export function TeaGlass({ xp, from, delay = 450, drop = false, golden = false, glasses = 0, cubes = 0, size = 104 }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const shown = useArrive(from ?? xp, xp, delay);
  const full = xp >= GLASS_XP;
  const y = surfaceY(glassLevel(shown));
  const label =
    `Today's glass: ${Math.min(xp, GLASS_XP)} of ${GLASS_XP} XP${full ? ', full, with mint' : ''}` +
    (glasses > 0 ? `. ${glassesOfTea(glasses)} so far` : '') +
    (cubes > 0 ? `. ${plural(cubes, 'sugar cube')}` : '');
  const falling = drop && !isCalm();
  const pours = from !== undefined && from !== xp;
  const wait = drop ? SPLASH_OVER : pours ? delay + POUR : 300;

  return (
    <svg
      class="tea-glass"
      style={{ '--steam-wait': `${wait}ms` }}
      viewBox="0 0 400 400"
      width={size}
      height={size}
      role="img"
      aria-label={label}
      overflow="visible"
    >
      <defs>
        <clipPath id={`g${uid}`}>
          <path d={GLASS} />
        </clipPath>
        <linearGradient id={`t${uid}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" class="tea-top" />
          <stop offset="1" class="tea-bottom" />
        </linearGradient>
        <linearGradient id={`s${uid}`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="62" y2="-50">
          <stop offset="0" class="steam-stop" stop-opacity="0" />
          <stop offset="0.3" class="steam-stop" stop-opacity="1" />
          <stop offset="1" class="steam-stop" stop-opacity="0" />
        </linearGradient>
      </defs>
      <ellipse class="saucer" cx="200" cy="350" rx="120" ry="18" />
      <ellipse class="saucer-in" cx="200" cy="346" rx="96" ry="11" />
      <path class="glass-body" d={GLASS} />
      <g clip-path={`url(#g${uid})`}>
        <g class={`tea-level${pours ? ' poured' : ''}`} style={{ transform: `translateY(${y}px)` }}>
          <rect x="60" y="0" width="280" height="400" fill={`url(#t${uid})`} />
          <ellipse class="tea-surface" cx="200" cy="0" rx="150" ry="9" />
          {falling && <ellipse class="splash" cx="200" cy="0" rx="34" ry="6" />}
        </g>
        {falling && <rect class={golden ? 'cube-dissolve gold' : 'cube-dissolve'} x="186" y="306" width="28" height="24" rx="5" />}
      </g>
      {falling && (
        <g class={golden ? 'cube-fall gold' : 'cube-fall'} style={{ '--land': `${surfaceY(glassLevel(xp)) - 40}px` }}>
          <rect x="180" y="0" width="40" height="36" rx="7" class="cube-face" />
        </g>
      )}
      <path class="glass-rim" d={GLASS} />
      <path class="glass-shine" d="M132 92 L150 300" />
      <path class="glass-lip" d="M104 70 L296 70" />
      {full && (
        <g class="tea-mint">
          <path class="mint-stem" d="M250 150 Q262 90 286 40" />
          <ellipse class="mint-leaf" cx="270" cy="62" rx="22" ry="11" transform="rotate(-40 270 62)" />
          <ellipse class="mint-leaf dark" cx="296" cy="44" rx="20" ry="10" transform="rotate(30 296 44)" />
          <ellipse class="mint-leaf" cx="262" cy="96" rx="18" ry="9" transform="rotate(-20 262 96)" />
        </g>
      )}
      {full && (
        <g class="tea-steam">
          {WISPS.map((d) => (
            <path key={d} d={d} stroke={`url(#s${uid})`} />
          ))}
        </g>
      )}
    </svg>
  );
}

/** A small glass of tea, for the count of glasses. */
export const GlassIcon = ({ size = 24 }: { size?: number }) => (
  <svg class="glass-icon" viewBox="90 50 220 310" width={size} height={size} aria-hidden="true">
    <path class="glass-icon-tea" d="M116 130 L284 130 L262 322 Q260 336 246 336 L154 336 Q140 336 138 322 Z" />
    <path class="glass-icon-rim" d={GLASS} />
  </svg>
);

/** Sugar cubes for the cube count (Figma layer streak/sugar-cubes): up to five drawn, the last `golden` of them gold. */
export function SugarCubes({ count = 3, golden = 0, size = 28 }: { count?: number; golden?: number; size?: number }) {
  const at = [
    [60, 110],
    [104, 110],
    [82, 74],
    [126, 74],
    [148, 110],
  ].slice(0, Math.max(1, Math.min(5, count)));
  return (
    <svg class="sugar-cubes" viewBox="0 0 200 180" width={size} height={Math.round(size * 0.9)} aria-hidden="true">
      {at.map(([x, y], i) => (
        <g key={i} class={i >= at.length - golden ? 'sugar-cube gold' : 'sugar-cube'}>
          <path class="cube-top" d={`M${x} ${y} l20 -10 l20 10 l0 30 l-20 10 l-20 -10 Z`} />
          <path class="cube-side" d={`M${x + 20} ${y + 10} l20 -10 l0 30 l-20 10 Z`} />
          <path class="cube-edge" d={`M${x} ${y} l20 10 l20 -10 M${x + 20} ${y + 10} l0 30`} />
        </g>
      ))}
    </svg>
  );
}
