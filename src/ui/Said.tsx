import { useState } from 'preact/hooks';
import { phraseClip } from '../audio/clips';
import type { Phrase } from '../content/types';
import { useApp } from './ctx';
import { BackBar, MainButton, PlayButton } from './kit';
import { artUrl, dayLabel, MasriLine } from './Prizes';
import { clink } from './sfx';

/**
 * Said for real: she picks a phrase she has used with someone, says yes, and a gold-rimmed glass
 * is hers to keep. Nobody checks, nothing is scored, and nothing ever asks her to do it.
 */
export function SaidScreen({ id }: { id?: string }) {
  const { content, progress } = useApp();
  const known = id !== undefined && (id in progress.cards || id in progress.said) ? content.phrases[id] : undefined;
  return known ? <One key={known.id} phrase={known} /> : <Pick />;
}

/** The marks over and under Arabic letters, which she may not type. */
const MARKS = /[\u064B-\u0652\u0670]/g;
const plain = (s: string) => s.toLowerCase().replace(MARKS, '').trim();

function Pick() {
  const { content, progress } = useApp();
  const [words, setWords] = useState('');
  const look = plain(words);
  const lessons = content.units
    .flatMap((u) => u.lessons)
    .map((l) => ({ l, phrases: l.phraseIds.map((id) => content.phrases[id]).filter((p) => p?.by === 'me' && p.id in progress.cards) }))
    .filter((x) => x.phrases.length > 0)
    .reverse();
  const found = lessons
    .map((x) => ({ ...x, phrases: x.phrases.filter((p) => [p.en, p.tr, p.ar].some((s) => plain(s).includes(look))) }))
    .filter((x) => x.phrases.length > 0);
  return (
    <main class="screen said">
      <BackBar />
      <h1>Which one did you say?</h1>
      {lessons.length === 0 ? (
        <p class="sub">Your first lesson will put phrases here.</p>
      ) : (
        <>
          <p class="sub">Pick a phrase you used with someone. It gets a gold-rimmed glass on your tray.</p>
          <input class="said-find" type="search" aria-label="Find a phrase" placeholder="Find a phrase" autocomplete="off" value={words} onInput={(e) => setWords(e.currentTarget.value)} />
          {found.length === 0 && <p class="sub">No phrase like that yet.</p>}
          {found.map(({ l, phrases }) => (
            <section key={l.id} class="phrase-group" aria-labelledby={`said-${l.id}`}>
              <h2 id={`said-${l.id}`} class="label">
                {l.title}
              </h2>
              <ul class="phrase-list">
                {phrases.map((p) => (
                  <li key={p.id}>
                    <a class="phrase-row" href={`#/said/${encodeURIComponent(p.id)}`}>
                      <span class="phrase-text">
                        <span class="ar" lang="ar" dir="rtl">
                          {p.ar}
                        </span>
                        {progress.settings.helper !== 'off' && <span class="said-tr">{p.tr}</span>}
                        <small>{p.en}</small>
                      </span>
                      {p.id in progress.said && <img src={artUrl('keepsake-glass')} alt="On your tray" width={33} height={44} />}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </main>
  );
}

function One({ phrase }: { phrase: Phrase }) {
  const { progress, update, now } = useApp();
  const day = progress.said[phrase.id];
  const [had] = useState(day);
  const line = { ar: phrase.ar, tr: progress.settings.helper === 'off' ? '' : phrase.tr, en: phrase.en };
  const say = () => {
    update((p) => (phrase.id in p.said ? p : { ...p, said: { ...p.said, [phrase.id]: now() } }));
    clink(progress.settings.sfx);
  };
  return (
    <main class="screen said-one" data-about={phraseClip(phrase.id)}>
      <BackBar />
      <h1>{day ? 'You said it for real' : 'Did you say this one?'}</h1>
      {day && (
        <div class="prize-hero">
          <img class={had ? '' : 'dish-drop'} src={artUrl('keepsake-glass')} alt="" />
        </div>
      )}
      <MasriLine line={line} />
      <PlayButton clip={phraseClip(phrase.id)} size="small" />
      {day && <p class="sub">{had ? `On your tray since ${dayLabel(had)}.` : 'A gold-rimmed glass for your tray.'}</p>}
      <div class="moment-foot">
        {day ? (
          <MainButton label={had ? 'See your tray' : 'Put it on your tray'} href="#/sufra" />
        ) : (
          <>
            <MainButton label="Yes, I said it" onClick={say} />
            <a class="text-link" href="#/said">
              Pick another
            </a>
          </>
        )}
      </div>
    </main>
  );
}

/** On the sufra: her gold-rimmed glasses, each opening its phrase; before the first, just the way to it. */
export function Tray() {
  const { content, progress } = useApp();
  const said = Object.entries(progress.said)
    .filter(([id]) => id in content.phrases)
    .sort(([, a], [, b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([id]) => content.phrases[id]);
  if (said.length === 0) {
    return (
      <a class="row kitchen-link" href="#/said">
        <img src={artUrl('keepsake-glass')} alt="" width={36} height={48} />
        <span class="row-text">
          <strong>Said one for real?</strong>
          <small>Keep a glass for a phrase you used</small>
        </span>
      </a>
    );
  }
  return (
    <section class="tray" aria-labelledby="tray-title">
      <h2 id="tray-title" class="label">
        Said for real
      </h2>
      <ul>
        {said.map((p) => (
          <li key={p.id}>
            <a href={`#/said/${encodeURIComponent(p.id)}`}>
              <img src={artUrl('keepsake-glass')} alt="" />
              <span class="ar" lang="ar" dir="rtl">
                {p.ar}
              </span>
              <small>{p.en}</small>
            </a>
          </li>
        ))}
      </ul>
      <a class="text-link" href="#/said">
        Add another
      </a>
    </section>
  );
}
