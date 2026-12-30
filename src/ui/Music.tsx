import { Music } from 'lucide-preact';
import { useEffect } from 'preact/hooks';
import { startMusic, stopMusic } from '../audio/music';
import type { Settings } from '../domain/progress';

type Set = <K extends 'music' | 'musicVolume'>(key: K, value: Settings[K]) => void;
interface Props {
  settings: Settings;
  set: Set;
}

/** Plays the kitchen's tune for as long as the screen is there, as loud as she likes it. */
export function useMusic({ music, musicVolume }: Settings): void {
  useEffect(() => {
    if (music) startMusic(musicVolume);
    else stopMusic();
  }, [music, musicVolume]);
  useEffect(() => stopMusic, []);
}

/** On or off, and how loud: in Settings and on the kitchen's menu. */
export function MusicControls({ settings, set }: Props) {
  const percent = Math.round(settings.musicVolume * 100);
  return (
    <div class="music-controls">
      <label class="choice switch">
        <input type="checkbox" checked={settings.music} onChange={(e) => set('music', (e.currentTarget as HTMLInputElement).checked)} />
        <span>
          Music in Tata's Kitchen
          <small>It goes quiet whenever Tata speaks.</small>
        </span>
      </label>
      {settings.music && (
        <label class="music-volume">
          <span>Music volume</span>
          <input
            type="range"
            min={10}
            max={100}
            step={10}
            value={percent}
            aria-label="Music volume"
            aria-valuetext={`${percent}%`}
            onInput={(e) => set('musicVolume', Number((e.currentTarget as HTMLInputElement).value) / 100)}
          />
        </label>
      )}
    </div>
  );
}

/** At the top of the game: one tap for quiet. */
export function MusicButton({ settings, set }: Props) {
  return (
    <button type="button" class="icon-btn music-btn" aria-label="Music" aria-pressed={settings.music} onClick={() => set('music', !settings.music)}>
      <Music aria-hidden="true" />
    </button>
  );
}
