import { GOAL_XP } from '../domain/streak';

/** An Egyptian tea glass that fills toward today's goal, with the streak beside it. */
export function TeaGlass({ xpToday, streak }: { xpToday: number; streak: number }) {
  const fill = Math.min(xpToday / GOAL_XP, 1);
  const top = 8;
  const bottom = 56;
  const level = bottom - (bottom - top) * fill;
  const label = `Today: ${Math.min(xpToday, GOAL_XP)} of ${GOAL_XP} XP. Streak: ${streak} ${streak === 1 ? 'day' : 'days'}`;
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
      </svg>
      <span class="tea-streak">{streak}</span>
    </div>
  );
}
