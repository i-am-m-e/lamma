import { badgeList } from '../domain/badges';
import { badgePrize } from '../domain/prizes';
import { artUrl, MasriLine } from './Prizes';
import { useApp } from './ctx';
import { Sparkles, X } from './kit';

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

const dayLabel = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

/** Every achievement: earned ones with their day, the rest with how to earn them. */
export function BadgesSheet({ onClose }: { onClose: () => void }) {
  const { content, progress } = useApp();
  return (
    <div class="sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet badges-sheet" role="dialog" aria-modal="true" aria-labelledby="badges-title">
        <div class="sheet-head">
          <h2 id="badges-title">Achievements</h2>
          <button type="button" class="icon-btn" aria-label="Close" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </div>
        <ul class="badge-list">
          {badgeList(content).map((b) => {
            const day = progress.badges[b.id];
            return (
              <li key={b.id} class={day ? 'earned' : 'locked'}>
                <Sparkles aria-hidden="true" />
                <span>
                  <strong>{b.title}</strong>
                  <small>{day ? `Earned ${dayLabel(day)}` : b.how}</small>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
