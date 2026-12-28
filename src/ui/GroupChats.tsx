import { useState } from 'preact/hooks';
import type { GroupChat, GroupMessage, GroupQuestion } from '../content/types';
import { mulberry32, shuffle } from '../practice/rng';
import { Avatar } from './Avatar';
import { useApp } from './ctx';
import { AnswerOption, ChevronRight, MainButton, ReportFlag, SecondButton } from './kit';
import { praise } from './Practice';
import { chime } from './sfx';
import { TabBar } from './TabBar';

/** Group chats (`#/chats`): made-up family chats typed the way people really type. No sound, no XP, no score kept. */
export function GroupChatsScreen({ id, seed }: { id?: string; seed?: number }) {
  const { content } = useApp();
  const chat = content.groupChats.chats.find((c) => c.id === id);
  return chat ? <Chat key={chat.id} chat={chat} seed={seed} /> : <Menu />;
}

function Menu() {
  const { habits, chats } = useApp().content.groupChats;
  return (
    <>
      <main class="screen with-tabs group-chats">
        <a class="back" href="#/spelling">
          ← Spelling
        </a>
        <h1>Group chats</h1>
        <p class="lead">Read the family's messages the way people really type them: no vowel marks, loose spelling and plenty of teasing.</p>
        <ul class="rows">
          {chats.map((c) => (
            <li key={c.id}>
              <a class="row" href={`#/chats/${c.id}`}>
                <span class="row-text">
                  <strong>{c.title}</strong>
                  <small>{c.scene}</small>
                </span>
                <ChevronRight class="row-go" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
        <h2>How people type</h2>
        <ul class="habits">
          {habits.map((h) => (
            <li key={h.raw} class="card">
              <p class="habit-pair" dir="rtl" lang="ar">
                <b>{h.raw}</b>
                <span aria-hidden="true">=</span>
                <span>{h.ar}</span>
              </p>
              <p>{h.text}</p>
            </li>
          ))}
        </ul>
      </main>
      <TabBar current="lessons" />
    </>
  );
}

function Chat({ chat, seed }: { chat: GroupChat; seed?: number }) {
  const { content } = useApp();
  const { chats } = content.groupChats;
  const [asking, setAsking] = useState(false);
  const [right, setRight] = useState<number | null>(null);
  const total = chat.questions.length;
  const nextChat = chats[(chats.indexOf(chat) + 1) % chats.length];

  function finish(n: number) {
    setRight(n);
    window.scrollTo(0, 0);
  }

  if (right !== null) {
    return (
      <main class="screen group-chats">
        <p class="label">{chat.title}</p>
        <h1>
          {right} of {total} right
        </h1>
        <p class="lead">{right === total ? 'Mabrook! You got every joke.' : 'Read it once more and the rest will click.'}</p>
        <div class="summary-actions">
          <MainButton label="Next chat" href={`#/chats/${nextChat.id}`} />
          <SecondButton
            label="Read it again"
            onClick={() => {
              setRight(null);
              setAsking(false);
              window.scrollTo(0, 0);
            }}
          />
          <SecondButton label="All group chats" href="#/chats" />
        </div>
      </main>
    );
  }

  return (
    <main class="screen dialogue group-chats lesson">
      <div class="back-row">
        <a class="back" href="#/chats">
          ← Group chats
        </a>
        <ReportFlag />
      </div>
      <h1 class="chat-title">{chat.title}</h1>
      {asking ? (
        <Questions questions={chat.questions} seed={seed} onDone={finish} />
      ) : (
        <>
          <p class="lead">{chat.scene} Stuck on a message? Tap Help.</p>
          <ol class="chat" aria-label="Messages">
            {chat.messages.map((m, i) => (
              <Message key={i} m={m} name={content.cast[m.by]?.name ?? ''} />
            ))}
          </ol>
          <div class="bottom-bar">
            <MainButton
              label="Questions"
              onClick={() => {
                setAsking(true);
                window.scrollTo(0, 0);
              }}
            />
          </div>
        </>
      )}
    </main>
  );
}

function Message({ m, name }: { m: GroupMessage; name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <li class="bubble them">
      <Avatar id={m.by} name={name} />
      <div class="bubble-body">
        <p class="speaker">{name}</p>
        <p class="ar typed" lang="ar" dir="rtl">
          {m.raw}
        </p>
        <button type="button" class="msg-help" aria-expanded={open} aria-label={`Help with ${name}'s message: ${m.raw}`} onClick={() => setOpen(!open)}>
          {open ? 'Hide' : 'Help'}
        </button>
        {open && (
          <div class="msg-tidy">
            <p class="ar" lang="ar" dir="rtl">
              {m.ar}
            </p>
            <p class="tr">{m.tr}</p>
            <p>{m.en}</p>
            {m.note && <p class="msg-note">{m.note}</p>}
          </div>
        )}
      </div>
    </li>
  );
}

function Questions({ questions, seed, onDone }: { questions: GroupQuestion[]; seed?: number; onDone: (right: number) => void }) {
  const { progress } = useApp();
  const [options] = useState(() => {
    const rand = mulberry32(seed ?? Date.now());
    return questions.map((q) => shuffle(q.options, rand));
  });
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [right, setRight] = useState(0);
  const q = questions[i];
  const answer = q.options[0];
  const ok = picked === answer;
  const state = (o: string) => (!checked ? undefined : o === answer ? 'right' : o === picked ? 'wrong' : 'dim');

  function check() {
    if (checked) return;
    setChecked(true);
    if (ok) setRight(right + 1);
    chime(ok, progress.settings.sfx);
  }

  function next() {
    if (i + 1 >= questions.length) return onDone(right);
    setI(i + 1);
    setPicked(null);
    setChecked(false);
  }

  return (
    <section class="q">
      <p class="label">
        Question {i + 1} of {questions.length}
      </p>
      <h2 class="q-ask">{q.q}</h2>
      {q.about && (
        <p class="card ar msg-about" lang="ar" dir="rtl">
          {q.about}
        </p>
      )}
      <div class="options" role="group" aria-label="Choices">
        {options[i].map((o) => (
          <AnswerOption key={o} selected={picked === o} state={state(o)} disabled={checked} onClick={() => setPicked(o)}>
            {o}
          </AnswerOption>
        ))}
      </div>
      {checked ? (
        <div class={ok ? 'bottom-bar feedback ok' : 'bottom-bar feedback bad'} role="status">
          <p class="fb-head">{ok ? praise(i + 1) : 'Not quite.'}</p>
          <p class="fb-en">{q.why}</p>
          <MainButton label="Continue" onClick={next} />
        </div>
      ) : (
        <div class="bottom-bar">
          <MainButton label="Check" disabled={picked === null} onClick={check} />
        </div>
      )}
    </section>
  );
}
