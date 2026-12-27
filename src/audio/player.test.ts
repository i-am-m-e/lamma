import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { clipUrl, lineClip, phraseClip } from './clips';

class FakeAudio extends EventTarget {
  static made: FakeAudio[] = [];
  static playResult: () => Promise<void> = () => Promise.resolve();
  paused = true;
  ended = false;
  src = '';
  constructor() {
    super();
    FakeAudio.made.push(this);
  }
  play() {
    this.paused = false;
    return FakeAudio.playResult();
  }
  pause() {
    this.paused = true;
  }
}

/** A fresh copy of the player each test, since it keeps one audio element for the whole visit. */
async function player() {
  vi.resetModules();
  return import('./player');
}

beforeEach(() => {
  vi.stubEnv('BASE_URL', '/lamma/'); // the GitHub Pages base; tests otherwise run at /
  vi.stubGlobal('Audio', FakeAudio);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  FakeAudio.made = [];
  FakeAudio.playResult = () => Promise.resolve();
});

test('clip urls include the site base and the speed', () => {
  expect(clipUrl(phraseClip('u1-x'), 's')).toBe('/lamma/audio/p/u1-x.s.mp3');
  expect(clipUrl(lineClip('u1-dlg', 'l03'), 'n')).toBe('/lamma/audio/d/u1-dlg/l03.n.mp3');
});

test('play reuses one audio element, switching it to the new clip', async () => {
  const { play } = await player();
  expect(await play('p/a', 'n')).toBe(true);
  expect(await play('p/b', 's')).toBe(true);
  expect(FakeAudio.made).toHaveLength(1);
  expect(FakeAudio.made[0].src).toBe('/lamma/audio/p/b.s.mp3');
});

test('play resolves false (never throws) when the phone refuses to play', async () => {
  const { play } = await player();
  FakeAudio.playResult = () => Promise.reject(new DOMException('needs a tap', 'NotAllowedError'));
  expect(await play('p/a', 'n')).toBe(false);
});

test('play resolves false when audio cannot even be created', async () => {
  vi.stubGlobal(
    'Audio',
    class {
      constructor() {
        throw new Error('no audio');
      }
    },
  );
  const { play } = await player();
  expect(await play('p/a', 'n')).toBe(false);
});

test('playToEnd waits for the end, reports a load error as false, and is cut short by the next clip', async () => {
  const { playToEnd, play } = await player();
  const finished = playToEnd('p/a', 'n');
  await Promise.resolve();
  FakeAudio.made[0].dispatchEvent(new Event('ended'));
  expect(await finished).toBe(true);

  const broken = playToEnd('p/missing', 'n');
  await Promise.resolve();
  FakeAudio.made[0].dispatchEvent(new Event('error'));
  expect(await broken).toBe(false);

  const interrupted = playToEnd('p/long', 'n');
  await play('p/other', 'n');
  expect(await interrupted).toBe(false);
});

test('playToEnd gives up when the phone pauses the clip, but not at its natural end or on a stale pause', async () => {
  const { playToEnd } = await player();
  const settled = async (p: Promise<boolean>) => Promise.race([p, new Promise((r) => setTimeout(() => r('waiting'), 0))]);

  // The screen locks or a call comes in: the phone pauses the clip and no 'ended' ever comes.
  const locked = playToEnd('p/a', 'n');
  await Promise.resolve();
  const a = FakeAudio.made[0];
  a.paused = true;
  a.dispatchEvent(new Event('pause'));
  expect(await settled(locked)).toBe(false);

  // Starting a clip pauses the last one; that 'pause' arrives after the new clip has started.
  const next = playToEnd('p/b', 'n');
  a.dispatchEvent(new Event('pause'));
  expect(await settled(next)).toBe('waiting');

  // At the end the browser sends 'pause' and then 'ended'.
  a.paused = true;
  a.ended = true;
  a.dispatchEvent(new Event('pause'));
  a.dispatchEvent(new Event('ended'));
  expect(await settled(next)).toBe(true);
});

test('unlockAudio plays a silent sound on the shared element and never throws', async () => {
  const { unlockAudio, play } = await player();
  unlockAudio();
  expect(FakeAudio.made).toHaveLength(1);
  expect(FakeAudio.made[0].src).toMatch(/^data:audio/);
  await play('p/a', 'n');
  expect(FakeAudio.made).toHaveLength(1);
  vi.stubGlobal('Audio', undefined);
  const fresh = await player();
  expect(() => fresh.unlockAudio()).not.toThrow();
});

test('unlocking on the same tap as a real Play does not stop the real clip', async () => {
  const { unlockAudio, play } = await player();
  unlockAudio();
  const playing = play('p/a', 'n');
  await playing;
  await new Promise((r) => setTimeout(r, 0));
  expect(FakeAudio.made[0].src).toBe('/lamma/audio/p/a.n.mp3');
  expect(FakeAudio.made[0].paused).toBe(false);
});
