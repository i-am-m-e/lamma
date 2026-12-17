import { cleanup, screen } from '@testing-library/preact';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import castYaml from '../../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../../content/load';
import { renderWithApp } from '../testing';
import { Choice } from './Choice';

class FakeAudio extends EventTarget {
  src = '';
  play() {
    return Promise.resolve();
  }
  pause() {}
}
beforeAll(() => vi.stubGlobal('Audio', FakeAudio));
afterAll(() => vi.unstubAllGlobals());

const c = buildContent(castYaml, [miniYaml]);
const q = { kind: 'listen' as const, phraseId: 'u1-hamdulillah', options: ['Thank God (I’m fine)', 'How are you?', 'Goodbye'], answer: 0 };

test('listening: the Arabic stays hidden until she answers, and the card says so', () => {
  renderWithApp(<Choice q={q} answered={false} onAnswer={() => {}} />, { content: c });
  expect(screen.getByText('Arabic shows after you answer')).toBeTruthy();
  expect(screen.queryByText('الحمد لله')).toBeNull();
  cleanup();
  renderWithApp(<Choice q={q} answered onAnswer={() => {}} />, { content: c });
  expect(screen.queryByText('Arabic shows after you answer')).toBeNull();
});
