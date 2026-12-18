import { useEffect, useRef, useState } from 'preact/hooks';
import { phraseClip } from '../../audio/clips';
import { play } from '../../audio/player';
import type { Phrase } from '../../content/types';
import type { Q } from '../../practice/questions';
import { Arabic } from '../Arabic';
import { withoutAudience } from '../audience';
import { useApp } from '../ctx';
import { AnswerOption, EyeOff, MainButton, PlayButton, SpeedSwitch, useSpeed } from '../kit';

export type ChoiceQ = Extract<Q, { kind: 'listen' | 'read' | 'toArabic' | 'whoTo' | 'reply' }>;

interface Props {
  q: ChoiceQ;
  answered: boolean;
  onAnswer: (correct: boolean) => void;
}

const AUDIENCE = { f: 'a woman', m: 'a man', pl: 'a group' } as const;

/** Listen, read, say it in Arabic, who are you talking to, and your reply. */
export function Choice({ q, answered, onAnswer }: Props) {
  const { content, progress } = useApp();
  const { helper } = progress.settings;
  const [speed, setSpeed] = useSpeed();
  const [picked, setPicked] = useState<number | null>(null);
  const options = useRef<HTMLDivElement>(null);
  const audioId = q.kind === 'listen' ? q.phraseId : q.kind === 'reply' ? q.promptId : null;

  useEffect(() => {
    if (audioId) void play(phraseClip(audioId), speed);
  }, [q]);

  // Keep her pick and the right answer in view above the feedback panel.
  useEffect(() => {
    if (answered) options.current?.querySelector('.option.wrong, .option.right')?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [answered]);

  const player = audioId && (
    <div class="listen-hero">
      <PlayButton clip={phraseClip(audioId)} speed={speed} size={q.kind === 'listen' ? 'huge' : 'big'} />
      <SpeedSwitch value={speed} onChange={setSpeed} />
      {q.kind === 'listen' && !answered && (
        <p class="hidden-ar">
          <EyeOff aria-hidden="true" />
          Arabic shows after you answer
        </p>
      )}
    </div>
  );

  let ask: string;
  let prompt = null;
  switch (q.kind) {
    case 'listen':
      ask = 'What did you hear?';
      prompt = player;
      break;
    case 'read': {
      const p = content.phrases[q.phraseId];
      ask = 'What does this mean?';
      prompt = (
        <div class="card prompt-card">
          <Arabic key={p.id} text={p.ar} tr={p.tr} unit={p.unit} big />
        </div>
      );
      break;
    }
    case 'toArabic':
      ask = 'How do you say this?';
      prompt = <p class="card prompt-card en big">{content.phrases[q.phraseId].en}</p>;
      break;
    case 'whoTo': {
      const answer = content.phrases[q.options[q.answer]];
      ask = `You're talking to ${q.target.label} (${AUDIENCE[q.target.audience]}).`;
      prompt = <p class="card prompt-card en big">Say “{withoutAudience(answer.en)}”</p>;
      break;
    }
    case 'reply': {
      const p = content.phrases[q.promptId];
      const who = p.by !== 'me' ? content.cast[p.by]?.name : null;
      ask = "What's the best reply?";
      prompt = (
        <div class="card prompt-card">
          <p class="who">{who ? `${who} says:` : 'Someone says:'}</p>
          <Arabic key={p.id} text={p.ar} tr={p.tr} unit={p.unit} big />
          {player}
        </div>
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

  const state = (i: number) => {
    if (!answered) return undefined;
    if (i === q.answer) return 'right';
    return i === picked ? 'wrong' : 'dim';
  };

  return (
    <section class="q">
      <h2 class="q-ask">{ask}</h2>
      <div class="q-prompt">{prompt}</div>
      <div class="options" role="group" aria-label="Choices" ref={options}>
        {q.options.map((o, i) => (
          <AnswerOption key={o} selected={picked === i} state={state(i)} disabled={answered} onClick={() => setPicked(i)}>
            {q.kind === 'listen' || q.kind === 'read' ? o : arabicOption(content.phrases[o])}
          </AnswerOption>
        ))}
      </div>
      {!answered && (
        <div class="bottom-bar">
          <MainButton label="Check" disabled={picked === null} onClick={() => onAnswer(picked === q.answer)} />
        </div>
      )}
    </section>
  );
}
