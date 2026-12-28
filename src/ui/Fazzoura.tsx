import { useState } from 'preact/hooks';
import { stopAudio } from '../audio/player';
import { recorded } from '../audio/recorded';
import type { Fazzoura } from '../content/types';
import { openedFazzouras, shuffledOptions, todaysFazzoura } from '../practice/fazzoura';
import { useApp } from './ctx';
import { AnswerOption, AudienceTag, ChevronRight, MainButton, PlayButton, SecondButton, SlowButton } from './kit';
import { TabBar } from './TabBar';

/** The daily fazzoura (`#/fazzoura/today`), and the ones she has opened (`#/fazzoura`). No XP, no score. */
export function FazzouraScreen({ today = false }: { today?: boolean }) {
  const { content, progress, now } = useApp();
  const current = todaysFazzoura(content, progress, now());
  return today && current ? <Riddle key={current.fazzoura.id} fazzoura={current.fazzoura} opened={current.opened} /> : <Collection />;
}

function Riddle({ fazzoura: f, opened }: { fazzoura: Fazzoura; opened: boolean }) {
  const { update, now } = useApp();
  const [guess, setGuess] = useState<string | null>(null);
  const right = f.options[0];

  function choose(o: string) {
    setGuess(o);
    const day = now();
    update((p) => ({ ...p, fazzouras: { ...p.fazzouras, [f.id]: day } }));
  }

  return (
    <main class="screen fazzoura" data-about={`f/${f.id}`}>
      <a class="back" href="#/fazzoura">
        ← All fazzouras
      </a>
      <p class="label">Today's fazzoura · {f.topic}</p>
      <h1>{f.ask}</h1>
      {opened ? (
        <div role="status">
          <p class="fazzoura-result">{guess === null ? 'The answer:' : guess === right ? 'You got it!' : 'Good guess. It was:'}</p>
          <Answer fazzoura={f} />
        </div>
      ) : (
        <>
          <p class="lead">Take a guess. It isn't scored.</p>
          <div class="options" role="group" aria-label="Choices">
            {shuffledOptions(f).map((o) => (
              <AnswerOption key={o} onClick={() => choose(o)}>
                {o}
              </AnswerOption>
            ))}
          </div>
        </>
      )}
      {opened && (
        <div class="summary-actions">
          <MainButton label="Done" href="#/" />
          <SecondButton label="All my fazzouras" href="#/fazzoura" />
        </div>
      )}
    </main>
  );
}

function Answer({ fazzoura: f }: { fazzoura: Fazzoura }) {
  const clip = `f/${f.id}`;
  return (
    <div class="card fazzoura-answer">
      <h2>{f.options[0]}</h2>
      <p>{f.story}</p>
      <a
        class="fazzoura-more"
        href={f.source.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Learn more at ${f.source.name}, opens a new page`}
      >
        Learn more: {f.source.name} <span aria-hidden="true">↗</span>
      </a>
      {f.recipe && (
        <a
          class="fazzoura-more fazzoura-recipe"
          href={f.recipe.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Make it at home: recipe from ${f.recipe.name}, opens a new page`}
        >
          Make it at home: {f.recipe.name} <span aria-hidden="true">↗</span>
        </a>
      )}
      {f.videos.length > 0 && <Videos videos={f.videos} />}
      <div class="fazzoura-say">
        <p class="label">Try it on the family</p>
        <p class="ar" lang="ar" dir="rtl">
          {f.say.ar}
        </p>
        <p>
          <b>{f.say.tr}</b> · {f.say.en}
        </p>
        {f.say.to !== 'any' && <AudienceTag to={f.say.to} />}
        {recorded.has(clip) && (
          <div class="fazzoura-play">
            <PlayButton clip={clip} label={`Play ${f.say.tr}`} />
            <SlowButton clip={clip} label={`Play ${f.say.tr} slowly`} />
          </div>
        )}
      </div>
    </div>
  );
}

/** YouTube's own player, so nothing is copied into the app. Nothing loads from YouTube until she taps; one plays at a time. */
function Videos({ videos }: { videos: Fazzoura['videos'] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div class="fazzoura-video">
      {videos.map((v) =>
        v.youtube === open ? (
          <div key={v.youtube}>
            <iframe
              title={v.title}
              src={`https://www.youtube-nocookie.com/embed/${v.youtube}?autoplay=1&playsinline=1&rel=0`}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              referrerpolicy="strict-origin-when-cross-origin"
            />
            <a href={`https://www.youtube.com/watch?v=${v.youtube}`} target="_blank" rel="noopener noreferrer">
              Open in YouTube
            </a>
          </div>
        ) : (
          <button
            key={v.youtube}
            type="button"
            class="btn-second"
            onClick={() => {
              stopAudio();
              setOpen(v.youtube);
            }}
          >
            <span aria-hidden="true">▶</span> {v.verb}: {v.title}
          </button>
        ),
      )}
      <small>
        {open === null && 'Plays from YouTube, so it needs internet. '}
        By playing a video you agree to{' '}
        <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">
          YouTube's Terms
        </a>
        . See also{' '}
        <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">
          Google's Privacy Policy
        </a>
        .
      </small>
    </div>
  );
}

function Collection() {
  const { content, progress, now } = useApp();
  const opened = openedFazzouras(content, progress);
  const total = content.fazzouras.length;
  const current = todaysFazzoura(content, progress, now());
  return (
    <>
      <main class="screen with-tabs fazzoura">
        <a class="back" href="#/lessons">
          ← Lessons
        </a>
        <h1>Fazzoura of the day</h1>
        <p class="lead">A fazzoura is a riddle. Here's one a day, about the things every Egyptian knows.</p>
        {current && !current.opened ? (
          <FazzouraLink />
        ) : (
          <p class="card fazzoura-next">
            {opened.length === total
              ? "You've opened them all. Mabrook!"
              : current
                ? 'The next one comes tomorrow, after a lesson, chat or review.'
                : "Finish a lesson, chat or review, and today's opens."}
          </p>
        )}
        {opened.length > 0 && (
          <>
            <p class="label">
              {opened.length} of {total} opened
            </p>
            {opened.map((f) => (
              <details key={f.id} class="card fazzoura-old">
                <summary>
                  <span>
                    <small>{f.topic}</small>
                    {f.ask}
                  </span>
                  <ChevronRight aria-hidden="true" />
                </summary>
                <Answer fazzoura={f} />
              </details>
            ))}
          </>
        )}
      </main>
      <TabBar current="lessons" />
    </>
  );
}

/** A way in to today's, shown only while it's waiting: on Today, and at the end of a lesson, chat or review. */
export function FazzouraLink() {
  const { content, progress, now } = useApp();
  const current = todaysFazzoura(content, progress, now());
  if (!current || current.opened) return null;
  return (
    <a class="row fazzoura-link" href="#/fazzoura/today">
      <span class="row-mark ar" lang="ar" aria-hidden="true">
        ؟
      </span>
      <span class="row-text">
        <strong>Today's fazzoura</strong>
        <small>{current.fazzoura.ask}</small>
      </span>
      <ChevronRight class="row-go" aria-hidden="true" />
    </a>
  );
}
