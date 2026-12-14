import { clipUrl, type Speed } from './clips';

let current: HTMLAudioElement | null = null;

function start(clipId: string, speed: Speed): HTMLAudioElement {
  current?.pause();
  const audio = new Audio(clipUrl(clipId, speed));
  current = audio;
  return audio;
}

/** Plays a clip, stopping any other. Resolves false instead of throwing when the phone refuses or the file is missing. */
export async function play(clipId: string, speed: Speed): Promise<boolean> {
  try {
    await start(clipId, speed).play();
    return true;
  } catch {
    return false;
  }
}

/** Like play, but resolves only once the clip has finished (true) or failed (false). */
export function playToEnd(clipId: string, speed: Speed): Promise<boolean> {
  return new Promise((resolve) => {
    let audio: HTMLAudioElement;
    try {
      audio = start(clipId, speed);
    } catch {
      resolve(false);
      return;
    }
    audio.addEventListener('ended', () => resolve(true), { once: true });
    audio.addEventListener('error', () => resolve(false), { once: true });
    audio.play().catch(() => resolve(false));
  });
}

export function stopAudio(): void {
  current?.pause();
  current = null;
}
