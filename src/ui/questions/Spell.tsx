import { useEffect, useRef, useState } from 'preact/hooks';
import { play } from '../../audio/player';
import { LETTER_PAIRS, plainEnglish, type SpellQ } from '../../practice/spelling';
import { joins } from '../../practice/typing';
import { Avatar } from '../Avatar';
import { useApp } from '../ctx';
import { AnswerOption, MainButton, PlayButton, SpeedSwitch, useSpeed } from '../kit';

interface Props {
  q: SpellQ;
  answered: boolean;
  onAnswer: (correct: boolean) => void;
}

/**
 * Spelling practice. Letters and vowels are heard; messages are read with no sound. The English letters wait
 * for the answer, because they give the spelling away.
 */
export function Spell({ q, answered, onAnswer }: Props) {
  const { content } = useApp();
  const [speed, setSpeed] = useSpeed();
  const [picked, setPicked] = useState<number | null>(null);
  const options = useRef<HTMLDivElement>(null);
  const heard = q.task === 'letter' || q.task === 'long';
  const name = q.who ? content.cast[q.who].name : '';

  useEffect(() => {
    if (heard) void play(q.clip, speed);
  }, [q]);

  useEffect(() => {
    if (answered) options.current?.querySelector('.option.wrong, .option.right')?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [answered]);

  const ask = {
    letter: 'Which letter is missing?',
    long: 'Which spelling is right?',
    who: `You text ${name}. How do you say it?`,
    read: `${name} texts you. What does it mean?`,
    rule: q.ask,
  }[q.task];

  const state = (i: number) => {
    if (!answered) return undefined;
    if (i === q.answer) return 'right';
    return i === picked ? 'wrong' : 'dim';
  };

  return (
    <section class={`q spell spell-${q.task}`}>
      <h2 class="q-ask">
        <WithLetters text={ask ?? ''} />
      </h2>
      <div class="q-prompt">
        {heard ? (
          <div class="card prompt-card spell-card">
            {q.task === 'letter' && <GapWord word={q.word!} gap={q.gap!} filled={answered} />}
            {q.gloss && <p class="spell-gloss">{q.gloss}</p>}
            <div class="listen-hero">
              <PlayButton clip={q.clip} speed={speed} size="big" />
              <SpeedSwitch value={speed} onChange={setSpeed} />
            </div>
          </div>
        ) : q.task === 'rule' ? (
          q.word && (
            <div class="card prompt-card spell-card">
              <p class="ar spell-word" lang="ar" dir="rtl">
                {q.word}
              </p>
            </div>
          )
        ) : (
          <div class={q.task === 'who' ? 'bubble me' : 'bubble'}>
            {q.task === 'read' && <Avatar id={q.who!} name={name} />}
            <div class="bubble-body">
              <p class="speaker">{q.task === 'who' ? `To ${name}` : name}</p>
              <p class="ar spell-text" lang="ar" dir="rtl">
                {q.text}
              </p>
              {q.task === 'who' && <p class="line-en">{plainEnglish(q.shown.en)}</p>}
            </div>
          </div>
        )}
      </div>
      <div class="options" role="group" aria-label="Choices" ref={options}>
        {q.options.map((o, i) => (
          <AnswerOption key={o} selected={picked === i} state={state(i)} disabled={answered} onClick={() => setPicked(i)}>
            {heard || ARABIC_ONLY.test(o) ? (
              <span class="ar" lang="ar" dir="rtl">
                {o}
              </span>
            ) : (
              <WithLetters text={o} />
            )}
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

const ARABIC_ONLY = /^[\u0600-\u06ff\s]+$/;
const ZWJ = '\u200d';

/** The word with one letter left out. Its neighbours look the same whichever of the two letters is missing. */
function GapWord({ word, gap, filled }: { word: string; gap: number; filled: boolean }) {
  const letters = [...word];
  if (filled) {
    return (
      <p class="ar spell-word" lang="ar" dir="rtl">
        {word}
      </p>
    );
  }
  const pair = LETTER_PAIRS.find((p) => p.letters.includes(letters[gap]))?.letters ?? [letters[gap]];
  const before = letters.slice(0, gap).join('');
  const after = letters.slice(gap + 1).join('');
  const joinsBefore = gap > 0 && pair.every((l) => joins(letters[gap - 1], l));
  const joinsAfter = after !== '' && pair.every((l) => joins(l, letters[gap + 1]));
  return (
    <p class="ar spell-word" lang="ar" dir="rtl" aria-label="The word, with a letter missing">
      {before + (joinsBefore ? ZWJ : '')}
      <span class="gap" />
      {(joinsAfter ? ZWJ : '') + after}
    </p>
  );
}

/** English with Arabic letters or words in it, each word kept from turning the sentence around. */
export function WithLetters({ text }: { text: string }) {
  return (
    <>
      {text.split(/([\u0600-\u06ff]+)/).map((part, i) =>
        i % 2 ? (
          <bdi key={i} class="pen-letter" lang="ar">
            {part}
          </bdi>
        ) : (
          part
        ),
      )}
    </>
  );
}
