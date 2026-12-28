import { fireEvent, screen, within } from '@testing-library/preact';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { content } from '../content';
import { buildGrammar } from '../practice/grammar';
import { mulberry32 } from '../practice/rng';
import { GrammarScreen } from './Grammar';
import { renderWithApp } from './testing';

class FakeAudio extends EventTarget {
  static played: string[] = [];
  src = '';
  play() {
    FakeAudio.played.push(this.src);
    return Promise.resolve();
  }
  pause() {}
}
beforeAll(() => {
  vi.stubGlobal('Audio', FakeAudio);
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});
afterAll(() => vi.unstubAllGlobals());
afterEach(() => {
  FakeAudio.played = [];
  location.hash = '';
});

const SEED = 3;

test('the menu lists the topics', () => {
  renderWithApp(<GrammarScreen />, { content });
  expect(screen.getByRole('heading', { name: 'How Arabic works' })).toBeTruthy();
  expect(screen.getByRole('link', { name: /Letters you write but don't say/ }).getAttribute('href')).toBe('#/grammar/silent');
  expect(screen.getByRole('link', { name: /When "el" changes/ }).getAttribute('href')).toBe('#/grammar/el');
});

test('a topic shows its rules with phrases to play', async () => {
  renderWithApp(<GrammarScreen topic="silent" />, { content });
  expect(screen.getByRole('heading', { name: "Letters you write but don't say" })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Play shwayya' }));
  await Promise.resolve();
  expect(FakeAudio.played[0]).toContain('u8-shwayya');
});

test('Arabic words inside the English stay whole', () => {
  const { container } = renderWithApp(<GrammarScreen topic="el" />, { content });
  expect([...container.querySelectorAll('bdi')].some((b) => b.textContent === 'ال')).toBe(true);
});

test('the questions run to a score, and the topic is ticked off', () => {
  const topic = content.grammar[1];
  const app = renderWithApp(<GrammarScreen topic="el" seed={SEED} />, { content });
  fireEvent.click(screen.getByRole('button', { name: 'Try 6 quick questions' }));
  for (const q of buildGrammar(topic, content, mulberry32(SEED))) {
    // The sound would give the answer away, so nothing plays until she has answered.
    expect(FakeAudio.played).toEqual([]);
    const choices = within(screen.getByRole('group', { name: 'Choices' })).getAllByRole('button');
    fireEvent.click(choices[q.answer]);
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    FakeAudio.played = [];
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  }
  expect(screen.getByRole('heading', { name: '6 of 6 right first try' })).toBeTruthy();
  expect(app.progress().seen['grammar:el']).toBe(true);
});

test('an unknown topic falls back to the menu', () => {
  renderWithApp(<GrammarScreen topic="nope" />, { content });
  expect(screen.getByRole('heading', { name: 'How Arabic works' })).toBeTruthy();
});
