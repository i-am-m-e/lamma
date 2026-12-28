import { useEffect, useState } from 'preact/hooks';
import { phraseClip } from '../audio/clips';
import { play } from '../audio/player';
import type { Audience } from '../content/types';
import { Arabic } from './Arabic';
import { withoutAudience } from './audience';
import { useApp } from './ctx';
import { AudienceTag, Hint, PlayButton, SpeedSwitch, useSpeed } from './kit';

const WHO: Record<Audience, string> = { f: 'Woman', m: 'Man', pl: 'Group', self: 'Yourself', any: 'Anyone' };

/** A new phrase: big Arabic, helper spelling, meaning, who it's said to. A woman/man/group set is one card. */
export function PhraseCard({ item, autoPlay = false, label = 'New phrase' }: { item: string[]; autoPlay?: boolean; label?: string }) {
  const { content, progress, update } = useApp();
  const forms = item.map((id) => content.phrases[id]).filter(Boolean);
  const [i, setI] = useState(0);
  const [speed, setSpeed] = useSpeed();
  const phrase = forms[Math.min(i, forms.length - 1)];
  const clip = phraseClip(phrase.id);
  const flagged = progress.flags[clip]?.soundsOff === true;
  const speaker = phrase.by !== 'me' ? content.cast[phrase.by]?.name : null;
  const note = phrase.note ?? forms.find((f) => f.note)?.note;

  useEffect(() => {
    if (autoPlay) void play(phraseClip(forms[0].id), speed);
  }, [item.join('|')]);

  const choose = (k: number) => {
    setI(k);
    void play(phraseClip(forms[k].id), speed);
  };

  const toggleFlag = () =>
    update((p) => ({ ...p, flags: { ...p.flags, [clip]: { ...p.flags[clip], soundsOff: !flagged } } }));

  return (
    <section class="teach" aria-label={label} data-about={clip}>
      <p class="label">{forms.length > 1 ? `${label} · ${forms.length} ways to say it` : label}</p>
      <article class="card phrase-card">
        {speaker && <p class="who">{speaker} says this</p>}
        <Arabic key={phrase.id} text={phrase.ar} tr={phrase.tr} unit={phrase.unit} big />
        <Hint id="words">Tap any Arabic word to see what it means.</Hint>
        <hr class="divider" />
        <p class="en">{withoutAudience(phrase.en)}</p>
        <AudienceTag to={phrase.to} />
        {note && <p class="note">{note}</p>}
      </article>

      <div class="play-row">
        <PlayButton clip={clip} speed={speed} />
        <SpeedSwitch value={speed} onChange={setSpeed} />
      </div>

      {forms.length > 1 && (
        <div class="who-switch">
          <p class="who-ask" id="who-ask">
            Who are you talking to?
          </p>
          <div class="segmented" role="group" aria-labelledby="who-ask">
            {forms.map((f, k) => (
              <button type="button" key={f.id} class={`seg seg-${f.to}`} aria-pressed={k === i} onClick={() => choose(k)}>
                {WHO[f.to]}
              </button>
            ))}
          </div>
        </div>
      )}

      {progress.settings.checking && (
        <button type="button" class={flagged ? 'flag on' : 'flag'} aria-pressed={flagged} onClick={toggleFlag}>
          Sounds off
        </button>
      )}
    </section>
  );
}
