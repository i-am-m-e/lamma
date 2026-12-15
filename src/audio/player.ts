import { clipUrl, type Speed } from './clips';

// One shared audio element for the whole visit. iOS only lets a page play sound from an element
// that was started by a tap; once unlocked, the same element can play later clips on its own,
// which is what lets listening questions start by themselves.
let el: HTMLAudioElement | null = null;
let interrupt: (() => void) | null = null;

/** A tiny silent WAV, used to unlock the element on her first tap. */
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

function element(): HTMLAudioElement {
  if (!el) el = new Audio();
  return el;
}

function start(clipId: string, speed: Speed): HTMLAudioElement {
  interrupt?.();
  interrupt = null;
  const a = element();
  a.pause();
  a.src = clipUrl(clipId, speed);
  return a;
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

/** Like play, but resolves once the clip has finished (true), failed or been cut off by another clip (false). */
export function playToEnd(clipId: string, speed: Speed): Promise<boolean> {
  return new Promise((resolve) => {
    let a: HTMLAudioElement;
    try {
      a = start(clipId, speed);
    } catch {
      resolve(false);
      return;
    }
    const finish = (ok: boolean) => {
      a.removeEventListener('ended', onEnded);
      a.removeEventListener('error', onError);
      if (interrupt === cutOff) interrupt = null;
      resolve(ok);
    };
    const onEnded = () => finish(true);
    const onError = () => finish(false);
    const cutOff = () => finish(false);
    a.addEventListener('ended', onEnded);
    a.addEventListener('error', onError);
    interrupt = cutOff;
    try {
      Promise.resolve(a.play()).catch(() => finish(false));
    } catch {
      finish(false);
    }
  });
}

export function stopAudio(): void {
  interrupt?.();
  interrupt = null;
  el?.pause();
}

/** Call from her first tap: plays silence so later clips may start without a tap. Never throws. */
export function unlockAudio(): void {
  try {
    const a = element();
    a.src = SILENT;
    Promise.resolve(a.play())
      .then(() => {
        if (a.src === SILENT) a.pause(); // a real clip may have started on the same tap
      })
      .catch(() => {});
  } catch {
    // No audio on this device: clips will report false when played.
  }
}
