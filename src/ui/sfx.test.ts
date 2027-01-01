import { afterEach, beforeEach, expect, test, vi } from 'vitest';

interface Note {
  freq: number;
  peak: number;
  start: number;
  stop: number;
}
let notes: Note[] = [];
let state = 'running';

class FakeContext {
  currentTime = 10;
  destination = {};
  get state() {
    return state;
  }
  resume() {
    state = 'running';
    return Promise.resolve();
  }
  createOscillator() {
    const note: Note = { freq: 0, peak: 0, start: 0, stop: 0 };
    notes.push(note);
    const frequency = {
      set value(v: number) {
        note.freq = v;
      },
    };
    return { type: '', frequency, connect: (gain: { note?: Note }) => ((gain.note = note), gain), start: (t: number) => (note.start = t), stop: (t: number) => (note.stop = t) };
  }
  createGain() {
    const node: { note?: Note; gain: object; connect: () => void } = {
      gain: {
        setValueAtTime: () => {},
        exponentialRampToValueAtTime: (v: number) => {
          // The ramps are set before the note is joined up, so they are read once it is.
          queueMicrotask(() => node.note && (node.note.peak = Math.max(node.note.peak, v)));
        },
      },
      connect: () => {},
    };
    return node;
  }
}

class FakeAudio extends EventTarget {
  paused = true;
  ended = false;
  src = '';
  play() {
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
}

/** Fresh sounds and player each test: both keep one thing for the whole visit. */
async function fresh() {
  vi.resetModules();
  return { ...(await import('./sfx')), ...(await import('../audio/player')) };
}
const length = () => 1000 * (Math.max(...notes.map((n) => n.stop)) - 10);

beforeEach(() => {
  notes = [];
  state = 'running';
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('Audio', FakeAudio);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('a right answer is two rising notes; a wrong one is a single, softer note', async () => {
  const { chime } = await fresh();
  chime(true);
  await Promise.resolve();
  expect(notes).toHaveLength(2);
  expect(notes[1].freq).toBeGreaterThan(notes[0].freq);
  const right = notes[0].peak;
  notes = [];
  chime(false);
  await Promise.resolve();
  expect(notes).toHaveLength(1);
  expect(notes[0].peak).toBeLessThan(right);
});

test('sound effects off means no sounds at all, the clink included', async () => {
  const { chime, clink } = await fresh();
  chime(true, true); // the sound is awake
  notes = [];
  chime(true, false);
  chime(false, false);
  clink(false);
  expect(notes).toEqual([]);
});

test('the clink is quieter than an answer', async () => {
  const { chime, clink } = await fresh();
  chime(true);
  await Promise.resolve();
  const answer = Math.max(...notes.map((n) => n.peak));
  notes = [];
  clink(true);
  await Promise.resolve();
  expect(notes.length).toBeGreaterThan(0);
  expect(Math.max(...notes.map((n) => n.peak))).toBeLessThan(answer);
});

test("the clink comes on its own, not from a tap, so it stays silent if the phone hasn't let sound start", async () => {
  const { chime, clink } = await fresh();
  clink(true);
  expect(notes).toEqual([]);
  chime(true);
  notes = [];
  state = 'suspended';
  clink(true);
  expect(notes).toEqual([]);
});

test('no sound effect plays over a recording', async () => {
  const { chime, clink, play, stopAudio } = await fresh();
  chime(true);
  await new Promise((r) => setTimeout(r, length() + 30));
  await play('p/a', 'n');
  notes = [];
  chime(true);
  chime(false);
  clink(true);
  expect(notes).toEqual([]);
  stopAudio();
  chime(true);
  expect(notes).toHaveLength(2);
});

test('a recording asked for during a sound effect starts when the effect is over', async () => {
  vi.useFakeTimers();
  const { chime, play, playingClip } = await fresh();
  chime(true);
  const done = play('p/a', 'n');
  await vi.advanceTimersByTimeAsync(length() - 20);
  expect(playingClip()).toBeNull();
  await vi.advanceTimersByTimeAsync(40);
  expect(playingClip()).toBe('p/a');
  expect(await done).toBe(true);
});

test('a waiting recording is dropped for a newer one, or when sound is stopped', async () => {
  vi.useFakeTimers();
  const { chime, play, playToEnd, playingClip, stopAudio } = await fresh();
  chime(true);
  const first = play('p/a', 'n');
  const second = play('p/b', 'n');
  await vi.advanceTimersByTimeAsync(400);
  expect(await first).toBe(false);
  expect(await second).toBe(true);
  expect(playingClip()).toBe('p/b');
  stopAudio();
  chime(false);
  const third = playToEnd('p/c', 'n');
  stopAudio();
  await vi.advanceTimersByTimeAsync(400);
  expect(await third).toBe(false);
  expect(playingClip()).toBeNull();
});

test('something dropping into the glass is quieter than an answer, never covers the Arabic, and can be turned off', async () => {
  const { chime, plop, play } = await fresh();
  chime(true);
  await Promise.resolve();
  const answer = Math.max(...notes.map((n) => n.peak));
  notes = [];
  plop(true);
  await Promise.resolve();
  expect(notes.length).toBeGreaterThan(0);
  expect(Math.max(...notes.map((n) => n.peak))).toBeLessThan(answer);
  expect(length()).toBeLessThan(200);
  notes = [];
  plop(false);
  expect(notes).toEqual([]);
  await new Promise((r) => setTimeout(r, 400));
  await play('k/want-tea', 'n');
  plop(true);
  expect(notes).toEqual([]);
});

test('a drop can be set to sound when it lands, not when she taps', async () => {
  const { plop } = await fresh();
  plop(true);
  await Promise.resolve();
  const now = Math.min(...notes.map((n) => n.start));
  notes = [];
  plop(true, 300);
  await Promise.resolve();
  expect(Math.min(...notes.map((n) => n.start)) - now).toBeCloseTo(0.3, 2);
});
