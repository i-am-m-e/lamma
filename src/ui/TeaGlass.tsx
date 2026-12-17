import { useEffect, useState } from 'preact/hooks';
import { GLASS_XP, GOAL_XP } from '../domain/streak';

const TOP = 8;
const BOTTOM = 56;
const GLASS = 'M6 6 L42 6 L37 58 Q36 60 34 60 L14 60 Q12 60 11 58 Z';

/** How far the tea sits below the brim, in the glass's own units. */
const emptyPart = (xp: number) => (BOTTOM - TOP) * (1 - Math.min(Math.max(xp, 0) / GLASS_XP, 1));

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

interface Props {
  xpToday: number;
  streak: number;
  /** Sugar cubes beside the glass: days this week that met the goal (design 6.10). */
  cubes?: number;
  /** A sprig of mint, for good, once she has a 7-day streak. */
  mint?: boolean;
  /** XP before a finish: the glass pours from here up to xpToday. */
  from?: number;
  /** A sugar cube drops in: this finish first met today's goal. */
  drop?: boolean;
}

/**
 * An Egyptian tea glass that fills toward 40 XP, marked halfway where the streak is safe, with the
 * streak, the week's sugar cubes and (after the first week) mint. Steam rises once the streak is safe.
 * The fill moves smoothly; all motion is off under reduced motion (styles.css).
 */
export function TeaGlass({ xpToday, streak, cubes = 0, mint = false, from, drop = false }: Props) {
  const [shown, setShown] = useState(from ?? xpToday);
  useEffect(() => {
    if (shown === xpToday) return;
    const id = setTimeout(() => setShown(xpToday), 50);
    return () => clearTimeout(id);
  }, [xpToday]);

  const safe = xpToday >= GOAL_XP;
  const state = xpToday >= GLASS_XP ? 'the glass is full' : safe ? 'the streak is safe' : `${GOAL_XP - xpToday} more keeps the streak`;
  const label =
    `Today: ${Math.min(xpToday, GLASS_XP)} of ${GLASS_XP} XP; ${state}. Streak: ${plural(streak, 'day')}` +
    (cubes > 0 ? `. ${plural(cubes, 'sugar cube')} this week` : '') +
    (mint ? '. Mint in the glass' : '');
  const mark = BOTTOM - ((BOTTOM - TOP) * GOAL_XP) / GLASS_XP;
  const level = TOP + emptyPart(xpToday);

  return (
    <div class="tea" role="img" aria-label={label}>
      <svg viewBox="0 0 48 64" width="36" height="48" overflow="visible" aria-hidden="true">
        <defs>
          <clipPath id="glass">
            <path d={GLASS} />
          </clipPath>
        </defs>
        {safe && (
          <g class="steam">
            <path class="tea-steam" d="M17 2 q-3 -4 0 -8 q3 -4 0 -8" />
            <path class="tea-steam" d="M24 0 q-3 -4 0 -8 q3 -4 0 -8" />
            <path class="tea-steam" d="M31 2 q-3 -4 0 -8 q3 -4 0 -8" />
          </g>
        )}
        <g clip-path="url(#glass)">
          <rect x="0" y={TOP} width="48" height={64 - TOP} class="tea-fill" style={{ transform: `translateY(${emptyPart(shown)}px)` }} />
        </g>
        {mint && (
          <g class="tea-mint">
            <path class="mint-stem" d="M30 34 L35 -1" />
            <ellipse cx="38" cy="-2" rx="5" ry="2.6" transform="rotate(-35 38 -2)" />
            <ellipse cx="32" cy="2" rx="4.5" ry="2.4" transform="rotate(30 32 2)" />
            <ellipse cx="38" cy="6" rx="4" ry="2.2" transform="rotate(-20 38 6)" />
          </g>
        )}
        {drop && <rect class="cube-drop" x="20" y="-16" width="8" height="8" rx="1.5" style={{ '--drop': `${level + 12}px` }} />}
        <path d={GLASS} class="tea-glass" />
        <path d="M8 22 L40 22" class="tea-band" />
        <path d={`M10 ${mark} L38 ${mark}`} class={safe ? 'tea-mark safe' : 'tea-mark'} />
      </svg>
      {cubes > 0 && (
        <span class="cubes" aria-hidden="true">
          {Array.from({ length: Math.min(cubes, 7) }, (_, i) => (
            <i key={i} class="cube" />
          ))}
        </span>
      )}
      <span class="tea-streak">{streak}</span>
    </div>
  );
}
