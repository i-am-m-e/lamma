import { useState } from 'preact/hooks';
import { phraseClip } from '../audio/clips';
import type { Unit } from '../content/types';
import { useApp } from './ctx';
import { BookOpen, ChevronRight, MainButton, MessageCircle, PlayButton, Sparkles } from './kit';

/** Where to start (design note, 2026-12-27): the three choices, or the can-do checklist. */
export function StartScreen({ check = false }: { check?: boolean }) {
  return check ? <Checklist /> : <Choices />;
}

function Choices() {
  const { content, update } = useApp();
  const first = content.units[0]?.lessons[0];
  const fromScratch = () => update((p) => ({ ...p, settings: { ...p.settings, startUnit: 1 } }));
  const choice = (href: string, title: string, text: string, Icon: typeof BookOpen, onClick?: () => void) => (
    <li>
      <a class="row" href={href} onClick={onClick}>
        <span class="step-icon" aria-hidden="true">
          <Icon />
        </span>
        <span class="row-text">
          <strong>{title}</strong>
          <small>{text}</small>
        </span>
        <ChevronRight class="row-go" aria-hidden="true" />
      </a>
    </li>
  );
  return (
    <main class="screen start">
      <a class="back" href="#/">
        ← Home
      </a>
      <h1>Where would you like to start?</h1>
      <p class="lead">Nothing is locked, so you can change your mind any time.</p>
      <ul class="rows">
        {choice(first ? `#/lesson/${first.id}` : '#/', 'Start from scratch', 'Hello, how are you?', MessageCircle, fromScratch)}
        {choice('#/start/check', 'Find my starting point', 'Tick what you can already do. About 20 seconds.', Sparkles)}
        {choice('#/lessons', 'See all the lessons', 'Pick any topic you like.', BookOpen)}
      </ul>
    </main>
  );
}

/**
 * One can-do line per unit, each with a phrase to hear. The first unit not ticked is suggested. Ticks only choose
 * where to start: nothing is marked done or added to the review, because nothing has been tested.
 */
function Checklist() {
  const { content, progress, update } = useApp();
  const units = content.units.filter((u) => u.canDo && content.phrases[u.canDo.phrase]);
  const [ticked, setTicked] = useState<Set<number>>(
    () => new Set(units.filter((u) => u.lessons.every((l) => l.id in progress.lessonsDone)).map((u) => u.n)),
  );
  const suggested = units.find((u) => !ticked.has(u.n));

  function toggle(n: number) {
    setTicked((old) => {
      const next = new Set(old);
      if (!next.delete(n)) next.add(n);
      return next;
    });
  }

  function start(u: Unit) {
    const lesson = u.lessons.find((l) => !(l.id in progress.lessonsDone)) ?? u.lessons[0];
    update((p) => ({ ...p, settings: { ...p.settings, startUnit: u.n } }));
    location.hash = `#/lesson/${lesson.id}`;
  }

  return (
    <main class="screen start">
      <a class="back" href="#/start">
        ← Back
      </a>
      <h1>What can you already do in Arabic?</h1>
      <p class="lead">Tick what feels easy. Tap a speaker to hear an example.</p>
      <ul class="can-dos">
        {units.map((u) => {
          const sample = content.phrases[u.canDo!.phrase];
          return (
            <li key={u.n}>
              <label class="choice">
                <input type="checkbox" checked={ticked.has(u.n)} onChange={() => toggle(u.n)} />
                <span>
                  {u.canDo!.text}
                  <small>{sample.tr}</small>
                </span>
              </label>
              <PlayButton clip={phraseClip(sample.id)} size="small" label={`Play ${sample.tr}`} />
            </li>
          );
        })}
      </ul>
      <div class="start-foot">
        <p role="status">
          {suggested ? (
            <>
              Your starting point: <strong>{suggested.title}</strong>
            </>
          ) : (
            'You know a lot already. Pick any lesson you like.'
          )}
        </p>
        {suggested ? (
          <MainButton label={`Start with Unit ${suggested.n}`} onClick={() => start(suggested)} />
        ) : (
          <MainButton label="See all the lessons" href="#/lessons" />
        )}
      </div>
    </main>
  );
}
