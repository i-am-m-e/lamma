import { useState } from 'preact/hooks';
import { phraseClip } from '../../audio/clips';
import { play } from '../../audio/player';
import type { Q } from '../../practice/questions';
import { useApp } from '../ctx';

interface Props {
  q: Extract<Q, { kind: 'match' }>;
  onAnswer: (correct: boolean, missed: string[]) => void;
}

/** Tap an Arabic phrase (it plays), then its English. A wrong pair counts against both phrases. */
export function Match({ q, onAnswer }: Props) {
  const { content, progress } = useApp();
  const latin = progress.settings.helper === 'always';
  const ids = q.phraseIds;
  const english = [...ids].sort((a, b) => content.phrases[a].en.localeCompare(content.phrases[b].en));
  const [ar, setAr] = useState<string | null>(null);
  const [en, setEn] = useState<string | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const [missed, setMissed] = useState<string[]>([]);
  const [shake, setShake] = useState<string[]>([]);

  function tryPair(a: string, e: string) {
    setAr(null);
    setEn(null);
    if (a === e) {
      const now = [...matched, a];
      setMatched(now);
      setShake([]);
      if (now.length === ids.length) onAnswer(missed.length === 0, missed);
    } else {
      setMissed([...new Set([...missed, a, e])]);
      setShake([a, e]);
    }
  }

  const tapArabic = (id: string) => {
    void play(phraseClip(id), progress.settings.speed);
    if (en) tryPair(id, en);
    else setAr(ar === id ? null : id);
  };
  const tapEnglish = (id: string) => {
    if (ar) tryPair(ar, id);
    else setEn(en === id ? null : id);
  };

  const cls = (id: string, selected: string | null, side: string) =>
    ['tile', side, matched.includes(id) && 'matched', selected === id && 'picked', shake.includes(id) && 'shake']
      .filter(Boolean)
      .join(' ');

  return (
    <section class="q">
      <h2 class="q-ask">Match the pairs</h2>
      <div class="match">
        <div role="group" aria-label="Arabic" class="match-col">
          {ids.map((id) => (
            <button type="button" key={id} class={cls(id, ar, 'ar')} disabled={matched.includes(id)} onClick={() => tapArabic(id)}>
              <span lang="ar" dir="rtl">
                {content.phrases[id].ar}
              </span>
              {latin && (
                <small class="tr" dir="ltr" aria-hidden="true">
                  {content.phrases[id].tr}
                </small>
              )}
            </button>
          ))}
        </div>
        <div role="group" aria-label="English" class="match-col">
          {english.map((id) => (
            <button type="button" key={id} class={cls(id, en, 'en')} disabled={matched.includes(id)} onClick={() => tapEnglish(id)}>
              {content.phrases[id].en}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
