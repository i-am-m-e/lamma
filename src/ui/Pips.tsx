const STAGE_NAMES = ['Not met yet', 'Learning', 'Growing', 'Strong', 'Mastered'];

/** A phrase's strength as 1–4 pips; dimmed while it's due, since that's the memory fading. */
export function Pips({ n, dim = false }: { n: number; dim?: boolean }) {
  const label = `${STAGE_NAMES[n] ?? STAGE_NAMES[0]}${dim ? ', due for review' : ''}`;
  return (
    <span class={dim ? 'pips dim' : 'pips'} role="img" aria-label={label}>
      {[1, 2, 3, 4].map((i) => (
        <span key={i} class={i <= n ? 'pip on' : 'pip'} />
      ))}
    </span>
  );
}
