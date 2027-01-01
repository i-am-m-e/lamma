import { clipUrl, type Speed } from './clips';

// One shared audio element for the whole visit. iOS only lets a page play sound from an element
// that was started by a tap; once unlocked, the same element can play later clips on its own,
// which is what lets listening questions start by themselves.
let el: HTMLAudioElement | null = null;
let interrupt: (() => void) | null = null;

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

/** True while a recording can be heard: sound effects keep quiet then. */
export const speaking = (): boolean => current !== null && !!el && !el.paused;

/** When the last sound effect ends. A recording asked for before then waits, so an effect never covers the Arabic. */
let quietAt = 0;
let request = 0;

/** A sound effect is starting: hold any recording back for this many ms. */
export function holdFor(ms: number): void {
  quietAt = Math.max(quietAt, Date.now() + ms);
}

/** Music in the background makes way for a recording: called before one starts, it says how many ms to wait for silence. */
let makeWay: () => number = () => 0;
export function hushWith(fn: () => number): void {
  makeWay = fn;
}
const holdBack = (): number => Math.max(quietAt - Date.now(), makeWay());

/** Forget a recording that is still waiting to start; one already playing carries on. */
export function dropWaiting(): void {
  request++;
}

/** Waits out a sound effect; false if another clip was asked for, or sound was stopped, meanwhile. */
async function afterEffect(ms: number, mine: number): Promise<boolean> {
  await new Promise((done) => setTimeout(done, ms));
  return mine === request;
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
  setCurrent(clipId);
  return a;
}

/** Plays a clip, stopping any other. Resolves false instead of throwing when the phone refuses or the file is missing. */
export async function play(clipId: string, speed: Speed): Promise<boolean> {
  const mine = ++request;
  const wait = holdBack();
  if (wait > 0 && !(await afterEffect(wait, mine))) return false;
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
export async function playToEnd(clipId: string, speed: Speed): Promise<boolean> {
  const mine = ++request;
  const wait = holdBack();
  if (wait > 0 && !(await afterEffect(wait, mine))) return false;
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
  request++;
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
