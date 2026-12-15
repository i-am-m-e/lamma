import { useEffect, useState } from 'preact/hooks';
import { phraseClip } from '../../audio/clips';
import { play } from '../../audio/player';
import type { Phrase } from '../../content/types';
import type { Q } from '../../practice/questions';
import { Arabic } from '../Arabic';
import { withoutAudience } from '../audience';
import { useApp } from '../ctx';

export type ChoiceQ = Extract<Q, { kind: 'listen' | 'read' | 'toArabic' | 'whoTo' | 'reply' }>;

interface Props {
  q: ChoiceQ;
  answered: boolean;
  onAnswer: (correct: boolean) => void;
}

/** Listen, read, say it in Arabic, who are you talking to, and your reply. */
export function Choice({ q, answered, onAnswer }: Props) {
  const { content, progress } = useApp();
  const { speed, helper } = progress.settings;
  const [picked, setPicked] = useState<number | null>(null);
  const audioId = q.kind === 'listen' ? q.phraseId : q.kind === 'reply' ? q.promptId : null;

  useEffect(() => {
    if (audioId) void play(phraseClip(audioId), speed);
  }, [q]);

  const replay = audioId && (
    <div class="replay">
      <button type="button" class="round big-play" aria-label="Play" onClick={() => void play(phraseClip(audioId), speed)}>
        ▶
      </button>
      <button type="button" class="round slow" aria-label="Play slowly" onClick={() => void play(phraseClip(audioId), 's')}>
        Slow
      </button>
    </div>
  );

  let ask: string;
  let prompt = null;
  switch (q.kind) {
    case 'listen':
      ask = 'What does this mean?';
      prompt = replay;
      break;
    case 'read': {
      const p = content.phrases[q.phraseId];
      ask = 'What does this mean?';
      prompt = <Arabic key={p.id} text={p.ar} tr={p.tr} big />;
      break;
    }
    case 'toArabic':
      ask = 'How do you say this?';
      prompt = <p class="en big">{content.phrases[q.phraseId].en}</p>;
      break;
    case 'whoTo': {
      const answer = content.phrases[q.options[q.answer]];
      ask = `You're talking to ${q.target.label}.`;
      prompt = <p class="en big">Say “{withoutAudience(answer.en)}”</p>;
      break;
    }
    case 'reply': {
      const p = content.phrases[q.promptId];
      const who = p.by !== 'me' ? content.cast[p.by]?.name : null;
      ask = "What's the best reply?";
      prompt = (
        <>
          <p class="who">{who ? `${who} says:` : 'Someone says:'}</p>
          <Arabic key={p.id} text={p.ar} tr={p.tr} big />
          {replay}
        </>
      );
      break;
    }
  }

  const arabicOption = (p: Phrase) => (
    <>
      <span class="ar" lang="ar" dir="rtl">
        {p.ar}
      </span>
      {helper === 'always' && <small class="tr">{p.tr}</small>}
    </>
  );

  const optionClass = (i: number) => {
    if (!answered) return picked === i ? 'option picked' : 'option';
    if (i === q.answer) return 'option right';
    return i === picked ? 'option wrong' : 'option';
  };

  return (
    <section class="q">
      <h2 class="q-ask">{ask}</h2>
      <div class="q-prompt">{prompt}</div>
      <div class="options" role="group" aria-label="Choices">
        {q.options.map((o, i) => (
          <button
            type="button"
            key={o}
            class={optionClass(i)}
            aria-pressed={picked === i}
            disabled={answered}
            onClick={() => setPicked(i)}
          >
            {q.kind === 'listen' || q.kind === 'read' ? o : arabicOption(content.phrases[o])}
          </button>
        ))}
      </div>
      {!answered && (
        <div class="bottom-bar">
          <button type="button" class="btn primary check" disabled={picked === null} onClick={() => onAnswer(picked === q.answer)}>
            Check
          </button>
        </div>
      )}
    </section>
  );
}
