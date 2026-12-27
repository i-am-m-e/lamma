import { fireEvent, screen, within } from '@testing-library/preact';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { defaultProgress } from '../domain/progress';
import { PhraseCard } from './PhraseCard';
import { renderWithApp } from './testing';

class FakeAudio extends EventTarget {
  static last = '';
  src = '';
  play() {
    FakeAudio.last = this.src;
    return Promise.resolve();
  }
  pause() {}
}

beforeAll(() => vi.stubGlobal('Audio', FakeAudio));
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  FakeAudio.last = '';
});

const c = buildContent(castYaml, [miniYaml]);
const SET = ['u1-ezzayek', 'u1-ezzayak', 'u1-ezzayoko'];

test('a woman/man/group set is one card with a switch that shows and plays each form', async () => {
  renderWithApp(<PhraseCard item={SET} autoPlay />, { content: c });
  const who = screen.getByRole('group', { name: 'Who are you talking to?' });
  expect(within(who).getByRole('button', { name: 'Woman' }).getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByText('To a woman')).toBeTruthy();
  expect(screen.getByText('ezzayek?')).toBeTruthy();
  fireEvent.click(within(who).getByRole('button', { name: 'Man' }));
  expect(screen.getByText('To a man')).toBeTruthy();
  expect(screen.getByText('ezzayak?')).toBeTruthy();
  await Promise.resolve();
  expect(FakeAudio.last).toMatch(/p\/u1-ezzayak\.s\.mp3$/);
});

test('a single phrase shows who it is for, with no switch', () => {
  renderWithApp(<PhraseCard item={['u1-hamdulillah']} />, { content: c });
  expect(screen.getByText('To anyone')).toBeTruthy();
  expect(screen.queryByRole('group', { name: 'Who are you talking to?' })).toBeNull();
});

test('new phrases play slow by default, and the switch changes her speed', () => {
  const app = renderWithApp(<PhraseCard item={['u1-hamdulillah']} />, { content: c });
  expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
  expect(screen.getByRole('button', { name: /Slow/ }).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'Natural' }));
  expect(app.progress().settings.speed).toBe('n');
});

test('choosing Natural right after the card plays itself, then Play, plays natural', async () => {
  renderWithApp(<PhraseCard item={['u1-hamdulillah']} autoPlay />, { content: c });
  await Promise.resolve();
  expect(FakeAudio.last).toMatch(/p\/u1-hamdulillah\.s\.mp3$/);
  fireEvent.click(screen.getByRole('button', { name: 'Natural' }));
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  await Promise.resolve();
  expect(FakeAudio.last).toMatch(/p\/u1-hamdulillah\.n\.mp3$/);
});

test('with Natural chosen, Play right after the card plays itself is natural, and so is every tap after', async () => {
  const progress = defaultProgress();
  progress.settings.speed = 'n';
  renderWithApp(<PhraseCard item={['u1-hamdulillah']} autoPlay />, { content: c, progress });
  await Promise.resolve();
  expect(FakeAudio.last).toMatch(/p\/u1-hamdulillah\.n\.mp3$/);
  for (let tap = 0; tap < 3; tap++) {
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    await Promise.resolve();
    expect(FakeAudio.last).toMatch(/p\/u1-hamdulillah\.n\.mp3$/);
  }
});

test('"Sounds off" shows only in checking mode, and flags the clip', () => {
  const { unmount } = renderWithApp(<PhraseCard item={['u1-hamdulillah']} />, { content: c });
  expect(screen.queryByRole('button', { name: /Sounds off/ })).toBeNull();
  unmount();
  const checking = defaultProgress();
  checking.settings.checking = true;
  const app = renderWithApp(<PhraseCard item={['u1-hamdulillah']} />, { content: c, progress: checking });
  fireEvent.click(screen.getByRole('button', { name: /Sounds off/ }));
  expect(app.progress().flags['p/u1-hamdulillah']).toEqual({ soundsOff: true });
});

test('the tap-a-word tip shows on the first card only', () => {
  const app = renderWithApp(<PhraseCard item={['u1-hamdulillah']} />, { content: c });
  expect(screen.getByText(/Tap any Arabic word/)).toBeTruthy();
  const seen = app.progress();
  const { unmount } = renderWithApp(<PhraseCard item={['u1-nawwarti']} />, { content: c, progress: seen });
  expect(screen.getAllByText(/Tap any Arabic word/)).toHaveLength(1);
  unmount();
});
