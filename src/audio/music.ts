import { hushWith, playingClip, watchPlaying } from './player';

// The music in Tata's Kitchen: an oud piece by Andy R. Jordan (public/music/CREDITS.txt). Tata always comes first: before a recording starts the music has
// already dipped low, and it only rises again once she has been silent for a moment. It never stops while she cooks.

const TUNE = `${import.meta.env.BASE_URL}music/kitchen.m4a`;
/**
 * The loop, in seconds, inside the file: the whole piece, 116 beats (scripts/kitchen_music.py).
 * What lies outside it repeats its other end, so the join can't be heard however a phone pads the file.
 */
const FROM = 0.25;
const LENGTH = 116 * 0.5169;

/** At the top of the slider: still softer than Tata. */
const LOUDEST = 0.8;
/** Under her voice: this much of the usual, and never more than keeps her 20 dB above it. */
const UNDER = 0.4;
const UNDER_MOST = 0.16;
/** Dipping for her, and rising again, in ms. */
const OUT = 120;
const IN = 1200;
/** How long after her last word it comes back. */
const REST = 700;
/** A recording held back for the music, but never started. */
const GIVEN_UP = 1500;
/** Leaving a kitchen screen: how long the next one has to carry the music on, and the fade if none does. */
const LEAVING = 400;
const AWAY = 900;

let ctx: AudioContext | null = null;
let gain: GainNode | null = null;
let loading = false;
let playing = false;
let wanted = false;
let volume = 0;
/** Tata is speaking, or about to. */
let hushed = false;
let lowAt = 0;
let back: ReturnType<typeof setTimeout> | undefined;
let sleep: ReturnType<typeof setTimeout> | undefined;
let leaving: ReturnType<typeof setTimeout> | undefined;

/** Glides to how loud it should be now. Ears hear loudness in steps of times, not plus, hence the square. */
function settle(ms: number): void {
  if (!ctx || !gain) return;
  const usual = wanted ? LOUDEST * volume * volume : 0;
  const to = hushed ? Math.min(usual * UNDER, UNDER_MOST) : usual;
  const now = ctx.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(gain.gain.value, now);
  gain.gain.linearRampToValueAtTime(to, now + ms / 1000);
}

function hush(): void {
  clearTimeout(back);
  if (hushed) return;
  hushed = true;
  lowAt = Date.now() + OUT;
  settle(OUT);
}

function comeBack(after: number): void {
  clearTimeout(back);
  back = setTimeout(() => {
    if (playingClip() !== null) return;
    hushed = false;
    settle(IN);
  }, after);
}

/** A recording is about to start: how long it should wait for the music to dip. */
function makeWay(): number {
  if (!wanted || ctx?.state !== 'running') return 0;
  hush();
  comeBack(GIVEN_UP);
  return Math.max(0, lowAt - Date.now());
}

function wake(): void {
  if (wanted && !document.hidden && ctx && ctx.state !== 'running') void ctx.resume().catch(() => {});
}
function look(): void {
  if (document.hidden) void ctx?.suspend();
  else wake();
}

function setUp(): void {
  const AC: typeof AudioContext | undefined =
    globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  gain = ctx.createGain();
  gain.gain.value = 0;
  gain.connect(ctx.destination);
  hushed = playingClip() !== null;
  hushWith(makeWay);
  watchPlaying(() => (playingClip() !== null ? hush() : comeBack(REST)));
  document.addEventListener('visibilitychange', look);
  // Phones only let a tap start sound: if this visit's hasn't yet, the next one does.
  for (const type of ['touchend', 'click', 'keydown']) addEventListener(type, wake, { capture: true, passive: true });
}

async function load(): Promise<void> {
  if (playing || loading || !ctx) return;
  loading = true;
  try {
    const got = await fetch(TUNE);
    if (!got.ok) return;
    const tune = ctx.createBufferSource();
    tune.buffer = await ctx.decodeAudioData(await got.arrayBuffer());
    tune.loop = true;
    tune.loopStart = FROM;
    tune.loopEnd = FROM + LENGTH;
    tune.connect(gain!);
    tune.start(0, FROM);
    playing = true;
  } catch {
    // No signal and no saved copy: no music this time.
  } finally {
    loading = false;
  }
}

/** Starts the tune, or changes how loud it is (0 to 1). Never throws. */
export function startMusic(loud: number): void {
  try {
    clearTimeout(sleep);
    clearTimeout(leaving);
    wanted = true;
    volume = loud;
    if (!ctx) setUp();
    wake();
    settle(hushed ? OUT : IN);
    void load();
  } catch {
    // Music is a nicety; the kitchen works without it.
  }
}

/** Fades it out, then puts the sound to sleep, which is what saves the battery. */
export function stopMusic(ms = OUT): void {
  clearTimeout(leaving);
  if (!wanted) return;
  wanted = false;
  settle(ms);
  clearTimeout(sleep);
  sleep = setTimeout(() => !wanted && void ctx?.suspend(), ms + 100);
}

/** She left a kitchen screen: if the next one is the kitchen too, the music plays straight on. */
export function leaveMusic(): void {
  clearTimeout(leaving);
  leaving = setTimeout(() => stopMusic(AWAY), LEAVING);
}
