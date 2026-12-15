import { useEffect } from 'preact/hooks';
import { phraseClip } from '../audio/clips';
import { play } from '../audio/player';
import type { Phrase } from '../content/types';
import { Arabic } from './Arabic';
import { AUDIENCE_LABEL, byAudience } from './audience';
import { useApp } from './ctx';

export function PhraseCard({ phrase, autoPlay = false }: { phrase: Phrase; autoPlay?: boolean }) {
  const { content, progress, update } = useApp();
  const { speed, helper } = progress.settings;
  const clip = phraseClip(phrase.id);
  const flagged = progress.flags[clip]?.soundsOff === true;
  const group = phrase.forms?.length
    ? [phrase, ...phrase.forms.map((id) => content.phrases[id]).filter(Boolean)].sort(byAudience)
    : null;
  const speaker = phrase.by !== 'me' ? content.cast[phrase.by]?.name : null;

  useEffect(() => {
    if (autoPlay) void play(clip, speed);
  }, [phrase.id]);

  const toggleFlag = () =>
    update((p) => ({ ...p, flags: { ...p.flags, [clip]: { ...p.flags[clip], soundsOff: !flagged } } }));

  return (
    <article class="card">
      {speaker && <p class="who">{speaker} says this</p>}
      <Arabic key={phrase.id} text={phrase.ar} tr={phrase.tr} big />
      <p class="en">{phrase.en}</p>
      {group ? (
        <ul class="forms" aria-label="Forms">
          {group.map((f) => (
            <li key={f.id} aria-current={f.id === phrase.id ? 'true' : undefined} class={f.id === phrase.id ? 'form current' : 'form'}>
              <button type="button" class="form-btn" onClick={() => void play(phraseClip(f.id), speed)}>
                <span class="ar" lang="ar" dir="rtl">
                  {f.ar}
                </span>
                {helper !== 'off' && <span class="tr">{f.tr}</span>}
                <span class="aud">{AUDIENCE_LABEL[f.to]}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <span class="badge">{AUDIENCE_LABEL[phrase.to]}</span>
      )}
      {phrase.note && <p class="note">{phrase.note}</p>}
      <div class="card-actions">
        <button type="button" class="round" aria-label="Play" onClick={() => void play(clip, speed)}>
          ▶
        </button>
        <button type="button" class="round slow" aria-label="Play slowly" onClick={() => void play(clip, 's')}>
          Slow
        </button>
        <button type="button" class={flagged ? 'flag on' : 'flag'} aria-pressed={flagged} onClick={toggleFlag}>
          Sounds off
        </button>
      </div>
    </article>
  );
}
