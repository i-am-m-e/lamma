import { Music } from 'lucide-preact';
import { useEffect } from 'preact/hooks';
import { leaveMusic, startMusic, stopMusic } from '../audio/music';
import type { Settings } from '../domain/progress';

type Set = <K extends 'music' | 'musicVolume'>(key: K, value: Settings[K]) => void;
interface Props {
  settings: Settings;
  set: Set;
}

/** Plays the kitchen's music for as long as she is in the kitchen, as loud as she likes it. */
export function useMusic({ music, musicVolume }: Settings): void {
  useEffect(() => {
    if (music) startMusic(musicVolume);
    else stopMusic();
  }, [music, musicVolume]);
  useEffect(() => leaveMusic, []);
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
          <small>It plays softly under Tata's voice.</small>
        </span>
      </label>
      {settings.music && (
        <>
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
          <p class="music-by">
            <a href="https://commons.wikimedia.org/wiki/File:Oud_music_by_Andy_R._Jordan_1V2_short.mp3" target="_blank" rel="noopener noreferrer">
              Oud music by Andy R. Jordan
            </a>
            , changed to loop softly.{' '}
            <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener noreferrer" aria-label="Licence: CC BY-SA 3.0">
              CC BY-SA 3.0
            </a>
          </p>
        </>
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
