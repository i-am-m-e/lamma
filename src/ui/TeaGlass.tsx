import { GLASS_XP, GOAL_XP } from '../domain/streak';

/** An Egyptian tea glass that fills toward 40 XP, marked halfway where the streak is safe, with the streak beside it. */
export function TeaGlass({ xpToday, streak }: { xpToday: number; streak: number }) {
  const fill = Math.min(xpToday / GLASS_XP, 1);
  const top = 8;
  const bottom = 56;
  const level = bottom - (bottom - top) * fill;
  const shown = Math.min(xpToday, GLASS_XP);
  const state =
    xpToday >= GLASS_XP ? 'the glass is full' : xpToday >= GOAL_XP ? 'the streak is safe' : `${GOAL_XP - xpToday} more keeps the streak`;
  const label = `Today: ${shown} of ${GLASS_XP} XP; ${state}. Streak: ${streak} ${streak === 1 ? 'day' : 'days'}`;
  const mark = bottom - ((bottom - top) * GOAL_XP) / GLASS_XP;
  return (
    <div class="tea" role="img" aria-label={label}>
      <svg viewBox="0 0 48 64" width="36" height="48" aria-hidden="true">
        <defs>
          <clipPath id="glass">
            <path d="M6 6 L42 6 L37 58 Q36 60 34 60 L14 60 Q12 60 11 58 Z" />
          </clipPath>
        </defs>
        <g clip-path="url(#glass)">
          <rect x="0" y={level} width="48" height={64 - level} class="tea-fill" />
        </g>
        <path d="M6 6 L42 6 L37 58 Q36 60 34 60 L14 60 Q12 60 11 58 Z" class="tea-glass" />
        <path d="M8 22 L40 22" class="tea-band" />
        <path d={`M10 ${mark} L38 ${mark}`} class={xpToday >= GOAL_XP ? 'tea-mark safe' : 'tea-mark'} />
      </svg>
      <span class="tea-streak">{streak}</span>
    </div>
  );
}
