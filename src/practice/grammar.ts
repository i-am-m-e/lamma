// "How Arabic works": the questions at the end of a topic.
import { phraseClipId } from '../content/load';
import type { Content, GrammarTopic } from '../content/types';
import { shuffle } from './rng';
import type { SpellQ } from './spelling';

/** A topic's questions, in order, with the choices shuffled (the first one written is the right one). */
export function buildGrammar(topic: GrammarTopic, c: Content, rand: () => number): SpellQ[] {
  return topic.questions.flatMap((q): SpellQ[] => {
    const p = c.phrases[q.phrase];
    if (!p) return [];
    const options = shuffle(q.options, rand);
    return [
      {
        kind: 'spell',
        task: 'rule',
        clip: phraseClipId(p.id),
        shown: { ar: p.ar, tr: p.tr, en: p.en },
        ask: q.ask,
        word: q.word,
        options,
        answer: options.indexOf(q.options[0]),
        why: q.why,
      },
    ];
  });
}
