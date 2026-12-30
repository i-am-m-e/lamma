import { afterEach, beforeEach, expect, test, vi } from 'vitest';

/** The loudness asked for, as it is set over time. */
class FakeParam {
  value = 0;
  linearRampToValueAtTime(v: number) {
    this.value = v;
  }
  setValueAtTime() {}
  cancelScheduledValues() {}
}
class FakeSource {
  buffer: unknown = null;
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  started = 0;
  connect = (to: unknown) => to;
  start = () => void this.started++;
}
class FakeContext {
  static all: FakeContext[] = [];
  /** A phone that hasn't been tapped yet. */
  static asleep = false;
  state = 'suspended';
  currentTime = 0;
  destination = {};
  gain = new FakeParam();
  sources: FakeSource[] = [];
  constructor() {
    FakeContext.all.push(this);
  }
  createGain = () => ({ gain: this.gain, connect: (to: unknown) => to });
  createBufferSource = () => {
    const s = new FakeSource();
    this.sources.push(s);
    return s;
  };
  decodeAudioData = () => Promise.resolve({ duration: 56.38 });
  resume = () => {
    if (!FakeContext.asleep) this.state = 'running';
    return Promise.resolve();
  };
  suspend = () => {
    this.state = 'suspended';
    return Promise.resolve();
  };
}
class FakeAudio extends EventTarget {
  static last: FakeAudio;
  static startedAt = 0;
  paused = true;
  ended = false;
  src = '';
  constructor() {
    super();
    FakeAudio.last = this;
  }
  play() {
    this.paused = false;
    FakeAudio.startedAt = Date.now();
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
  finish() {
    this.ended = this.paused = true;
    this.dispatchEvent(new Event('ended'));
  }
}

async function fresh() {
  vi.resetModules();
  return { ...(await import('./music')), ...(await import('./player')) };
}
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const ctx = () => FakeContext.all[0];
const loudness = () => (ctx()?.state === 'running' ? ctx().gain.value : 0);
const fetched = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  FakeContext.all = [];
  FakeContext.asleep = false;
  fetched.mockReset().mockResolvedValue({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) });
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('Audio', FakeAudio);
  vi.stubGlobal('fetch', fetched);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('the tune loops between two points inside the file, where both ends sound the same', async () => {
  const { startMusic } = await fresh();
  startMusic(0.5);
  await pass(50);
  const [tune] = ctx().sources;
  expect(tune.loop).toBe(true);
  expect(tune.started).toBe(1);
  expect(tune.loopStart).toBeGreaterThan(0);
  expect(tune.loopEnd - tune.loopStart).toBeCloseTo((192 * 60) / 104 / 2, 4);
  expect(tune.loopEnd).toBeLessThan(56.38);
  expect(loudness()).toBeGreaterThan(0);
});

test('louder and softer follow the slider, and even the loudest leaves room', async () => {
  const { startMusic } = await fresh();
  startMusic(0.5);
  await pass(50);
  const half = loudness();
  startMusic(1);
  expect(loudness()).toBeGreaterThan(half);
  expect(loudness()).toBeLessThan(1);
  startMusic(0.1);
  expect(loudness()).toBeLessThan(half);
  expect(loudness()).toBeGreaterThan(0);
  expect(ctx().sources).toHaveLength(1);
});

test('it is silent before Tata starts, stays silent while she speaks, and comes back once she is done', async () => {
  const { startMusic, play } = await fresh();
  startMusic(0.5);
  await pass(2000);
  const asked = Date.now();
  void play('k/dina', 's');
  expect(loudness()).toBe(0); // already on its way down
  await pass(1000);
  expect(FakeAudio.startedAt - asked).toBeGreaterThanOrEqual(100);
  await pass(5000);
  expect(loudness()).toBe(0);
  FakeAudio.last.finish();
  expect(loudness()).toBe(0);
  await pass(1000);
  expect(loudness()).toBeGreaterThan(0);
});

test('between two of her lines close together it does not pop up', async () => {
  const { startMusic, play } = await fresh();
  startMusic(0.5);
  await pass(50);
  void play('k/right', 's');
  await pass(500);
  FakeAudio.last.finish();
  await pass(200);
  void play('k/dina', 's');
  await pass(3000);
  expect(loudness()).toBe(0);
});

test('if her line never starts, the music comes back', async () => {
  const { startMusic, play, stopAudio } = await fresh();
  startMusic(0.5);
  await pass(50);
  void play('k/dina', 's');
  stopAudio(); // she moved on before it began
  await pass(3000);
  expect(loudness()).toBeGreaterThan(0);
});

test('with no music on, her lines start at once', async () => {
  const { play } = await fresh();
  const asked = Date.now();
  void play('k/dina', 's');
  await pass(0);
  expect(FakeAudio.startedAt).toBe(asked);
});

test('stopping fades it out and puts the sound to sleep; starting again carries on', async () => {
  const { startMusic, stopMusic } = await fresh();
  startMusic(0.5);
  await pass(50);
  stopMusic();
  expect(ctx().gain.value).toBe(0);
  await pass(1000);
  expect(ctx().state).toBe('suspended');
  startMusic(0.5);
  await pass(50);
  expect(loudness()).toBeGreaterThan(0);
  expect(ctx().sources).toHaveLength(1);
  expect(fetched).toHaveBeenCalledTimes(1);
});

test('off from the start means nothing is even fetched', async () => {
  const { stopMusic } = await fresh();
  stopMusic();
  await pass(1000);
  expect(fetched).not.toHaveBeenCalled();
  expect(FakeContext.all).toHaveLength(0);
});

test("a phone that wants a tap first gets the music on her next tap", async () => {
  FakeContext.asleep = true;
  const { startMusic } = await fresh();
  startMusic(0.5);
  await pass(50);
  expect(loudness()).toBe(0);
  FakeContext.asleep = false;
  dispatchEvent(new Event('click'));
  await pass(50);
  expect(loudness()).toBeGreaterThan(0);
});

test('it sleeps while Lamma is out of sight, and wakes with it', async () => {
  const { startMusic } = await fresh();
  startMusic(0.5);
  await pass(50);
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(ctx().state).toBe('suspended');
  hidden.mockReturnValue(false);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(ctx().state).toBe('running');
  hidden.mockRestore();
});

test('with no signal and no saved copy there is just no music, and the next visit tries again', async () => {
  fetched.mockRejectedValueOnce(new Error('offline'));
  const { startMusic, stopMusic } = await fresh();
  startMusic(0.5);
  await pass(50);
  expect(ctx().sources).toHaveLength(0);
  stopMusic();
  startMusic(0.5);
  await pass(50);
  expect(ctx().sources).toHaveLength(1);
});
