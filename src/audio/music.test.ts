import { afterEach, beforeEach, expect, test, vi } from 'vitest';

/** The loudness asked for, as it is set over time. */
class FakeParam {
  value = 0;
  /** How long the last change takes, in seconds: the fake clock stands at 0. */
  over = 0;
  linearRampToValueAtTime(v: number, at: number) {
    this.value = v;
    this.over = at;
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
  decodeAudioData = () => Promise.resolve({ duration: 60.96 });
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
  expect(tune.loopEnd - tune.loopStart).toBeCloseTo(116 * 0.5169, 4);
  expect(tune.loopEnd).toBeLessThan(60.96);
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

test('it dips before Tata starts, plays on softly under her, and rises again once she is done', async () => {
  const { startMusic, play } = await fresh();
  startMusic(0.5);
  await pass(2000);
  const usual = loudness();
  const asked = Date.now();
  void play('k/dina', 's');
  const under = loudness(); // already on its way down
  expect(under).toBeGreaterThan(0);
  expect(under).toBeLessThan(usual / 2);
  await pass(1000);
  expect(FakeAudio.startedAt - asked).toBeGreaterThanOrEqual(100);
  await pass(5000);
  expect(loudness()).toBe(under);
  FakeAudio.last.finish();
  await pass(1000);
  expect(loudness()).toBe(usual);
  expect(ctx().sources).toHaveLength(1);
});

test('however loud she likes the music, Tata stays well above it', async () => {
  const { startMusic, play } = await fresh();
  for (const loud of [0.1, 0.5, 0.8, 1]) {
    startMusic(loud);
    await pass(2000);
    void play('k/dina', 's');
    await pass(500);
    // The tune is -20 dB and the recordings about -15 dB: 0.16 keeps them 20 dB apart.
    expect(loudness()).toBeGreaterThan(0);
    expect(loudness()).toBeLessThanOrEqual(0.16);
    FakeAudio.last.finish();
  }
});

test('if she is already speaking when the music first starts, it starts low', async () => {
  const { startMusic, play } = await fresh();
  void play('k/dina', 's');
  await pass(50);
  startMusic(0.5);
  await pass(2000);
  const under = loudness();
  expect(under).toBeGreaterThan(0);
  FakeAudio.last.finish();
  await pass(1000);
  expect(loudness()).toBeGreaterThan(under * 2);
});

test('a new screen or the slider never slows the dip while she speaks', async () => {
  const { startMusic, play } = await fresh();
  startMusic(0.5);
  await pass(2000);
  void play('k/dina', 's');
  startMusic(0.5);
  expect(ctx().gain.over).toBeLessThanOrEqual(0.12);
});

test('between two of her lines close together it stays low', async () => {
  const { startMusic, play } = await fresh();
  startMusic(0.5);
  await pass(50);
  void play('k/right', 's');
  const under = loudness();
  await pass(500);
  FakeAudio.last.finish();
  await pass(200);
  void play('k/dina', 's');
  await pass(3000);
  expect(loudness()).toBe(under);
});

test('from one kitchen screen to the next it plays straight on', async () => {
  const { startMusic, leaveMusic } = await fresh();
  startMusic(0.5);
  await pass(2000);
  const usual = loudness();
  leaveMusic();
  expect(loudness()).toBe(usual);
  await pass(100);
  startMusic(0.5);
  await pass(5000);
  expect(loudness()).toBe(usual);
  expect(ctx().state).toBe('running');
});

test('once she has left the kitchen it fades away and sleeps', async () => {
  const { startMusic, leaveMusic } = await fresh();
  startMusic(0.5);
  await pass(2000);
  leaveMusic();
  await pass(3000);
  expect(ctx().gain.value).toBe(0);
  expect(ctx().state).toBe('suspended');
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
