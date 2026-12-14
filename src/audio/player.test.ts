import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { clipUrl, lineClip, phraseClip } from './clips';
import { play, playToEnd } from './player';

class FakeAudio extends EventTarget {
  static made: FakeAudio[] = [];
  static playResult: () => Promise<void> = () => Promise.resolve();
  paused = true;
  constructor(public src: string) {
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

beforeEach(() => {
  vi.stubEnv('BASE_URL', '/lamma/'); // the GitHub Pages base; tests otherwise run at /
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

test('play resolves true and stops the clip that was playing', async () => {
  vi.stubGlobal('Audio', FakeAudio);
  expect(await play('p/a', 'n')).toBe(true);
  expect(await play('p/b', 's')).toBe(true);
  expect(FakeAudio.made[0].paused).toBe(true);
  expect(FakeAudio.made[1].src).toBe('/lamma/audio/p/b.s.mp3');
});

test('play resolves false (never throws) when the phone refuses to play', async () => {
  vi.stubGlobal('Audio', FakeAudio);
  FakeAudio.playResult = () => Promise.reject(new DOMException('needs a tap', 'NotAllowedError'));
  expect(await play('p/a', 'n')).toBe(false);
});

test('play resolves false when audio cannot even be created', async () => {
  vi.stubGlobal('Audio', class { constructor() { throw new Error('no audio'); } });
  expect(await play('p/a', 'n')).toBe(false);
});

test('playToEnd waits for the clip to finish, and reports a load error as false', async () => {
  vi.stubGlobal('Audio', FakeAudio);
  const finished = playToEnd('p/a', 'n');
  await Promise.resolve();
  FakeAudio.made[0].dispatchEvent(new Event('ended'));
  expect(await finished).toBe(true);

  const broken = playToEnd('p/missing', 'n');
  await Promise.resolve();
  FakeAudio.made[1].dispatchEvent(new Event('error'));
  expect(await broken).toBe(false);
});
