import { useState } from 'preact/hooks';
import { checkBuild, type Q } from '../../practice/questions';
import { useApp } from '../ctx';
import { MainButton } from '../kit';

interface Props {
  q: Extract<Q, { kind: 'build' }>;
  answered: boolean;
  onAnswer: (correct: boolean) => void;
}

/** Tap Arabic word tiles in order. Both rows run right to left, like the sentence. */
export function Build({ q, answered, onAnswer }: Props) {
  const { content, progress } = useApp();
  const [picked, setPicked] = useState<number[]>([]);
  const words = picked.map((i) => q.tiles[i]);
  const latin = progress.settings.helper === 'always';
  const right = answered && checkBuild(q, words);
  // The Arabic is the tile's name; the Latin letters under it are a visual aid only.
  const face = (i: number) => (
    <>
      <span lang="ar">{q.tiles[i]}</span>
      {latin && q.tileTr[i] && (
        <small class="tr" dir="ltr" aria-hidden="true">
          {q.tileTr[i]}
        </small>
      )}
    </>
  );

  return (
    <section class="q">
      <h2 class="q-ask">Build it in Arabic</h2>
      <p class="en big">{content.phrases[q.phraseId].en}</p>
      <div class={right ? 'build-answer right' : 'build-answer'} role="group" aria-label="Your sentence" dir="rtl" lang="ar">
        {picked.map((tileIndex, k) => (
          <button
            type="button"
            key={tileIndex}
            class="tile ar"
            disabled={answered}
            onClick={() => setPicked(picked.filter((_, j) => j !== k))}
          >
            {face(tileIndex)}
          </button>
        ))}
      </div>
      <div class="build-bank" role="group" aria-label="Word tiles" dir="rtl" lang="ar">
        {q.tiles.map((t, i) =>
          picked.includes(i) ? (
            <span key={i} class="tile ghost" aria-hidden="true">
              {face(i)}
            </span>
          ) : (
            <button type="button" key={i} class="tile ar" disabled={answered} onClick={() => setPicked([...picked, i])}>
              {face(i)}
            </button>
          ),
        )}
      </div>
      {!answered && (
        <div class="bottom-bar">
          <MainButton label="Check" disabled={picked.length === 0} onClick={() => onAnswer(checkBuild(q, words))} />
        </div>
      )}
    </section>
  );
}
