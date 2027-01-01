import { holdFor, speaking } from '../audio/player';

let ctx: AudioContext | null = null;

interface Tone {
  freq: number;
  /** Seconds after the first note. */
  at: number;
  peak: number;
  /** Seconds to reach the peak, then to fade away. */
  rise: number;
  fade: number;
}

/** Right: two notes going up. Wrong: one low note, softer and slower to start, more "hm" than "no". */
const RIGHT: Tone[] = [660, 880].map((freq, i) => ({ freq, at: i * 0.09, peak: 0.15, rise: 0.02, fade: 0.16 }));
const WRONG: Tone[] = [{ freq: 294, at: 0, peak: 0.07, rise: 0.05, fade: 0.21 }];
/** Sugar against a tea glass: two high notes that don't quite agree, gone at once. */
const CLINK: Tone[] = [
  { freq: 2637, at: 0, peak: 0.035, rise: 0.004, fade: 0.2 },
  { freq: 4186, at: 0.012, peak: 0.018, rise: 0.004, fade: 0.12 },
];
/** Something dropped into the glass or the pot: a small, round, low drop. */
const PLOP: Tone[] = [
  { freq: 392, at: 0, peak: 0.05, rise: 0.004, fade: 0.07 },
  { freq: 587, at: 0.045, peak: 0.035, rise: 0.004, fade: 0.09 },
];

/**
 * Plays the notes, unless a recording is playing: a sound effect never covers the Arabic. A recording
 * asked for meanwhile waits until they are over. Never throws.
 */
function sound(tones: Tone[], wake: boolean, after = 0): void {
  if (speaking()) return;
  try {
    const AC: typeof AudioContext | undefined =
      globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    if (wake) {
      ctx ??= new AC();
      if (ctx.state === 'suspended') void ctx.resume();
    } else if (ctx?.state !== 'running') return;
    const on = ctx!;
    let end = 0;
    for (const { freq, at, peak, rise, fade } of tones) {
      const t = on.currentTime + after + at;
      const osc = on.createOscillator();
      const gain = on.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(peak, t + rise);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + rise + fade);
      osc.connect(gain).connect(on.destination);
      osc.start(t);
      osc.stop(t + rise + fade + 0.02);
      end = Math.max(end, after + at + rise + fade + 0.02);
    }
    holdFor(end * 1000);
  } catch {
    // Sound effects are a nicety; never let them break a lesson.
  }
}

/** For a right or wrong answer. Silent when sound effects are off. */
export function chime(ok: boolean, enabled = true): void {
  if (enabled) sound(ok ? RIGHT : WRONG, true);
}

/** Something goes into the glass or the pot in Tata's Kitchen. Set at the tap (a phone needs that), it sounds `after` ms later, as it lands. */
export function plop(enabled = true, after = 0): void {
  if (enabled) sound(PLOP, true, after / 1000);
}

/**
 * The sugar cube landing in the tea. It comes by itself, not from a tap, and a phone only lets a tap
 * start sound: if no answer has made one yet, it stays silent rather than turn up late.
 */
export function clink(enabled = true): void {
  if (enabled) sound(CLINK, false);
}
