import { useState } from 'preact/hooks';
import { checkBuild, type Q } from '../../practice/questions';
import { useApp } from '../ctx';

interface Props {
  q: Extract<Q, { kind: 'build' }>;
  answered: boolean;
  onAnswer: (correct: boolean) => void;
}

/** Tap Arabic word tiles in order. Both rows run right to left, like the sentence. */
export function Build({ q, answered, onAnswer }: Props) {
  const { content } = useApp();
  const [picked, setPicked] = useState<number[]>([]);
  const words = picked.map((i) => q.tiles[i]);

  return (
    <section class="q">
      <h2 class="q-ask">Build it in Arabic</h2>
      <p class="en big">{content.phrases[q.phraseId].en}</p>
      <div class="build-answer" role="group" aria-label="Your sentence" dir="rtl" lang="ar">
        {picked.map((tileIndex, k) => (
          <button
            type="button"
            key={tileIndex}
            class="tile ar"
            disabled={answered}
            onClick={() => setPicked(picked.filter((_, j) => j !== k))}
          >
            {q.tiles[tileIndex]}
          </button>
        ))}
      </div>
      <div class="build-bank" role="group" aria-label="Word tiles" dir="rtl" lang="ar">
        {q.tiles.map((t, i) =>
          picked.includes(i) ? (
            <span key={i} class="tile ghost" aria-hidden="true">
              {t}
            </span>
          ) : (
            <button type="button" key={i} class="tile ar" disabled={answered} onClick={() => setPicked([...picked, i])}>
              {t}
            </button>
          ),
        )}
      </div>
      {!answered && (
        <div class="bottom-bar">
          <button type="button" class="btn primary check" disabled={picked.length === 0} onClick={() => onAnswer(checkBuild(q, words))}>
            Check
          </button>
        </div>
      )}
    </section>
  );
}
