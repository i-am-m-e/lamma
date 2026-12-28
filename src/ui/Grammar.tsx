import { useState } from 'preact/hooks';
import { phraseClip } from '../audio/clips';
import type { GrammarTopic } from '../content/types';
import { plainEnglish, type SpellQ } from '../practice/spelling';
import { buildGrammar } from '../practice/grammar';
import { mulberry32 } from '../practice/rng';
import { useApp } from './ctx';
import { Check, ChevronRight, LeaveSheet, MainButton, PlayButton, SecondButton } from './kit';
import { Practice, type PracticeResult } from './Practice';
import { WithLetters } from './questions/Spell';
import { TabBar } from './TabBar';

const doneKey = (id: string) => `grammar:${id}`;

/** How Arabic works (`#/grammar`): short reads with phrases to hear, then a few questions. No XP, no reviews. */
export function GrammarScreen({ topic: id, seed }: { topic?: string; seed?: number }) {
  const { content } = useApp();
  const topic = content.grammar.find((t) => t.id === id);
  return topic ? <Topic key={topic.id} topic={topic} seed={seed} /> : <Menu />;
}

function Menu() {
  const { content, progress } = useApp();
  return (
    <>
      <main class="screen with-tabs spelling">
        <a class="back" href="#/lessons">
          ← Lessons
        </a>
        <h1>How Arabic works</h1>
        <p class="lead">Short reads on why words look and sound the way they do.</p>
        <ul class="rows">
          {content.grammar.map((t) => (
            <li key={t.id}>
              <a class="row" href={`#/grammar/${t.id}`}>
                <span class="row-mark ar" lang="ar" aria-hidden="true">
                  {t.mark}
                </span>
                <span class="row-text">
                  <strong>{t.title}</strong>
                  <small>
                    <WithLetters text={t.about} />
                  </small>
                </span>
                {progress.seen[doneKey(t.id)] ? <Check class="row-go" aria-label="Done" /> : <ChevronRight class="row-go" aria-hidden="true" />}
              </a>
            </li>
          ))}
        </ul>
      </main>
      <TabBar current="lessons" />
    </>
  );
}

function Topic({ topic, seed }: { topic: GrammarTopic; seed?: number }) {
  const { content, update } = useApp();
  const [base] = useState(() => seed ?? Date.now());
  const [round, setRound] = useState<{ n: number; questions: SpellQ[] } | null>(null);
  const [right, setRight] = useState<number | null>(null);
  const [asking, setAsking] = useState(false);

  function start() {
    const n = round ? round.n + 1 : 0;
    setRound({ n, questions: buildGrammar(topic, content, mulberry32(base + n)) });
    setRight(null);
    window.scrollTo(0, 0);
  }

  function finish(r: PracticeResult) {
    update((p) => ({ ...p, seen: { ...p.seen, [doneKey(topic.id)]: true } }));
    setRight(round!.questions.filter((q) => r.firstTry[q.clip]).length);
    window.scrollTo(0, 0);
  }

  function read() {
    setRound(null);
    setRight(null);
    setAsking(false);
    window.scrollTo(0, 0);
  }

  if (round && right !== null) {
    return (
      <main class="screen spelling spell-done">
        <p class="label">{topic.title}</p>
        <h1>
          {right} of {round.questions.length} right first try
        </h1>
        <p class="lead">{right === round.questions.length ? 'Mabrook! Not one miss.' : 'Read it again whenever you like. It sinks in as you hear it.'}</p>
        <div class="summary-actions">
          <MainButton label="More topics" href="#/grammar" />
          <SecondButton label="Go again" onClick={start} />
          <SecondButton label="Read it again" onClick={read} />
        </div>
      </main>
    );
  }

  if (round) {
    return (
      <main class="screen lesson">
        <Practice key={round.n} questions={round.questions} onFinish={finish} onQuit={() => setAsking(true)} />
        {asking && <LeaveSheet what="round" body="This round won't be saved." onStay={() => setAsking(false)} onLeave={read} />}
      </main>
    );
  }

  return (
    <>
      <main class="screen with-tabs spelling grammar">
        <a class="back" href="#/grammar">
          ← How Arabic works
        </a>
        <h1>{topic.title}</h1>
        <p class="lead">
          <WithLetters text={topic.lead} />
        </p>
        {topic.sections.map((s) => (
          <section key={s.title} class="card grammar-rule">
            <h2>
              <WithLetters text={s.title} />
            </h2>
            <p>
              <WithLetters text={s.text} />
            </p>
            {s.letters && (
              <p class="ar grammar-letters" lang="ar" dir="rtl">
                {s.letters}
              </p>
            )}
            <ul>
              {s.examples.map((id) => {
                const p = content.phrases[id];
                return (
                  p && (
                    <li key={id}>
                      <span class="fb-text">
                        <span class="ar" lang="ar" dir="rtl">
                          {p.ar}
                        </span>
                        <small>
                          <b>{p.tr}</b> · {plainEnglish(p.en)}
                        </small>
                      </span>
                      <PlayButton clip={phraseClip(id)} size="small" label={`Play ${p.tr}`} />
                    </li>
                  )
                );
              })}
            </ul>
          </section>
        ))}
        <MainButton label={`Try ${topic.questions.length} quick questions`} onClick={start} />
      </main>
      <TabBar current="lessons" />
    </>
  );
}
