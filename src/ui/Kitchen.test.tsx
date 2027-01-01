import { act, fireEvent, screen, within } from '@testing-library/preact';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { recorded } from '../audio/recorded';
import { stopAudio } from '../audio/player';
import { buildContent } from '../content/load';
import type { Content } from '../content/types';
import { defaultProgress, type Progress, type Settings } from '../domain/progress';
import { ITEMS, KITCHEN, kitchenClips, kitchenSay, type DishId, type Item } from '../practice/kitchen';
import { CookbookScreen } from './Cookbook';
import { Home } from './Home';
import { KitchenLink, KitchenScreen } from './Kitchen';
import { LessonsScreen } from './Lessons';
import * as music from '../audio/music';
import { SufraScreen } from './Sufra';
import { renderWithApp } from './testing';

/** Each clip "ends" straight away. `fails` stands for a phone that won't play. */
class FakeAudio extends EventTarget {
  static played: string[] = [];
  static fails = false;
  src = '';
  paused = true;
  ended = false;
  play() {
    if (FakeAudio.fails) return Promise.reject(new Error('blocked'));
    FakeAudio.played.push(/audio\/(.+)\.mp3/.exec(this.src)?.[1] ?? this.src);
    queueMicrotask(() => this.dispatchEvent(new Event('ended')));
    return Promise.resolve();
  }
  pause() {}
}

const file = (f: string) => readFileSync(`content/${f}`, 'utf8');
const c: Content = buildContent(file('cast.yaml'), Array.from({ length: 12 }, (_, i) => file(`units/u${i + 1}.yaml`)), '', '', '', '', '', file('kitchen.yaml'));
const TODAY = '2026-12-30';

function finished(upTo: number, more: Partial<Progress> = {}, settings: Partial<Settings> = {}): Progress {
  const p = defaultProgress();
  const units = c.units.filter((u) => u.n <= upTo);
  return {
    ...p,
    lessonsDone: Object.fromEntries(units.flatMap((u) => u.lessons.map((l) => [l.id, TODAY]))),
    dialoguesDone: Object.fromEntries(units.map((u) => [u.dialogue!.id, TODAY])),
    settings: { ...p.settings, ...settings },
    ...more,
  };
}

const before = new Set(recorded);
beforeAll(() => {
  vi.stubGlobal('Audio', FakeAudio);
  for (const d of KITCHEN) kitchenClips(d.id).forEach((id) => recorded.add(id));
});
afterAll(() => {
  vi.unstubAllGlobals();
  recorded.clear();
  before.forEach((id) => recorded.add(id));
});
beforeEach(() => {
  vi.useFakeTimers();
  FakeAudio.played = [];
  FakeAudio.fails = false;
});
afterEach(() => {
  stopAudio();
  vi.useRealTimers();
});

const settle = (ms = 1500) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const cook = async (dish: DishId, progress = finished(12)) => {
  const app = renderWithApp(<KitchenScreen dish={dish} />, { content: c, progress, today: TODAY });
  const start = screen.queryByRole('button', { name: 'Start' });
  if (start) fireEvent.click(start);
  await settle();
  return app;
};
const shelf = () => screen.getByRole('group', { name: 'Ingredients' });
const add = (...items: Item[]) => items.forEach((i) => fireEvent.click(within(shelf()).getByRole('button', { name: ITEMS[i] })));
const inside = () => screen.queryAllByRole('button', { name: /^Take out: / }).map((b) => b.getAttribute('aria-label')!.slice('Take out: '.length));
const serve = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Here you go' }));
  await settle();
};
const press = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
  await settle();
};
const tr = (id: string) => kitchenSay(c, id).tr;

/** What to put in for the order just played. */
const ANSWERS: Record<string, Item[]> = {
  'want-tea': ['tea'],
  dina: ['tea', 'mint'],
  mai: ['tea', 'sugar'],
  samia: ['tea', 'sugar', 'sugar'],
  hany: ['tea', 'sugar', 'sugar', 'sugar'],
  karim: ['tea', 'mint'],
  salma: ['tea', 'sugar'],
  broth: ['broth'],
  salt: ['salt', 'salt'],
  leaves: ['molokhia', 'molokhia', 'molokhia'],
  garlic: ['garlic', 'coriander'],
  serve: ['rice', 'chicken'],
};
const order = () => FakeAudio.played.map((p) => /^k\/(.+)\.[ns]$/.exec(p)?.[1]).findLast((id) => id && id in ANSWERS)!;

test('Tata says it, and the screen gives nothing away: no words, no names on things, no numbers', async () => {
  const { container } = await cook('tea');
  expect(FakeAudio.played).toEqual(['k/want-tea.s']);
  expect(screen.getByText('What does Tata want?')).toBeTruthy();
  expect(container.textContent).not.toContain(tr('want-tea'));
  expect(shelf().textContent).toBe('');
  expect(within(shelf()).getAllByRole('button')).toHaveLength(6);
});

test('all four glasses, by ear: each is praised, and the tea goes on the table', async () => {
  const app = await cook('tea');
  for (let glass = 1; glass <= 4; glass++) {
    const id = order();
    add(...ANSWERS[id]);
    await serve();
    expect(FakeAudio.played.at(-1)).toBe('k/right.s');
    expect(screen.getByText('You got that by ear.')).toBeTruthy();
    expect(screen.getByText(kitchenSay(c, id).en)).toBeTruthy(); // now she can see what it was
    await press(glass < 4 ? 'Next glass' : 'All done');
  }
  expect(app.progress().kitchen).toEqual({ tea: { day: TODAY, n: 1 } });
  expect(app.progress().xpByDay).toEqual({});
  expect(FakeAudio.played.at(-1)).toBe('k/best-tea.s');
  expect(screen.getByText('You got all four by ear.')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Put it on the table' }).getAttribute('href')).toBe('#/sufra/tea');
});

test('a wrong thing goes back to its place with a tease, and what was right stays in', async () => {
  await cook('tea');
  add('salt', 'tea');
  expect(inside()).toEqual([ITEMS.salt, ITEMS.tea]);
  await serve();
  expect(FakeAudio.played.at(-1)).toBe('k/salt-tea.s');
  expect(screen.getByText(tr('salt-tea'))).toBeTruthy();
  expect(inside()).toEqual([ITEMS.tea]);
  await serve();
  expect(FakeAudio.played.at(-1)).toBe('k/right.s');
  expect(screen.queryByText('You got that by ear.')).toBeNull();
});

test('the tease gives way to the question again as soon as she carries on', async () => {
  await cook('tea');
  add('onion');
  await serve();
  expect(screen.getByText(tr('lunch'))).toBeTruthy();
  add('tea');
  expect(screen.queryByText(tr('lunch'))).toBeNull();
  expect(screen.getByText('What does Tata want?')).toBeTruthy();
});

test('every picture is there, and together they stay light', () => {
  const names = [...Object.keys(ITEMS), 'glass-empty', 'glass-tea', 'glass-mint', 'pot-empty', 'pot-broth', 'pot-molokhia', 'pot-garlic', 'plate', 'backdrop', 'wood'];
  const files = names.map((n) => `public/art/kitchen-${n}.webp`);
  expect(files.filter((f) => !existsSync(f))).toEqual([]);
  expect(files.reduce((sum, f) => sum + statSync(f).size, 0)).toBeLessThan(700_000);
});

test('once she is right, the ingredients rest and only the way on is left to press', async () => {
  await cook('tea');
  add('tea');
  await serve();
  expect(shelf().hasAttribute('inert')).toBe(true);
  expect(screen.queryByRole('button', { name: 'Here you go' })).toBeNull();
});

test('she can hear the order again at any time', async () => {
  await cook('tea');
  await press('Hear it again');
  expect(FakeAudio.played).toEqual(['k/want-tea.s', 'k/want-tea.s']);
});

test('tapping something that went in takes it out; a thing used once waits until then', async () => {
  await cook('tea');
  const mint = within(shelf()).getByRole('button', { name: ITEMS.mint });
  add('mint', 'mint');
  expect(inside()).toEqual([ITEMS.mint]);
  expect(mint.getAttribute('aria-disabled')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: `Take out: ${ITEMS.mint}` }));
  expect(inside()).toEqual([]);
  expect(mint.getAttribute('aria-disabled')).toBe('false');
  add('sugar', 'sugar', 'sugar', 'sugar', 'sugar', 'sugar');
  expect(inside()).toHaveLength(5);
});

test('there is nothing to hand over until something is in', async () => {
  await cook('tea');
  expect((screen.getByRole('button', { name: 'Here you go' }) as HTMLButtonElement).disabled).toBe(true);
  add('tea');
  expect((screen.getByRole('button', { name: 'Here you go' }) as HTMLButtonElement).disabled).toBe(false);
});

test('"Show the words" shows the Arabic and the helper letters; then it was not by ear', async () => {
  await cook('tea');
  await press('Show the words');
  expect(screen.getByText(kitchenSay(c, 'want-tea').ar)).toBeTruthy();
  expect(screen.getByText(tr('want-tea'))).toBeTruthy();
  expect(screen.queryByText(kitchenSay(c, 'want-tea').en)).toBeNull();
  add('tea');
  await serve();
  expect(screen.queryByText('You got that by ear.')).toBeNull();
});

test('the helper letters follow her setting', async () => {
  await cook('tea', finished(12, {}, { helper: 'off' }));
  await press('Show the words');
  expect(screen.getByText(kitchenSay(c, 'want-tea').ar)).toBeTruthy();
  expect(screen.queryByText(tr('want-tea'))).toBeNull();
});

test('she never gets stuck: after two misses the words show, after three the meaning', async () => {
  await cook('tea');
  const miss = async () => {
    add('mint');
    await serve();
    await press('Hear it again');
  };
  await miss();
  expect(screen.queryByText(tr('want-tea'))).toBeNull();
  await miss();
  expect(screen.getByText(tr('want-tea'))).toBeTruthy();
  expect(screen.queryByText(kitchenSay(c, 'want-tea').en)).toBeNull();
  await miss();
  expect(screen.getByText(kitchenSay(c, 'want-tea').en)).toBeTruthy();
});

test("if the phone won't play her voice, the question stays until she asks for the words, and the speaker is pointed out", async () => {
  FakeAudio.fails = true;
  const { container } = await cook('tea');
  const card = container.querySelector('.kitchen-card')!;
  await settle(6000);
  expect(within(card as HTMLElement).getByText('What does Tata want?')).toBeTruthy();
  expect(card.textContent).not.toContain(tr('want-tea'));
  const hear = screen.getByRole('button', { name: 'Hear it again' });
  expect(hear.closest('.kitchen-quiet')).not.toBeNull();

  // Her tap is what a phone waits for: it plays, and the pointer goes.
  FakeAudio.fails = false;
  fireEvent.click(hear);
  await settle();
  expect(FakeAudio.played.at(-1)).toBe('k/want-tea.s');
  expect(container.querySelector('.kitchen-quiet')).toBeNull();
  expect(card.textContent).not.toContain(tr('want-tea'));
});

test('on a phone that stays silent, every order still waits for her to ask, and can be read', async () => {
  FakeAudio.fails = true;
  const { container } = await cook('tea');
  await press('Show the words');
  expect(container.querySelector('.kitchen-card')!.textContent).toContain(tr('want-tea'));
  add('tea');
  await serve();
  await press('Next glass');
  await settle(6000);
  const card = container.querySelector<HTMLElement>('.kitchen-card')!;
  expect(within(card).getByText(/^What would .+ like\?$/)).toBeTruthy();
  expect(within(card).getByRole('button', { name: 'Show the words' })).toBeTruthy();
});

test("a line Tata opens with stays up long enough to read when the phone won't play it", async () => {
  FakeAudio.fails = true;
  const { container } = renderWithApp(<KitchenScreen dish="molokhia" />, { content: c, progress: finished(12, { kitchen: { molokhia: { day: TODAY, n: 1 } } }), today: TODAY });
  const card = () => container.querySelector('.kitchen-card')!;
  const opening = card().getAttribute('data-about');
  await settle(1500);
  expect(card().getAttribute('data-about')).toBe(opening);
  await settle(3000);
  expect(card().getAttribute('data-about')).toBe('k/broth');
});

test('dragging something into the glass puts it in; letting go anywhere else puts it back', async () => {
  const { container } = await cook('tea');
  const scene = container.querySelector('.kitchen-scene')!;
  scene.getBoundingClientRect = () => ({ left: 0, right: 375, top: 0, bottom: 400, width: 375, height: 400, x: 0, y: 0, toJSON: () => '' });
  const tea = within(shelf()).getByRole('button', { name: ITEMS.tea });
  const drag = (x: number, y: number) => {
    fireEvent.pointerDown(tea, { button: 0, pointerId: 1, clientX: 50, clientY: 500 });
    fireEvent.pointerMove(tea, { pointerId: 1, clientX: 80, clientY: 450 });
    fireEvent.pointerMove(tea, { pointerId: 1, clientX: x, clientY: y });
    fireEvent.pointerUp(tea, { pointerId: 1, clientX: x, clientY: y });
    fireEvent.click(tea, { detail: 1 }); // browsers send this after a drag that ends on the same button
  };
  drag(200, 600);
  expect(inside()).toEqual([]);
  drag(190, 220);
  expect(inside()).toEqual([ITEMS.tea]);
  fireEvent.click(screen.getByRole('button', { name: `Take out: ${ITEMS.tea}` }));
  fireEvent.click(tea); // and an ordinary tap still works
  expect(inside()).toEqual([ITEMS.tea]);
});

test('the molokhia, start to finish: her chat lines around it, the gasp for fun, and a full table', async () => {
  const app = await cook('molokhia');
  expect(FakeAudio.played).toEqual(['d/u12-dlg/l01.s', 'k/broth.s']);
  for (const id of ['broth', 'salt', 'leaves', 'garlic']) {
    expect(order()).toBe(id);
    add(...ANSWERS[id]);
    await serve();
    expect(FakeAudio.played.at(-1)).toBe(id === 'garlic' ? 'k/smell.s' : 'k/right.s');
    await press("What's next?");
  }
  expect(FakeAudio.played.at(-1)).toBe('k/gasp.s');
  expect(screen.queryByRole('group', { name: 'Ingredients' })).toBeNull();
  expect(screen.getByText(/Every Egyptian cook gasps/)).toBeTruthy();
  await press('Gasp!');
  await press("What's next?");
  add('chicken', 'rice');
  await serve();
  await press('All done');
  expect(app.progress().kitchen).toEqual({ molokhia: { day: TODAY, n: 1 } });
  expect(FakeAudio.played.at(-1)).toBe('d/u12-dlg/l11.s');
  expect(screen.getByRole('link', { name: 'Put it on the table' }).getAttribute('href')).toBe('#/sufra/molokhia');
});

test('after the first time it starts straight away, and ends without the table', async () => {
  await cook('tea', finished(12, { kitchen: { tea: { day: '2026-12-20', n: 1 } } }));
  for (let glass = 1; glass <= 4; glass++) {
    add(...ANSWERS[order()]);
    await serve();
    await press(glass < 4 ? 'Next glass' : 'All done');
  }
  expect(screen.queryByRole('link', { name: 'Put it on the table' })).toBeNull();
  expect(screen.getByRole('link', { name: 'Done' }).getAttribute('href')).toBe('#/kitchen');
  await press('Make it again');
  expect(screen.getByText('What does Tata want?')).toBeTruthy();
});

test('what is coming next is a small, true line, never a countdown', async () => {
  await cook('tea', finished(5));
  for (let glass = 1; glass <= 4; glass++) {
    add(...ANSWERS[order()]);
    await serve();
    await press(glass < 4 ? 'Next glass' : 'All done');
  }
  expect(screen.getByText('Next in the kitchen: Molokhia with Tata, once Unit 12 is done.')).toBeTruthy();
});

test('the menu: an open dish is a way in, a closed one says when it opens', () => {
  renderWithApp(<KitchenScreen />, { content: c, progress: finished(5), today: TODAY });
  expect(screen.getByRole('link', { name: /Tea for the guests/ }).getAttribute('href')).toBe('#/kitchen/tea');
  expect(screen.queryByRole('link', { name: /Molokhia/ })).toBeNull();
  expect(screen.getByText('Finish Unit 12 and the big pot comes out.')).toBeTruthy();
});

test('before Unit 5 both dishes say what will open them', () => {
  renderWithApp(<KitchenScreen />, { content: c, progress: finished(4), today: TODAY });
  expect(screen.getByText('Finish Unit 5 and Tata will put the kettle on.')).toBeTruthy();
  expect(screen.getByText('Finish Unit 12 and the big pot comes out.')).toBeTruthy();
});

test('a link to a dish that is not open yet shows the menu', () => {
  renderWithApp(<KitchenScreen dish="molokhia" />, { content: c, progress: finished(5), today: TODAY });
  expect(screen.getByRole('heading', { name: /Tata's Kitchen/ })).toBeTruthy();
});

test('the way in says what is waiting, and is not there before her lines are recorded', () => {
  const show = (p: Progress, fresh = false) => renderWithApp(<KitchenLink fresh={fresh} />, { content: c, progress: p, today: TODAY });
  const text = (p: Progress, fresh = false) => {
    const { container, unmount } = show(p, fresh);
    const t = container.textContent;
    unmount();
    return t;
  };
  const tea = { tea: { day: TODAY, n: 1 } };
  expect(text(finished(4))).toContain('Opens after Unit 5');
  expect(text(finished(5))).toContain('Tea for the guests');
  expect(text(finished(5, { kitchen: tea }))).toContain('1 of 2 made');
  // On Today only while something is open that she hasn't made.
  expect(text(finished(4), true)).toBe('');
  expect(text(finished(5), true)).toContain('Tea for the guests');
  expect(text(finished(5, { kitchen: tea }), true)).toBe('');
  expect(text(finished(12, { kitchen: tea }), true)).toContain('Molokhia with Tata');
  recorded.delete('k/dina');
  try {
    expect(text(finished(5))).toBe('');
  } finally {
    recorded.add('k/dina');
  }
});

test("a quick tap on doesn't let the last glass's steam drift over to the next one", async () => {
  const { container } = await cook('tea');
  add('tea');
  fireEvent.click(screen.getByRole('button', { name: 'Here you go' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next glass' })); // before Tata has finished
  await settle();
  expect(screen.getByText('What would Dina like?')).toBeTruthy();
  expect(container.querySelector('.kitchen-steam')).toBeNull();
});

test('the steam waits until Tata has finished talking', async () => {
  const { container } = await cook('tea');
  add('tea');
  fireEvent.click(screen.getByRole('button', { name: 'Here you go' }));
  expect(container.querySelector('.kitchen-steam')).toBeNull();
  await settle();
  expect(container.querySelector('.kitchen-steam')).toBeTruthy();
});

const made = { tea: { day: TODAY, n: 1 }, molokhia: { day: TODAY, n: 1 } };
const show = (ui: preact.ComponentChildren, progress: Progress) => renderWithApp(ui, { content: c, progress, today: TODAY });

test('what she made sits in the middle of the table, without changing the count of dishes', () => {
  const { container } = show(<SufraScreen />, finished(5, { kitchen: { tea: made.tea } }));
  expect(screen.getByRole('heading', { name: '5 of 12 dishes' })).toBeTruthy();
  const tea = screen.getByRole('button', { name: 'Tea for the guests' });
  expect(screen.queryByRole('button', { name: 'Molokhia with Tata' })).toBeNull();
  expect(container.querySelector('.from-kitchen.arrive')).toBeNull();
  fireEvent.click(tea);
  expect(within(screen.getByRole('region', { name: 'Tea for the guests' })).getByText(tr('best-tea'))).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Koshari' }));
  expect(screen.queryByRole('region', { name: 'Tea for the guests' })).toBeNull();
  expect(screen.getByRole('region', { name: 'Koshari' })).toBeTruthy();
});

test('fresh from the kitchen it lands on the table, and is the one shown', () => {
  const { container } = show(<SufraScreen arriving="molokhia" />, finished(12, { kitchen: made }));
  expect(container.querySelectorAll('.from-kitchen.arrive')).toHaveLength(1);
  expect(within(screen.getByRole('region', { name: 'Molokhia with Tata' })).getByText(tr('smell'))).toBeTruthy();
});

test("the molokhia recipe leads to Tata's kitchen once it is open, and says when she has made it there", () => {
  const link = () => screen.queryByRole('link', { name: /Make it with Tata/ });
  let app = show(<CookbookScreen dish="molokhia" />, finished(5));
  expect(link()).toBeNull();
  app.unmount();
  app = show(<CookbookScreen dish="molokhia" />, finished(12));
  expect(link()!.getAttribute('href')).toBe('#/kitchen/molokhia');
  expect(link()!.textContent).toContain("In Tata's Kitchen, the game");
  app.unmount();
  app = show(<CookbookScreen dish="molokhia" />, finished(12, { kitchen: made }));
  expect(link()!.textContent).toContain('You made it with her on 30 December');
  expect(screen.getByRole('button', { name: 'I cooked it!' })).toBeTruthy(); // the game is not real cooking
  app.unmount();
  show(<CookbookScreen dish="ful" />, finished(12));
  expect(link()).toBeNull();
});

test('Today, Lessons and the table all lead to the kitchen', () => {
  const p = finished(5);
  const way = () => screen.queryByRole('link', { name: /Tata's Kitchen/ })?.getAttribute('href');
  let app = show(<Home content={c} progress={p} today={TODAY} />, p);
  expect(way()).toBe('#/kitchen/tea');
  app.unmount();
  const done = finished(5, { kitchen: { tea: made.tea } });
  app = show(<Home content={c} progress={done} today={TODAY} />, done);
  expect(way()).toBeUndefined();
  app.unmount();
  app = show(<LessonsScreen />, done);
  expect(way()).toBe('#/kitchen');
  app.unmount();
  show(<SufraScreen />, done);
  expect(way()).toBe('#/kitchen');
});

test('with Reduce Motion a wrong thing is simply back in its place: nothing hops', async () => {
  document.documentElement.classList.add('calm');
  try {
    const { container } = await cook('tea', finished(12, {}, { calm: true }));
    add('salt');
    fireEvent.click(screen.getByRole('button', { name: 'Here you go' }));
    expect(container.querySelector('.kitchen-hop')).toBeNull();
    await settle(50);
    expect(screen.getByText(tr('salt-tea'))).toBeTruthy();
  } finally {
    document.documentElement.classList.remove('calm');
  }
});

test('every guest gets a fresh glass, but the pot keeps what is already cooked', async () => {
  const showing = (c: Element) => [...c.querySelectorAll('.kitchen-vessel .on')].map((i) => /kitchen-(.+)\.webp/.exec(i.getAttribute('src')!)![1]);
  const tea = await cook('tea');
  for (let glass = 1; glass <= 2; glass++) {
    expect(showing(tea.container)).toEqual(['glass-empty']);
    add(...ANSWERS[order()]);
    await serve();
    await press('Next glass');
  }
  expect(showing(tea.container)).toEqual(['glass-empty']);
  tea.unmount();
  const pot = await cook('molokhia');
  add('broth');
  await serve();
  await press("What's next?");
  expect(showing(pot.container)).toEqual(['pot-empty', 'pot-broth']);
});

/** Straight after a tap, before anything has had time to land. */
const soon = () => settle(20);

test('the how-to is three short steps, with no talk of wrong guesses', async () => {
  renderWithApp(<KitchenScreen dish="tea" />, { content: c, progress: finished(12), today: TODAY });
  expect(screen.getAllByRole('listitem')).toHaveLength(3);
  expect(document.body.textContent).not.toMatch(/wrong|costs/i);
});

test('what she taps flies over, and is gone once it has landed', async () => {
  const { container } = await cook('tea');
  add('tea');
  expect(inside()).toEqual([ITEMS.tea]); // it counts straight away: she never waits for it
  expect(container.querySelector('.kitchen-fly img')?.getAttribute('src')).toMatch(/kitchen-tea/);
  await settle();
  expect(container.querySelector('.kitchen-fly')).toBeNull();
});

test('a sugar cube flies, not the whole bowl', async () => {
  const { container } = await cook('tea');
  add('sugar');
  expect(container.querySelector('.kitchen-fly img')?.getAttribute('src')).toMatch(/kitchen-cube/);
});

test('everything wrong flies back to the shelf, and its place waits empty until then', async () => {
  const { container } = await cook('tea');
  add('tea', 'salt', 'onion');
  await settle();
  fireEvent.click(screen.getByRole('button', { name: 'Here you go' }));
  await soon();
  expect([...container.querySelectorAll('.kitchen-hop img')].map((i) => /kitchen-(\w+)/.exec(i.getAttribute('src')!)![1])).toEqual(['salt', 'onion']);
  const salt = within(shelf()).getByRole('button', { name: ITEMS.salt });
  expect(salt.classList.contains('away')).toBe(true);
  await settle();
  expect(container.querySelector('.kitchen-hop')).toBeNull();
  expect(salt.classList.contains('away')).toBe(false);
});

const guest = (el: Element) => /face-(\w+)/.exec(el.querySelector('.kitchen-guest')?.getAttribute('src') ?? '')?.[1];

test('each guest comes to the counter, and Tata only speaks once they are there', async () => {
  const { container } = await cook('tea');
  expect(guest(container)).toBeUndefined(); // the first glass is Tata's own
  add('tea');
  await serve();
  const heard = FakeAudio.played.length;
  fireEvent.click(screen.getByRole('button', { name: 'Next glass' }));
  await soon();
  expect(guest(container)).toBe('dina');
  expect(FakeAudio.played).toHaveLength(heard);
  await settle();
  expect(FakeAudio.played.at(-1)).toBe('k/dina.s');
});

test('the glass slides over to a happy guest before Tata says anything', async () => {
  const { container } = await cook('tea');
  add('tea');
  await serve();
  await press('Next glass');
  add('tea', 'mint');
  await settle();
  const heard = FakeAudio.played.length;
  fireEvent.click(screen.getByRole('button', { name: 'Here you go' }));
  await soon();
  expect(container.querySelector('.kitchen-vessel')!.classList.contains('given')).toBe(true);
  expect(container.querySelector('.kitchen-guest')!.classList.contains('happy')).toBe(true);
  expect(FakeAudio.played).toHaveLength(heard);
  await settle();
  expect(FakeAudio.played.at(-1)).toBe('k/right.s');
  expect(container.querySelector('.kitchen-vessel .kitchen-steam')).toBeTruthy(); // the steam went with it
});

test('leaving while a guest is on the way in, nothing speaks afterwards', async () => {
  const app = await cook('tea');
  add('tea');
  await serve();
  fireEvent.click(screen.getByRole('button', { name: 'Next glass' }));
  const heard = FakeAudio.played.length;
  app.unmount();
  await settle();
  expect(FakeAudio.played).toHaveLength(heard);
});

test('at the end, everyone who had tea is there', async () => {
  const { container } = await cook('tea');
  const had = ['tata'];
  for (let glass = 1; glass <= 4; glass++) {
    if (glass > 1) had.push(order());
    add(...ANSWERS[order()]);
    await serve();
    await press(glass < 4 ? 'Next glass' : 'All done');
  }
  expect([...container.querySelectorAll('.kitchen-guests img')].map((i) => /face-(\w+)/.exec(i.getAttribute('src')!)![1])).toEqual(had);
});

test('with Reduce Motion nothing flies, and nobody is waited for', async () => {
  document.documentElement.classList.add('calm');
  try {
    const { container } = await cook('tea', finished(12, {}, { calm: true }));
    add('tea');
    expect(container.querySelector('.kitchen-fly')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Here you go' }));
    await soon();
    expect(FakeAudio.played.at(-1)).toBe('k/right.s');
    fireEvent.click(screen.getByRole('button', { name: 'Next glass' }));
    await soon();
    expect(guest(container)).toBe('dina');
    expect(FakeAudio.played.at(-1)).toBe('k/dina.s');
  } finally {
    document.documentElement.classList.remove('calm');
  }
});

test('two things tapped at the very same moment both go in', async () => {
  await cook('tea');
  const thing = (i: Item) => within(shelf()).getByRole('button', { name: ITEMS[i] });
  const [tea, mint] = [thing('tea'), thing('mint')];
  act(() => {
    tea.click();
    mint.click();
  });
  expect(inside()).toEqual([ITEMS.tea, ITEMS.mint]);
});

test('the tune plays in the kitchen at her volume, and stops when she leaves', async () => {
  const start = vi.spyOn(music, 'startMusic').mockImplementation(() => {});
  const leave = vi.spyOn(music, 'leaveMusic').mockImplementation(() => {});
  try {
    const app = renderWithApp(<KitchenScreen />, { content: c, progress: finished(12, {}, { musicVolume: 0.3 }), today: TODAY });
    expect(start).toHaveBeenLastCalledWith(0.3);
    fireEvent.input(screen.getByLabelText('Music volume'), { target: { value: '90' } });
    expect(start).toHaveBeenLastCalledWith(0.9);
    leave.mockClear();
    act(() => app.unmount());
    expect(leave).toHaveBeenCalled();
  } finally {
    start.mockRestore();
    leave.mockRestore();
  }
});

test('one tap in the middle of cooking turns the music off, and another turns it back on', async () => {
  const start = vi.spyOn(music, 'startMusic').mockImplementation(() => {});
  const stop = vi.spyOn(music, 'stopMusic').mockImplementation(() => {});
  try {
    await cook('tea');
    add('tea');
    const button = () => screen.getByRole('button', { name: 'Music' });
    expect(button().getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button());
    expect(stop).toHaveBeenCalled();
    expect(button().getAttribute('aria-pressed')).toBe('false');
    expect(inside()).toEqual([ITEMS.tea]); // her glass is as it was
    start.mockClear();
    fireEvent.click(button());
    expect(start).toHaveBeenCalledWith(0.5);
  } finally {
    start.mockRestore();
    stop.mockRestore();
  }
});

/** Who is helping, and how they look: "basbousa think". */
const cooks = (el: Element) => [...el.querySelectorAll<HTMLElement>('.kitchen-cook')].map((k) => `${k.dataset.cook} ${k.dataset.pose}`);
/** The one picture of a cook that shows. */
const seen = (el: Element) => [...el.querySelectorAll('.kitchen-cook .on')].map((i) => /cook-([\w-]+)\.webp/.exec(i.getAttribute('src')!)![1]);

test('Basbousa helps with the tea: wondering, then watching, then pleased', async () => {
  const { container } = await cook('tea');
  expect(cooks(container)).toEqual(['basbousa think']);
  add('tea');
  expect(cooks(container)).toEqual(['basbousa idle']);
  await serve();
  expect(cooks(container)).toEqual(['basbousa happy']);
  expect(seen(container)).toEqual(['basbousa-happy']);
  await press('Next glass');
  expect(cooks(container)).toEqual(['basbousa think']);
});

test('the cook never hints: right or wrong, it looks the same until she hands it over', async () => {
  const { container } = await cook('tea');
  add('salt');
  expect(cooks(container)).toEqual(['basbousa idle']);
});

test('a wrong thing surprises the cook too, until she carries on', async () => {
  const { container } = await cook('tea');
  add('tea', 'salt');
  fireEvent.click(screen.getByRole('button', { name: 'Here you go' }));
  await soon();
  expect(cooks(container)).toEqual(['basbousa oops']);
  await settle();
  expect(cooks(container)).toEqual(['basbousa oops']); // while Tata teases
  add('mint');
  expect(cooks(container)).toEqual(['basbousa idle']);
});

test('Hodhod minds the pot and gasps with Tata, Simsim brings the plate, and both cheer at the end', async () => {
  const { container } = await cook('molokhia');
  for (const id of ['broth', 'salt', 'leaves', 'garlic']) {
    expect(cooks(container)).toEqual(['hodhod think']);
    add(...ANSWERS[id]);
    await serve();
    expect(cooks(container)).toEqual(['hodhod happy']);
    await press("What's next?");
  }
  expect(cooks(container)).toEqual(['hodhod idle']); // nothing to wonder about: this one is just for fun
  await press('Gasp!');
  expect(cooks(container)).toEqual(['hodhod oops']);
  await press("What's next?");
  expect(cooks(container)).toEqual(['simsim think']);
  add('rice', 'chicken');
  await serve();
  expect(cooks(container)).toEqual(['simsim cheer']);
  await press('All done');
  expect(cooks(container)).toEqual(['hodhod cheer', 'simsim cheer']);
});

test('with nobody at the counter the cook gives a hop first, and Tata only speaks once it is over', async () => {
  const { container } = await cook('tea');
  add('tea');
  await settle();
  const heard = FakeAudio.played.length;
  fireEvent.click(screen.getByRole('button', { name: 'Here you go' }));
  await soon();
  expect(container.querySelector('.kitchen-cook')!.classList.contains('hops')).toBe(true);
  expect(FakeAudio.played).toHaveLength(heard);
  await settle();
  expect(FakeAudio.played.at(-1)).toBe('k/right.s');
  await press('Next glass');
  add('tea', 'mint');
  await settle();
  fireEvent.click(screen.getByRole('button', { name: 'Here you go' }));
  await soon();
  expect(container.querySelector('.kitchen-cook')!.classList.contains('hops')).toBe(false); // the guest moves, so the cook stays put
});

const meet = (name: string) => within(screen.getByRole('list', { name: 'The cooks' })).getByRole('button', { name: new RegExp(name) });
const said = () => screen.getByRole('status').textContent;

test('the menu shows the three cooks: their names, and what each one does', () => {
  const { container } = renderWithApp(<KitchenScreen />, { content: c, progress: finished(12), today: TODAY });
  const who = within(screen.getByRole('list', { name: 'The cooks' })).getAllByRole('listitem');
  expect(who.map((li) => li.textContent)).toEqual(['BasbousaبسبوسةTea expert', 'HodhodهدهدKeeper of the pot', 'SimsimسمسمPlate carrier']);
  expect(cooks(container)).toEqual(['basbousa idle', 'hodhod idle', 'simsim idle']);
  expect(said()).toBe('Tap a cook to say hello.');
});

test('tap a cook and it perks up and says who it is; tap again for something else, then back to the start', () => {
  const { container } = renderWithApp(<KitchenScreen />, { content: c, progress: finished(12), today: TODAY });
  fireEvent.click(meet('Basbousa'));
  expect(said()).toBe("I'm named after a syrupy semolina cake, so I'm sweet by nature. Three sugars? I won't tell.");
  expect(cooks(container)).toEqual(['basbousa happy', 'hodhod idle', 'simsim idle']);
  const first = said();
  fireEvent.click(meet('Basbousa'));
  expect(said()).not.toBe(first);
  expect(cooks(container)[0]).toBe('basbousa cheer');
  fireEvent.click(meet('Basbousa'));
  expect(said()).toBe(first);
});

test('one cook talks at a time, and each new one starts with who it is', () => {
  const { container } = renderWithApp(<KitchenScreen />, { content: c, progress: finished(12), today: TODAY });
  fireEvent.click(meet('Simsim'));
  fireEvent.click(meet('Simsim'));
  fireEvent.click(meet('Hodhod'));
  expect(said()).toMatch(/hoopoe/);
  expect(cooks(container)).toEqual(['basbousa idle', 'hodhod happy', 'simsim idle']);
  expect(meet('Hodhod').getAttribute('aria-pressed')).toBe('true');
  expect(meet('Simsim').getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(meet('Simsim'));
  expect(said()).toMatch(/sesame/);
});

test('the bubble keeps room for everything the cooks say, so the dishes never jump', () => {
  const { container } = renderWithApp(<KitchenScreen />, { content: c, progress: finished(12), today: TODAY });
  const room = () => [...container.querySelectorAll('.cook-says .held [data-w]')].map((x) => x.getAttribute('data-w'));
  expect(room()).toHaveLength(7);
  for (const name of ['Basbousa', 'Hodhod', 'Simsim'])
    for (let n = 0; n < 2; n++) {
      fireEvent.click(meet(name));
      expect(room()).toContain(said());
    }
});

test('the music says whose it is, under what licence, and that it was changed', () => {
  renderWithApp(<KitchenScreen />, { content: c, progress: finished(12), today: TODAY });
  const by = screen.getByRole('link', { name: /Andy R. Jordan/ });
  expect(by.getAttribute('href')).toBe('https://commons.wikimedia.org/wiki/File:Oud_music_by_Andy_R._Jordan_1V2_short.mp3');
  expect(screen.getByRole('link', { name: /CC BY-SA 3.0/ }).getAttribute('href')).toBe('https://creativecommons.org/licenses/by-sa/3.0/');
  expect(by.parentElement!.textContent).toMatch(/changed/i);
  expect(readFileSync('public/music/CREDITS.txt', 'utf8')).toContain('Andy R. Jordan');
});

test('every pose of every cook is there, and together they stay light', () => {
  const files = ['basbousa', 'hodhod', 'simsim'].flatMap((k) => ['idle', 'happy', 'think', 'oops', 'cheer'].map((p) => `public/art/cook-${k}-${p}.webp`));
  expect(files.filter((f) => !existsSync(f))).toEqual([]);
  expect(files.reduce((sum, f) => sum + statSync(f).size, 0)).toBeLessThan(330_000);
  expect(readFileSync('vite.config.ts', 'utf8')).toContain("'art/cook-*.webp'"); // saved for offline
});

/** What the card or the worktop keeps room for, unseen. */
const roomFor = (el: Element, where: string) => [...el.querySelectorAll(`${where} .held [data-w]`)].map((x) => x.getAttribute('data-w'));

test('the card has room for everything Tata will say this round, so it never changes size', async () => {
  const { container } = await cook('tea');
  for (let glass = 1; glass <= 4; glass++) {
    const { ar, tr: helper, en } = kitchenSay(c, order());
    for (const words of [ar, helper, en, 'What does Tata want?', tr('salt-tea'), tr('enough')]) expect(roomFor(container, '.kitchen-card')).toContain(words);
    const kept = roomFor(container, '.kitchen-card').length;
    add(...ANSWERS[order()]);
    await serve();
    expect(roomFor(container, '.kitchen-card')).toHaveLength(kept);
    if (glass < 4) await press('Next glass');
  }
});

test('nor does the worktop: the praise and the gasp have their room from the start', async () => {
  const { container } = await cook('molokhia');
  const kept = roomFor(container, '.kitchen-work');
  expect(kept).toContain(tr('right'));
  expect(kept.some((w) => w!.includes('Every Egyptian cook'))).toBe(true);
});

test('what is kept room for stays a secret, from the eye and from a screen reader', async () => {
  const { container } = await cook('tea');
  const held = [...container.querySelectorAll('.held')];
  expect(held.length).toBeGreaterThan(4);
  expect(held.every((h) => h.textContent === '' && h.getAttribute('aria-hidden') === 'true')).toBe(true);
});

test('the cook, the glass and the guest stand in one row, and the guest has a place before anyone is there', async () => {
  const { container } = await cook('tea');
  const row = () => [...container.querySelector('.kitchen-stage')!.children].map((x) => x.classList[0]);
  expect(row()).toEqual(['kitchen-cook', 'kitchen-vessel', 'kitchen-seat']);
  add('tea');
  await serve();
  await press('Next glass');
  expect(row()).toEqual(['kitchen-cook', 'kitchen-vessel', 'kitchen-seat']);
  expect(container.querySelector('.kitchen-seat .kitchen-guest')).toBeTruthy();
});

const playTea = async () => {
  for (let glass = 1; glass <= 4; glass++) {
    add(...ANSWERS[order()]);
    await serve();
    await press(glass < 4 ? 'Next glass' : 'All done');
  }
};

test('now and then Tata sends a plate home: it is on the last screen, with no word of it before', async () => {
  const { container } = await cook('tea', finished(12, { kitchen: { tea: { day: '2026-12-20', n: 2 }, molokhia: { day: '2026-12-20', n: 1 } } }));
  expect(container.textContent).not.toMatch(/gollash|plate/i);
  await playTea();
  const plate = within(screen.getByRole('region', { name: 'A plate from Tata' }));
  expect(plate.getByText('Gollash')).toBeTruthy();
  expect(plate.getByText('جلاش')).toBeTruthy();
});

test('most times there is no plate, and nothing says so', async () => {
  const { container } = await cook('tea', finished(12, { kitchen: { tea: { day: '2026-12-20', n: 4 } } }));
  await playTea();
  expect(container.querySelector('.kitchen-served')).toBeTruthy();
  expect(container.textContent).not.toMatch(/plate|gollash|kahk/i);
});
