import { useEffect, useRef, useState } from 'preact/hooks';
import { lineClip } from '../audio/clips';
import { playToEnd, stopAudio } from '../audio/player';
import { CHARACTER_IDS, type CharacterId, type Dialogue, type DialogueLine } from '../content/types';
import { awardBadges, earnedBadges } from '../domain/badges';
import { awardPlates, summaryPrizes, type SummaryPrizes } from '../domain/prizes';
import { addXp, type Progress } from '../domain/progress';
import { DIALOGUE_XP, streak } from '../domain/streak';
import { mulberry32, shuffle } from '../practice/rng';
import { Arabic } from './Arabic';
import { useApp } from './ctx';
import { AnswerOption, LeaveSheet, LessonHeader, MainButton, PlayButton } from './kit';
import { praise } from './Practice';
import { artUrl } from './Prizes';
import { chime } from './sfx';
import { Summary } from './Summary';

/** How long "… is typing" shows before a family line arrives. */
export const TYPING_MS = 900;

/** How long she has to read the scene before the first person starts typing. */
export const SCENE_MS = 2500;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Phase = 'chat' | 'questions' | 'done';

/** A unit's conversation as one chat: the family speaks, she replies, then a few questions. */
export function DialogueScreen({ unit, seed }: { unit: number; seed?: number }) {
  const { content, progress, update, now } = useApp();
  const dlg = content.units.find((u) => u.n === unit)?.dialogue;
  const [phase, setPhase] = useState<Phase>('chat');
  const [results, setResults] = useState<boolean[]>([]);
  const [rand] = useState(() => mulberry32(seed ?? Date.now()));
  const [step, setStep] = useState(0);
  const [asking, setAsking] = useState(false);
  const [xpToday, setXpToday] = useState(0);
  const [badges, setBadges] = useState<string[]>([]);
  const [prizes, setPrizes] = useState<{ p: SummaryPrizes; streak: number }>();

  useEffect(() => stopAudio, []);

  if (!dlg) {
    return (
      <main class="screen">
        <a class="back" href="#/">
          ← Home
        </a>
        <p>Sorry, we couldn't find that conversation.</p>
      </main>
    );
  }

  const record = (ok: boolean) => setResults((r) => [...r, ok]);

  function finish() {
    stopAudio();
    const day = now();
    const saved = (p: Progress) => addXp({ ...p, dialoguesDone: { ...p.dialoguesDone, [dlg!.id]: day } }, DIALOGUE_XP, day);
    const after = saved(progress);
    const fresh = earnedBadges(content, after, day);
    setBadges(fresh);
    setPrizes({ p: summaryPrizes(content, progress, after, day, fresh), streak: streak(after.xpByDay, day).count });
    update((p: Progress) => awardPlates(content, awardBadges(content, saved(p), day).p, day));
    setXpToday((progress.xpByDay[day] ?? 0) + DIALOGUE_XP);
    setPhase('done');
  }

  if (phase === 'done') {
    const right = results.filter(Boolean).length;
    let run = 0;
    let bestRun = 0;
    for (const ok of results) bestRun = Math.max(bestRun, (run = ok ? run + 1 : 0));
    return (
      <Summary
        title="Conversation complete"
        baseLabel="Conversation"
        xp={{ total: DIALOGUE_XP, base: DIALOGUE_XP, perfect: 0, runs: 0 }}
        accuracy={results.length ? right / results.length : 1}
        bestRun={bestRun}
        xpToday={xpToday}
        badges={badges}
        prizes={prizes?.p}
        streak={prizes?.streak}
      />
    );
  }

  const leave = () => {
    stopAudio();
    location.hash = '#/';
  };

  return (
    <main class="screen dialogue lesson">
      <LessonHeader step={step} total={dlg.lines.length + dlg.questions.length} onQuit={() => (step === 0 ? leave() : setAsking(true))} />
      <p class="label">Chat</p>
      <h1 class="chat-title">{dlg.title}</h1>
      {phase === 'chat' && dlg.scene && <Scene dlg={dlg} text={dlg.scene} />}
      {phase === 'chat' && (
        <Chat
          dlg={dlg}
          rand={rand}
          onReply={record}
          onShown={setStep}
          onDone={() => (dlg.questions.length ? setPhase('questions') : finish())}
        />
      )}
      {phase === 'questions' && (
        <Questions dlg={dlg} onAnswer={record} onAsked={(n) => setStep(dlg.lines.length + n)} onDone={finish} />
      )}
      {asking && <LeaveSheet what="chat" onStay={() => setAsking(false)} onLeave={leave} />}
    </main>
  );
}

const TONES = 6;

/** The speaker's face, from public/art/face-<id>.webp. She has no picture, so hers would be an initial. */
function Avatar({ id, name }: { id: CharacterId; name: string }) {
  const tone = Math.max(0, CHARACTER_IDS.indexOf(id)) % TONES;
  return (
    <span class={`avatar tone-${tone}`} aria-hidden="true">
      {id === 'me' ? name.charAt(0) : <img src={artUrl(`face-${id}`)} alt="" width={36} height={36} />}
    </span>
  );
}

/** Where she is, and the faces of everyone who speaks in this chat. */
function Scene({ dlg, text }: { dlg: Dialogue; text: string }) {
  const { content } = useApp();
  const cast = [...new Set(dlg.lines.map((l) => l.speaker))].filter((id) => id !== 'me');
  return (
    <section class="scene" aria-label="The scene">
      <p>{text}</p>
      <ul class="scene-cast" aria-label="In this chat">
        {cast.map((id) => {
          const name = content.cast[id]?.name ?? '';
          return (
            <li key={id}>
              <Avatar id={id} name={name} />
              <span>{name}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Bubble({ dlg, line }: { dlg: Dialogue; line: DialogueLine }) {
  const { content } = useApp();
  const mine = line.speaker === 'me';
  const name = mine ? 'You' : (content.cast[line.speaker]?.name ?? '');
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, []);
  return (
    <li ref={ref} class={`bubble ${mine ? 'me' : 'them'}`}>
      {!mine && <Avatar id={line.speaker} name={name} />}
      <div class="bubble-body">
        <p class="speaker">{name}</p>
        <Arabic text={line.ar} tr={line.tr} unit={dlg.unit} />
        <p class="line-en">{line.en}</p>
      </div>
      <PlayButton clip={lineClip(dlg.id, line.id)} size="small" />
    </li>
  );
}

function Typing({ who }: { who: CharacterId }) {
  const { content } = useApp();
  const name = content.cast[who]?.name ?? '';
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, []);
  return (
    <div ref={ref} class="bubble them typing" role="status" aria-label={`${name} is typing`}>
      <Avatar id={who} name={name} />
      <span class="dots" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
    </div>
  );
}

interface ChatProps {
  dlg: Dialogue;
  rand: () => number;
  /** Her reply, right first time or not. */
  onReply: (firstTry: boolean) => void;
  onShown: (lines: number) => void;
  onDone: () => void;
}

/**
 * Family lines arrive one at a time: "typing", then the line, which plays to its end.
 * At her line the reply choices wait at the bottom; a wrong pick stays marked until she finds the right one.
 */
function Chat({ dlg, rand, onReply, onShown, onDone }: ChatProps) {
  const { progress } = useApp();
  const { speed, helper, sfx } = progress.settings;
  const lines = dlg.lines;
  const [shown, setShown] = useState(0);
  const [typing, setTyping] = useState<CharacterId | null>(null);
  const [busy, setBusy] = useState(true);
  const [wrong, setWrong] = useState<string[]>([]);
  const [turn, setTurn] = useState(0);
  // Refs, not state, so two quick taps can't both act before a render.
  const at = useRef(0);
  const locked = useRef(true);
  const missed = useRef(false);
  const list = useRef<HTMLOListElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [options] = useState(() =>
    lines.map((l) => (l.speaker === 'me' ? shuffle([{ ar: l.ar, tr: l.tr }, ...(l.wrong ?? [])], rand) : [])),
  );

  const reveal = (n: number) => {
    at.current = n;
    setShown(n);
    onShown(n);
  };

  useEffect(() => {
    let alive = true;
    locked.current = true;
    setBusy(true);
    void (async () => {
      if (turn === 0 && dlg.scene) await sleep(SCENE_MS);
      // Her line, just picked, is heard before the family answers.
      if (turn > 0) await playToEnd(lineClip(dlg.id, lines[at.current - 1].id), speed);
      while (alive && at.current < lines.length && lines[at.current].speaker !== 'me') {
        const line = lines[at.current];
        setTyping(line.speaker);
        await sleep(TYPING_MS);
        if (!alive) return;
        setTyping(null);
        reveal(at.current + 1);
        await playToEnd(lineClip(dlg.id, line.id), speed);
      }
      if (!alive) return;
      locked.current = false;
      setBusy(false);
    })();
    return () => {
      alive = false;
    };
  }, [turn]);

  function choose(ar: string) {
    const line = lines[at.current];
    if (locked.current || !line || line.speaker !== 'me') return;
    if (ar !== line.ar) {
      missed.current = true;
      chime(false, sfx);
      setWrong((w) => (w.includes(ar) ? w : [...w, ar]));
      return;
    }
    locked.current = true;
    chime(true, sfx);
    onReply(!missed.current);
    missed.current = false;
    setWrong([]);
    reveal(at.current + 1);
    setTurn((t) => t + 1);
  }

  const herLine = !busy && lines[shown]?.speaker === 'me';
  const ended = !busy && shown >= lines.length;

  // The reply panel is pinned over the bottom of the chat. The screen leaves room below the chat for
  // it, and the line she is answering is brought up above it (see --reply-h in styles.css).
  useEffect(() => {
    if (!herLine || !list.current) return;
    list.current.closest('main')?.style.setProperty('--reply-h', `${bar.current?.offsetHeight ?? 0}px`);
    list.current.lastElementChild?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [herLine, shown]);

  return (
    <>
      <ol ref={list} class="chat" aria-label="Conversation">
        {lines.slice(0, shown).map((l) => (
          <Bubble key={l.id} dlg={dlg} line={l} />
        ))}
      </ol>
      {typing && <Typing who={typing} />}
      {herLine && (
        <div ref={bar} class="bottom-bar replies">
          <p class={wrong.length ? 'reply-ask try' : 'reply-ask'} aria-live="polite">
            {wrong.length ? 'Not that one, try another reply.' : 'What do you say?'}
          </p>
          <div class="options" role="group" aria-label="Your reply">
            {options[shown].map((o) => {
              const no = wrong.includes(o.ar);
              return (
                <AnswerOption key={o.ar} state={no ? 'wrong' : undefined} disabled={no} onClick={() => choose(o.ar)}>
                  <span class="ar" lang="ar" dir="rtl">
                    {o.ar}
                  </span>
                  {helper === 'always' && <small class="tr">{o.tr}</small>}
                </AnswerOption>
              );
            })}
          </div>
        </div>
      )}
      {ended && (
        <div class="bottom-bar">
          <MainButton label={dlg.questions.length ? 'Questions' : 'Finish'} onClick={onDone} />
        </div>
      )}
    </>
  );
}

function Questions({
  dlg,
  onAnswer,
  onAsked,
  onDone,
}: {
  dlg: Dialogue;
  onAnswer: (ok: boolean) => void;
  onAsked: (n: number) => void;
  onDone: () => void;
}) {
  const { progress } = useApp();
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const q = dlg.questions[i];
  const ok = picked === q.answer;

  const next = () => {
    if (i + 1 >= dlg.questions.length) return onDone();
    setI(i + 1);
    setPicked(null);
    setChecked(false);
  };

  const state = (k: number) => {
    if (!checked) return undefined;
    if (k === q.answer) return 'right';
    return k === picked ? 'wrong' : 'dim';
  };

  return (
    <section class="q">
      <p class="label">
        Question {i + 1} of {dlg.questions.length}
      </p>
      <h2 class="q-ask">{q.q}</h2>
      <div class="options" role="group" aria-label="Choices">
        {q.options.map((o, k) => (
          <AnswerOption key={o} selected={picked === k} state={state(k)} disabled={checked} onClick={() => setPicked(k)}>
            {o}
          </AnswerOption>
        ))}
      </div>
      {checked ? (
        <div class={ok ? 'bottom-bar feedback ok' : 'bottom-bar feedback bad'} role="status">
          <p class="fb-head">{ok ? praise(i + 1) : 'Not quite.'}</p>
          {!ok && (
            <p class="fb-en">
              <span class="fb-label">Correct answer:</span> {q.options[q.answer]}
            </p>
          )}
          <MainButton label="Continue" onClick={next} />
        </div>
      ) : (
        <div class="bottom-bar">
          <MainButton
            label="Check"
            disabled={picked === null}
            onClick={() => {
              if (checked) return;
              setChecked(true);
              chime(ok, progress.settings.sfx);
              onAnswer(ok);
              onAsked(i + 1);
            }}
          />
        </div>
      )}
    </section>
  );
}
