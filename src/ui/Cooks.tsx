import { useState } from 'preact/hooks';
import { useApp } from './ctx';
import { artUrl } from './Prizes';
import { plop } from './sfx';

/** Tata's three helpers. Kitchen.tsx says who helps with what. `says`: who it is, then something more for a second tap. */
export const COOKS = {
  basbousa: {
    name: 'Basbousa',
    ar: 'بسبوسة',
    job: 'Tea expert',
    says: [
      "I'm named after a syrupy semolina cake, so I'm sweet by nature. Three sugars? I won't tell.",
      "Psst. Nobody stops at one glass of Tata's tea. I've tried.",
    ],
  },
  hodhod: {
    name: 'Hodhod',
    ar: 'هدهد',
    job: 'Keeper of the pot',
    says: [
      'My name means hoopoe, the bird with the fancy crown. I watch the molokhia, and I never miss the gasp.',
      "Want to practise the gasp? Ready? Haaaah! Oh, you're a natural.",
    ],
  },
  simsim: {
    name: 'Simsim',
    ar: 'سمسم',
    job: 'Plate carrier',
    says: [
      'My name means sesame. With these ears, I can hear “lunch!” from three streets away.',
      'Shh. Was that a spoon on a plate? Coming!',
    ],
  },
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

const HELLO = 'Tap a cook to say hello.';

/** Who is who, on the kitchen's menu. Tap one and it perks up and introduces itself, in the one bubble they share. */
export function MeetTheCooks() {
  const { progress } = useApp();
  const [on, setOn] = useState<{ id: CookId; taps: number }>();
  const ids = Object.keys(COOKS) as CookId[];
  const turn = on ? on.taps % 2 : 0;
  const meet = (id: CookId) => {
    plop(progress.settings.sfx);
    setOn({ id, taps: on?.id === id ? on.taps + 1 : 0 });
  };
  return (
    <>
      <ul class="kitchen-cooks" aria-label="The cooks">
        {ids.map((id) => {
          const mine = on?.id === id;
          return (
            <li key={id}>
              <button type="button" aria-pressed={mine} onClick={() => meet(id)}>
                <Helper key={mine ? on.taps : 'rest'} who={id} pose={!mine ? 'idle' : turn ? 'cheer' : 'happy'} how={mine ? 'hops' : ''} />
                <strong>{COOKS[id].name}</strong>
                <span class="ar" lang="ar" dir="rtl">
                  {COOKS[id].ar}
                </span>
                <small>{COOKS[id].job}</small>
              </button>
            </li>
          );
        })}
      </ul>
      <div class={`cook-says ${on ? `from-${on.id}` : 'quiet'}`}>
        <p role="status">{on ? COOKS[on.id].says[turn] : HELLO}</p>
        {/* Room for the longest thing any of them says, so the dishes below never jump. */}
        {[HELLO, ...ids.flatMap((id) => [...COOKS[id].says])].map((words) => (
          <p key={words} class="held" aria-hidden="true">
            <span data-w={words} />
          </p>
        ))}
      </div>
    </>
  );
}
