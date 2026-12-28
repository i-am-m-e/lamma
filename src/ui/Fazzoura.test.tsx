import { fireEvent, screen } from '@testing-library/preact';
import { beforeAll, expect, test, vi } from 'vitest';
import { content } from '../content';
import { recorded } from '../audio/recorded';
import { defaultProgress, type Progress } from '../domain/progress';
import { FazzouraLink, FazzouraScreen } from './Fazzoura';
import { renderWithApp } from './testing';

beforeAll(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});

const TODAY = '2026-12-28';
const [first] = content.fazzouras;
const show = (ui: preact.ComponentChildren, change: Partial<Progress> = {}) =>
  renderWithApp(ui, { content, today: TODAY, progress: { ...defaultProgress(), xpByDay: { [TODAY]: 10 }, ...change } });

test('a guess shows the answer, the story and a line to say, and keeps it with the day', () => {
  const app = show(<FazzouraScreen today />);
  expect(screen.getByRole('heading', { name: first.ask })).toBeTruthy();
  expect(screen.queryByText(first.story)).toBeNull();
  expect(screen.queryByRole('link', { name: /Learn more/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: first.options[0] }));
  expect(screen.getByText("You got it!")).toBeTruthy();
  expect(screen.getByText(first.story)).toBeTruthy();
  expect(screen.getByText(first.say.tr)).toBeTruthy();
  expect(screen.getByText(first.say.ar)).toBeTruthy();
  expect(app.progress().fazzouras).toEqual({ [first.id]: TODAY });
  expect(app.progress().xpByDay).toEqual({ [TODAY]: 10 });
  const more = screen.getByRole('link', { name: `Learn more at ${first.source.name}, opens a new page` });
  expect(more.getAttribute('href')).toBe(first.source.url);
  expect(more.getAttribute('target')).toBe('_blank');
  expect(more.getAttribute('rel')).toBe('noopener noreferrer');
});

test('the line to say has play buttons once it is recorded, and none before', () => {
  const before = new Set(recorded);
  try {
    recorded.clear();
    const { unmount } = show(<FazzouraScreen today />, { fazzouras: { [first.id]: TODAY } });
    expect(screen.queryByRole('button', { name: /^Play/ })).toBeNull();
    unmount();
    recorded.add(`f/${first.id}`);
    show(<FazzouraScreen today />, { fazzouras: { [first.id]: TODAY } });
    expect(screen.getByRole('button', { name: `Play ${first.say.tr}` })).toBeTruthy();
    expect(screen.getByRole('button', { name: `Play ${first.say.tr} slowly` })).toBeTruthy();
  } finally {
    recorded.clear();
    before.forEach((id) => recorded.add(id));
  }
});

test('a video loads nothing from YouTube until she taps it, then plays in the card', () => {
  const { container } = show(<FazzouraScreen today />, { fazzouras: { [first.id]: TODAY } });
  expect(container.querySelector('iframe')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: `Listen: ${first.videos[0].title}` }));
  const player = screen.getByTitle(first.videos[0].title) as HTMLIFrameElement;
  expect(player.src).toBe(`https://www.youtube-nocookie.com/embed/${first.videos[0].youtube}?autoplay=1&playsinline=1&rel=0`);
  expect(player.getAttribute('allow')).toContain('autoplay');
  expect(screen.getByRole('link', { name: 'Open in YouTube' }).getAttribute('href')).toBe(
    `https://www.youtube.com/watch?v=${first.videos[0].youtube}`,
  );
});

test("next to the videos are YouTube's terms and Google's privacy policy, before and while one plays", () => {
  show(<FazzouraScreen today />, { fazzouras: { [first.id]: TODAY } });
  const links = () => [screen.getByRole('link', { name: "YouTube's Terms" }), screen.getByRole('link', { name: "Google's Privacy Policy" })].map((a) => a.getAttribute('href'));
  const right = ['https://www.youtube.com/t/terms', 'https://policies.google.com/privacy'];
  expect(links()).toEqual(right);
  fireEvent.click(screen.getByRole('button', { name: `Listen: ${first.videos[0].title}` }));
  expect(links()).toEqual(right);
});

test('the derby has a win for each team, and starting one closes the other', () => {
  const derby = content.fazzouras.find((f) => f.id === 'ahly-zamalek')!;
  const { container } = show(<FazzouraScreen today />, { fazzouras: { [derby.id]: TODAY } });
  fireEvent.click(screen.getByRole('button', { name: 'Watch: Ahly win, 2020' }));
  expect(screen.getByTitle('Ahly win, 2020')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Watch: Zamalek win, 2024' }));
  expect(screen.getByTitle('Zamalek win, 2024')).toBeTruthy();
  expect(container.querySelectorAll('iframe')).toHaveLength(1);
  expect(screen.getByRole('button', { name: 'Watch: Ahly win, 2020' })).toBeTruthy();
});

test('a riddle without a video has no Listen or Watch button', () => {
  const plain = content.fazzouras.find((f) => !f.videos.length)!;
  show(<FazzouraScreen today />, { fazzouras: { [plain.id]: TODAY } });
  expect(screen.getByText(plain.story)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^(Listen|Watch)/ })).toBeNull();
});

test('a wrong guess is gentle, still opens it, and counts nothing', () => {
  const app = show(<FazzouraScreen today />);
  fireEvent.click(screen.getByRole('button', { name: first.options[1] }));
  expect(screen.getByText('Good guess. It was:')).toBeTruthy();
  expect(screen.getByText(first.story)).toBeTruthy();
  expect(app.progress().fazzouras).toEqual({ [first.id]: TODAY });
});

test("opened earlier today: it shows the answer again, not tomorrow's riddle", () => {
  show(<FazzouraScreen today />, { fazzouras: { [first.id]: TODAY } });
  expect(screen.getByRole('heading', { name: first.ask })).toBeTruthy();
  expect(screen.getByText(first.story)).toBeTruthy();
});

test('the collection lists opened ones only, and says how to get the next', () => {
  show(<FazzouraScreen />, { fazzouras: { [first.id]: '2026-12-20' }, xpByDay: {} });
  expect(screen.getByText(first.ask)).toBeTruthy();
  expect(screen.queryByText(content.fazzouras[1].ask)).toBeNull();
  expect(screen.getByText('1 of 20 opened')).toBeTruthy();
  expect(screen.getByText(/Finish a lesson, chat or review/)).toBeTruthy();
});

test("the address for today's shows the collection while it's still closed", () => {
  show(<FazzouraScreen today />, { xpByDay: {} });
  expect(screen.queryByText(first.ask)).toBeNull();
  expect(screen.getByRole('heading', { name: 'Fazzoura of the day' })).toBeTruthy();
});

test('the link is there only while one is waiting', () => {
  const { unmount } = show(<FazzouraLink />);
  expect(screen.getByRole('link', { name: /Today's fazzoura/ }).getAttribute('href')).toBe('#/fazzoura/today');
  unmount();
  show(<FazzouraLink />, { fazzouras: { [first.id]: TODAY } });
  expect(screen.queryByRole('link')).toBeNull();
});

test('a food riddle links to a recipe; the others have none', () => {
  const food = content.fazzouras.filter((f) => f.recipe);
  expect(food.map((f) => f.id)).toEqual(['koshari', 'molokheyya']); // never feseekh: made at home it can cause botulism
  show(<FazzouraScreen />, { fazzouras: { [food[0].id]: TODAY, [first.id]: TODAY } });
  const links = screen.getAllByRole('link', { name: /recipe/ });
  expect(links).toHaveLength(1);
  expect(links[0].textContent).toContain(`Make it at home: ${food[0].recipe!.name}`);
  expect(links[0].getAttribute('href')).toBe(food[0].recipe!.url);
  expect(links[0].getAttribute('target')).toBe('_blank');
});
