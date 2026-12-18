import { render, screen, within } from '@testing-library/preact';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { defaultProgress, type Progress } from '../domain/progress';
import type { Card } from '../domain/srs';
import { PhrasesScreen } from './Phrases';
import { Pips } from './Pips';
import { renderWithApp } from './testing';

beforeAll(() => vi.stubGlobal('Audio', class extends EventTarget {}));
afterAll(() => vi.unstubAllGlobals());

const c = buildContent(castYaml, [miniYaml]);
const TODAY = '2026-12-14';
const at = (s: number, over: Partial<Card> = {}): Card => ({ box: 1, due: '2026-12-30', seen: 3, wrong: 0, s, d: 5, r: '2026-12-10', ...over });

test('pips: 1 to 4 filled by stage, dimmed while due', () => {
  render(<Pips n={3} />);
  const pips = screen.getByRole('img', { name: 'Strong' });
  expect(pips.querySelectorAll('.pip.on')).toHaveLength(3);
  expect(pips.querySelectorAll('.pip')).toHaveLength(4);
  render(<Pips n={1} dim />);
  expect(screen.getByRole('img', { name: 'Learning, due for review' }).classList.contains('dim')).toBe(true);
  render(<Pips n={0} />);
  expect(screen.getByRole('img', { name: 'Not met yet' }).querySelectorAll('.pip.on')).toHaveLength(0);
});

test("a unit's phrases, by lesson, each with its strength, a play button and a tricky mark", () => {
  const progress: Progress = {
    ...defaultProgress(),
    cards: {
      'u1-ezzayek': at(30),
      'u1-hamdulillah': at(5, { due: '2026-12-13' }),
      'u1-da-nourek': at(1.5, { wrong: 3 }),
    },
  };
  renderWithApp(<PhrasesScreen unit={1} />, { content: c, progress, today: TODAY });
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Unit 1 · The greeting round');
  expect(screen.getByText('1/6 strong')).toBeTruthy();
  expect(screen.getByRole('link', { name: '← Home' }).getAttribute('href')).toBe('#/');
  const arriving = screen.getByRole('region', { name: 'Arriving' });
  expect(within(arriving).getAllByRole('listitem')).toHaveLength(4);
  const row = (en: string | RegExp) => screen.getByText(en).closest('li') as HTMLElement;
  expect(within(row('How are you? (to a woman)')).getByRole('img', { name: 'Strong' })).toBeTruthy();
  expect(within(row("Thank God (I'm fine)")).getByRole('img', { name: 'Growing, due for review' })).toBeTruthy();
  expect(within(row('How are you? (to a man)')).getByRole('img', { name: 'Not met yet' })).toBeTruthy();
  expect(within(row(/^That's your light/)).getByText('Tricky')).toBeTruthy();
  expect(within(row('How are you? (to a woman)')).queryByText('Tricky')).toBeNull();
  expect(within(row('How are you? (to a woman)')).getByRole('button', { name: /Play/ })).toBeTruthy();
});

test('an unknown unit says so instead of crashing', () => {
  renderWithApp(<PhrasesScreen unit={9} />, { content: c });
  expect(screen.getByText(/couldn't find that unit/)).toBeTruthy();
});
