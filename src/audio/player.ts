import { clipUrl, type Speed } from './clips';

// One shared audio element for the whole visit. iOS only lets a page play sound from an element
// that was started by a tap; once unlocked, the same element can play later clips on its own,
// which is what lets listening questions start by themselves.
let el: HTMLAudioElement | null = null;
let interrupt: (() => void) | null = null;
/** The last clip started, and when: a second tap on it soon after plays it slow. */
let last: { clipId: string; at: number } | null = null;
export const REPLAY_SLOW_MS = 4000;

/** The clip playing now, for play buttons that show sound bars while their clip plays. */
let current: string | null = null;
const watchers = new Set<() => void>();

function setCurrent(clipId: string | null) {
  if (current === clipId) return;
  current = clipId;
  for (const w of watchers) w();
}

export function playingClip(): string | null {
  return current;
}

/** Calls `fn` whenever the playing clip changes; returns the unsubscribe. */
export function watchPlaying(fn: () => void): () => void {
  watchers.add(fn);
  return () => void watchers.delete(fn);
}

/** A tiny silent WAV, used to unlock the element on her first tap. */
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

function element(): HTMLAudioElement {
  if (!el) {
    el = new Audio();
    el.addEventListener('ended', () => setCurrent(null));
    el.addEventListener('error', () => setCurrent(null));
  }
  return el;
}

function start(clipId: string, speed: Speed): HTMLAudioElement {
  interrupt?.();
  interrupt = null;
  const a = element();
  a.pause();
  a.src = clipUrl(clipId, speed);
  last = { clipId, at: Date.now() };
  setCurrent(clipId);
  return a;
}

/** For play buttons: the same clip again within 4 seconds plays slow ("again, slower"). */
export function playClip(clipId: string, speed: Speed): Promise<boolean> {
  const again = last !== null && last.clipId === clipId && Date.now() - last.at < REPLAY_SLOW_MS;
  return play(clipId, again ? 's' : speed);
}

/** After she picks a speed, her next tap plays at that speed, not "again, slower". */
export function forgetReplay(): void {
  last = null;
}

/** Plays a clip, stopping any other. Resolves false instead of throwing when the phone refuses or the file is missing. */
export async function play(clipId: string, speed: Speed): Promise<boolean> {
  try {
    await start(clipId, speed).play();
    return true;
  } catch {
    setCurrent(null);
    return false;
  }
}

/**
 * Like play, but resolves once the clip has finished (true), failed, been cut off by another clip, or
 * been paused by the phone (a call, the screen locking), which sends no 'ended' (false).
 */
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
      a.removeEventListener('pause', onPause);
      if (interrupt === cutOff) interrupt = null;
      resolve(ok);
    };
    const onEnded = () => finish(true);
    const onError = () => finish(false);
    const cutOff = () => finish(false);
    // A 'pause' also comes just before 'ended', and late from the clip this one replaced: neither counts.
    const onPause = () => {
      if (a.paused && !a.ended) finish(false);
    };
    a.addEventListener('ended', onEnded);
    a.addEventListener('error', onError);
    a.addEventListener('pause', onPause);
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
  setCurrent(null);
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
