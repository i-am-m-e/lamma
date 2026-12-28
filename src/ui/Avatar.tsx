import { CHARACTER_IDS, type CharacterId } from '../content/types';
import { artUrl } from './Prizes';

const TONES = 6;

/** The speaker's face, from public/art/face-<id>.webp. She has no picture, so hers would be an initial. */
export function Avatar({ id, name }: { id: CharacterId; name: string }) {
  const tone = Math.max(0, CHARACTER_IDS.indexOf(id)) % TONES;
  return (
    <span class={`avatar tone-${tone}`} aria-hidden="true">
      {id === 'me' ? name.charAt(0) : <img src={artUrl(`face-${id}`)} alt="" width={36} height={36} />}
    </span>
  );
}
