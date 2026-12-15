import { fireEvent, render, screen } from '@testing-library/preact';
import { act } from 'preact/test-utils';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { AudienceTag, MainButton, PlayButton, SpeedSwitch } from './kit';
import { renderWithApp } from './testing';

class FakeAudio extends EventTarget {
  static made: FakeAudio[] = [];
  paused = true;
  src = '';
  constructor() {
    super();
    FakeAudio.made.push(this);
  }
  play() {
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
}

beforeAll(() => vi.stubGlobal('Audio', FakeAudio));
afterAll(() => vi.unstubAllGlobals());

const c = buildContent(castYaml, [miniYaml]);

test('PlayButton shows it is playing until its clip ends', async () => {
  renderWithApp(<PlayButton clip="p/u1-ezzayek" />, { content: c });
  const button = screen.getByRole('button', { name: 'Play' });
  expect(button.hasAttribute('data-playing')).toBe(false);
  await act(async () => {
    fireEvent.click(button);
  });
  expect(button.hasAttribute('data-playing')).toBe(true);
  await act(async () => {
    FakeAudio.made[0].dispatchEvent(new Event('ended'));
  });
  expect(button.hasAttribute('data-playing')).toBe(false);
});

test('MainButton stays disabled until it is enabled', () => {
  const onClick = vi.fn();
  const { rerender } = render(<MainButton label="Check" disabled onClick={onClick} />);
  // Browsers never deliver a tap to a disabled button (jsdom would), so check the state itself.
  expect((screen.getByRole('button', { name: 'Check' }) as HTMLButtonElement).disabled).toBe(true);
  rerender(<MainButton label="Check" onClick={onClick} />);
  expect((screen.getByRole('button', { name: 'Check' }) as HTMLButtonElement).disabled).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
  expect(onClick).toHaveBeenCalledOnce();
});

test('AudienceTag gives each audience one label and one colour class', () => {
  render(
    <>
      <AudienceTag to="f" />
      <AudienceTag to="m" />
      <AudienceTag to="pl" />
    </>,
  );
  expect(screen.getByText('To a woman').closest('.aud')!.className).toBe('aud aud-f');
  expect(screen.getByText('To a man').closest('.aud')!.className).toBe('aud aud-m');
  expect(screen.getByText('To a group').closest('.aud')!.className).toBe('aud aud-pl');
});

test('SpeedSwitch marks the chosen speed and reports a change', () => {
  const onChange = vi.fn();
  render(<SpeedSwitch value="s" onChange={onChange} />);
  expect(screen.getByRole('button', { name: /Slow/ }).getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByRole('button', { name: 'Natural' }).getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(screen.getByRole('button', { name: 'Natural' }));
  expect(onChange).toHaveBeenCalledWith('n');
});
