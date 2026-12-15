export function Stars({ n }: { n: 0 | 1 | 2 | 3 }) {
  return (
    <span class="stars" aria-label={`${n} of 3 stars`} role="img">
      {[1, 2, 3].map((i) => (
        <span class={i <= n ? 'star on' : 'star'} aria-hidden="true">
          ★
        </span>
      ))}
    </span>
  );
}
