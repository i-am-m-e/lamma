import { useState } from 'preact/hooks';
import { mulberry32 } from '../practice/rng';
import { buildSpelling, hardest, scoreSpelling, SKILL_LETTERS, SPELL_KINDS, type SpellKind, type SpellQ } from '../practice/spelling';
import { useApp } from './ctx';
import { ChevronRight, LeaveSheet, MainButton, PlayButton, SecondButton } from './kit';
import { Practice, type PracticeResult } from './Practice';
import { TabBar } from './TabBar';

const ABOUT: Record<SpellKind, { mark: string; title: string; text: string }> = {
  letters: { mark: 'ص', title: 'Which letter?', text: 'Letters that sound alike, like س and ص' },
  vowels: { mark: 'و', title: 'Long or short?', text: 'When to write ا و ي' },
  messages: { mark: '…', title: 'Family messages', text: 'Read texts the way people write them' },
};

/** Spelling (`#/spelling`): three short practices, apart from lessons, reviews and XP. */
export function SpellingScreen({ kind, seed }: { kind?: SpellKind; seed?: number }) {
  return kind ? <Round key={kind} kind={kind} seed={seed} /> : <Menu />;
}

function Menu() {
  const { progress } = useApp();
  return (
    <>
      <main class="screen with-tabs spelling">
        <a class="back" href="#/lessons">
          ← Lessons
        </a>
        <h1>Spelling</h1>
        <p class="lead">Ten quick questions at a time, with words from the lessons.</p>
        <ul class="rows">
          {SPELL_KINDS.map((k) => {
            const hard = hardest(k, progress.spelling).slice(0, 2);
            return (
              <li key={k}>
                <a class="row" href={`#/spelling/${k}`}>
                  <span class="row-mark ar" lang="ar" aria-hidden="true">
                    {ABOUT[k].mark}
                  </span>
                  <span class="row-text">
                    <strong>{ABOUT[k].title}</strong>
                    <small>{hard.length ? `Tricky for you: ${hard.map((s) => SKILL_LETTERS[s].join(' and ')).join(', ')}` : ABOUT[k].text}</small>
                  </span>
                  <ChevronRight class="row-go" aria-hidden="true" />
                </a>
              </li>
            );
          })}
          <li>
            <a class="row" href="#/chats">
              <span class="row-mark ar" lang="ar" aria-hidden="true">
                هه
              </span>
              <span class="row-text">
                <strong>Group chats</strong>
                <small>How people really type, jokes and all</small>
              </span>
              <ChevronRight class="row-go" aria-hidden="true" />
            </a>
          </li>
        </ul>
      </main>
      <TabBar current="lessons" />
    </>
  );
}

function Round({ kind, seed }: { kind: SpellKind; seed?: number }) {
  const { content, progress, update } = useApp();
  const [base] = useState(() => seed ?? Date.now());
  const [n, setN] = useState(0);
  const [questions, setQuestions] = useState(() => buildSpelling(kind, content, progress.spelling, mulberry32(base)));
  const [missed, setMissed] = useState<SpellQ[] | null>(null);
  const [asking, setAsking] = useState(false);

  function finish(r: PracticeResult) {
    update((p) => ({ ...p, spelling: scoreSpelling(p.spelling, questions, r.firstTry) }));
    setMissed(questions.filter((q) => r.firstTry[q.clip] === false));
    window.scrollTo(0, 0);
  }

  function again() {
    setQuestions(buildSpelling(kind, content, progress.spelling, mulberry32(base + n + 1)));
    setN(n + 1);
    setMissed(null);
    window.scrollTo(0, 0);
  }

  if (missed) {
    return (
      <main class="screen spelling spell-done">
        <p class="label">{ABOUT[kind].title}</p>
        <h1>
          {questions.length - missed.length} of {questions.length} right first try
        </h1>
        {missed.length > 0 ? (
          <>
            <h2>Worth another look</h2>
            <ul class="spell-missed" aria-label="Worth another look">
              {missed.map((q) => (
                <li key={q.clip} class="card">
                  <span class="fb-text">
                    <span class="ar" lang="ar" dir="rtl">
                      {q.word ?? q.text}
                    </span>
                    <small>{q.word ? q.gloss : `${q.shown.tr} · ${q.shown.en}`}</small>
                  </span>
                  <PlayButton clip={q.clip} size="small" label={`Play ${q.shown.tr}`} />
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p class="lead">Mabrook! Not one miss.</p>
        )}
        <div class="summary-actions">
          <MainButton label="Go again" onClick={again} />
          <SecondButton label="Back to Spelling" href="#/spelling" />
        </div>
      </main>
    );
  }

  return (
    <main class="screen lesson">
      <Practice key={n} questions={questions} onFinish={finish} onQuit={() => setAsking(true)} />
      {asking && (
        <LeaveSheet
          what="round"
          body="This round won't be saved."
          onStay={() => setAsking(false)}
          onLeave={() => {
            location.hash = '#/spelling';
          }}
        />
      )}
    </main>
  );
}
