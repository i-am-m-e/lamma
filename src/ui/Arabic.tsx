import { useState } from 'preact/hooks';
import { normalizeArabic } from '../content/load';
import type { Settings } from '../domain/progress';
import { useApp } from './ctx';

interface Props {
  text: string;
  /** The Latin-letter helper spelling. */
  tr?: string;
  /** Overrides her helper setting. */
  helper?: Settings['helper'];
  big?: boolean;
}

/** Arabic text, right to left, where every word can be tapped for its meaning. */
export function Arabic({ text, tr, helper, big }: Props) {
  const { content, progress } = useApp();
  const mode = helper ?? progress.settings.helper;
  const [open, setOpen] = useState<number | null>(null);
  const [shown, setShown] = useState(false);
  const words = text.trim().split(/\s+/);
  const gloss = open === null ? undefined : content.glossary.get(normalizeArabic(words[open]));

  return (
    <div class={big ? 'arabic big' : 'arabic'}>
      <p class="ar-line ar" lang="ar" dir="rtl">
        {words.map((w, i) => (
          <>
            <button type="button" class={open === i ? 'word open' : 'word'} onClick={() => setOpen(open === i ? null : i)}>
              {w}
            </button>
            {i < words.length - 1 ? ' ' : null}
          </>
        ))}
      </p>
      {gloss && (
        <div role="tooltip" class="gloss">
          <span class="ar" lang="ar" dir="rtl">
            {gloss.ar}
          </span>{' '}
          <b>{gloss.tr}</b> · {gloss.en}
        </div>
      )}
      {tr && mode === 'always' && <p class="tr">{tr}</p>}
      {tr &&
        mode === 'tap' &&
        (shown ? (
          <p class="tr">{tr}</p>
        ) : (
          <button type="button" class="show-tr" onClick={() => setShown(true)}>
            Show helper
          </button>
        ))}
    </div>
  );
}
