import { phraseClip } from '../audio/clips';
import { isTricky, stageOf } from '../domain/srs';
import { useApp } from './ctx';
import { PlayButton } from './kit';
import { Pips } from './Pips';

/** My phrases (design 6.6): one unit's phrases by lesson, with how strong each is. Read-only. */
export function PhrasesScreen({ unit: n }: { unit: number }) {
  const { content, progress, today } = useApp();
  const unit = content.units.find((u) => u.n === n);
  const back = (
    <a class="back" href="#/">
      ← Home
    </a>
  );
  if (!unit) {
    return (
      <main class="screen phrases">
        {back}
        <p>Sorry, we couldn't find that unit.</p>
      </main>
    );
  }
  const all = Object.values(content.phrases).filter((p) => p.unit === n);
  const strong = all.filter((p) => stageOf(progress.cards[p.id]) >= 3).length;
  return (
    <main class="screen phrases">
      {back}
      <h1>
        Unit {unit.n} · {unit.title}
      </h1>
      <p class="phrases-sum">
        {strong}/{all.length} strong
      </p>
      {unit.lessons.map((l) => (
        <section key={l.id} class="phrase-group" aria-labelledby={`pl-${l.id}`}>
          <h2 id={`pl-${l.id}`} class="label">
            {l.title}
          </h2>
          <ul class="phrase-list">
            {l.phraseIds.map((id) => {
              const p = content.phrases[id];
              if (!p) return null;
              const card = progress.cards[id];
              return (
                <li key={id} class="phrase-row">
                  <PlayButton clip={phraseClip(id)} size="small" />
                  <span class="phrase-text">
                    <span class="ar" lang="ar" dir="rtl">
                      {p.ar}
                    </span>
                    <small>{p.en}</small>
                  </span>
                  {isTricky(card) && <span class="tricky-tag">Tricky</span>}
                  <Pips n={stageOf(card)} dim={!!card && card.due <= today} />
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </main>
  );
}
