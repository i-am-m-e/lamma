import { useEffect, useState } from 'preact/hooks';
import { RUN_BONUS, RUN_LENGTH } from '../domain/game';
import { GOAL_XP } from '../domain/streak';

interface Props {
  title: string;
  xp: { total: number; base: number; perfect: number; runs: number };
  baseLabel?: string;
  accuracy: number;
  bestRun: number;
  xpToday: number;
}

/** The end-of-session celebration: XP counting up, with the bonuses broken out. */
export function Summary({ title, xp, baseLabel = 'Lesson', accuracy, bestRun, xpToday }: Props) {
  const [shown, setShown] = useState(0);
  const runs = xp.runs / RUN_BONUS;

  useEffect(() => {
    if (matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setShown(xp.total);
      return;
    }
    const id = setInterval(() => {
      setShown((n) => {
        if (n >= xp.total) {
          clearInterval(id);
          return xp.total;
        }
        return n + 1;
      });
    }, 40);
    return () => clearInterval(id);
  }, [xp.total]);

  const goalMet = xpToday >= GOAL_XP;
  return (
    <main class="screen summary">
      <h1>{title}</h1>
      <p class="xp-big" aria-label={`${xp.total} XP`}>
        +{shown} XP
      </p>
      <ul class="xp-lines">
        <li>
          {baseLabel} <b>+{xp.base}</b>
        </li>
        {xp.perfect > 0 && (
          <li>
            Perfect lesson <b>+{xp.perfect}</b>
          </li>
        )}
        {xp.runs > 0 && (
          <li>
            {runs} {runs === 1 ? 'run' : 'runs'} of {RUN_LENGTH} in a row <b>+{xp.runs}</b>
          </li>
        )}
      </ul>
      <dl class="stats">
        <div>
          <dt>Accuracy</dt>
          <dd>{Math.round(accuracy * 100)}%</dd>
        </div>
        <div>
          <dt>Best run</dt>
          <dd>{bestRun}</dd>
        </div>
      </dl>
      <p class="goal">
        {goalMet ? "Today's tea glass is full." : `Today: ${xpToday} of ${GOAL_XP} XP`}
      </p>
      <a class="btn primary" href="#/">
        Home
      </a>
    </main>
  );
}
