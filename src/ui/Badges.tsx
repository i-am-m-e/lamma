import { badgeList } from '../domain/badges';
import { badgePrize } from '../domain/prizes';
import { artUrl, MasriLine } from './Prizes';
import { useApp } from './ctx';
import { Sparkles } from './kit';

/** The achievements she just earned, on a summary or between review rounds. */
export function NewBadges({ ids }: { ids: string[] }) {
  const { content } = useApp();
  const shown = badgeList(content).filter((b) => ids.includes(b.id));
  if (!shown.length) return null;
  return (
    <section class="new-badges" aria-label="New achievements">
      <ul>
        {shown.map((b) => {
          const prize = badgePrize(b.id);
          return (
            <li key={b.id} class={prize ? `prize-new ${prize.kind}` : undefined}>
              {prize ? <img src={artUrl(prize.id)} alt={prize.name} /> : <Sparkles aria-hidden="true" />}
              <span>
                <strong>{b.title}</strong>
                <small>{prize ? prize.name : b.how}</small>
                {prize && <MasriLine line={prize.line} />}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
