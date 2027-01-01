import { artUrl } from './Prizes';

/** Tata's three helpers. Kitchen.tsx says who helps with what. */
export const COOKS = {
  basbousa: { name: 'Basbousa', ar: 'بسبوسة' },
  hodhod: { name: 'Hodhod', ar: 'هدهد' },
  simsim: { name: 'Simsim', ar: 'سمسم' },
} as const;
export type CookId = keyof typeof COOKS;
export type Pose = 'idle' | 'think' | 'happy' | 'oops' | 'cheer';

/**
 * One helper, in one pose (public/art/cook-<id>-<pose>.webp). While she cooks every pose is there, one over
 * another in the same frame, so a new face shows at once and nothing jumps. `still`: just this one.
 */
export function Helper({ who, pose, how = '', still = false }: { who: CookId; pose: Pose; how?: string; still?: boolean }) {
  const poses: Pose[] = still ? [pose] : ['idle', 'think', 'happy', 'oops', 'cheer'];
  return (
    <span class={`kitchen-cook ${how}`.trim()} data-cook={who} data-pose={pose} aria-hidden="true">
      {poses.map((p) => (
        <img key={p} class={p === pose ? 'on' : ''} src={artUrl(`cook-${who}-${p}`)} alt="" draggable={false} />
      ))}
    </span>
  );
}

/** Who is who, on the kitchen's menu. */
export const MeetTheCooks = () => (
  <ul class="kitchen-cooks" aria-label="The cooks">
    {(Object.keys(COOKS) as CookId[]).map((id) => (
      <li key={id}>
        <Helper who={id} pose="idle" still />
        <strong>{COOKS[id].name}</strong>
        <span class="ar" lang="ar" dir="rtl">
          {COOKS[id].ar}
        </span>
      </li>
    ))}
  </ul>
);
