import { fireEvent, screen, within } from '@testing-library/preact';
import { beforeAll, expect, test, vi } from 'vitest';
import { parseRoute } from '../app';
import { content } from '../content';
import { CHARACTER_IDS } from '../content/types';
import { GroupChatsScreen } from './GroupChats';
import { renderWithApp } from './testing';

beforeAll(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});

const { habits, chats } = content.groupChats;
const [chat] = chats;
const choices = () => within(screen.getByRole('group', { name: 'Choices' })).getAllByRole('button');
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

test('every chat is complete, and only the made-up family is in it', () => {
  expect(chats.length).toBeGreaterThanOrEqual(3);
  expect(new Set(chats.map((c) => c.id)).size).toBe(chats.length);
  for (const h of habits) expect(h.raw && h.ar && h.text, h.raw).toBeTruthy();
  for (const c of chats) {
    expect(c.title && c.scene, c.id).toBeTruthy();
    expect(c.messages.length, c.id).toBeGreaterThanOrEqual(6);
    for (const m of c.messages) {
      expect(CHARACTER_IDS, m.raw).toContain(m.by);
      expect(m.raw, c.id).toMatch(/[\u0600-\u06ff]/);
      expect(m.raw, 'no vowel marks: people leave them off').not.toMatch(/[\u064b-\u0652]/);
      expect(m.ar && m.tr && m.en, m.raw).toBeTruthy();
    }
    expect(c.questions.length, c.id).toBeGreaterThanOrEqual(3);
    for (const q of c.questions) {
      expect(new Set(q.options).size, q.q).toBe(3);
      expect(q.why, q.q).toBeTruthy();
      if (q.about) expect(c.messages.some((m) => m.raw.includes(q.about!)), q.about).toBe(true);
    }
  }
});

test('the addresses', () => {
  expect(parseRoute('#/chats')).toEqual({ name: 'chats' });
  expect(parseRoute('#/chats/diet')).toEqual({ name: 'chats', id: 'diet' });
});

test('the page lists the chats and how people type', () => {
  renderWithApp(<GroupChatsScreen />, { content });
  expect(screen.getByRole('heading', { level: 1, name: 'Group chats' })).toBeTruthy();
  const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
  for (const c of chats) expect(hrefs).toContain(`#/chats/${c.id}`);
  expect(screen.getByText('How people type')).toBeTruthy();
  expect(screen.getByText(habits[0].text)).toBeTruthy();
});

test('a message shows only what was typed until she taps it', () => {
  renderWithApp(<GroupChatsScreen id={chat.id} />, { content });
  const [m] = chat.messages;
  expect(screen.getByText(m.raw)).toBeTruthy();
  expect(screen.queryByText(m.en)).toBeNull();
  const help = screen.getAllByRole('button', { name: /^Help with/ })[0];
  expect(help.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(help);
  for (const text of [m.ar, m.tr, m.en, m.note!]) expect(screen.getByText(text)).toBeTruthy();
  fireEvent.click(help);
  expect(screen.queryByText(m.en)).toBeNull();
});

test('the questions explain each answer, count first tries, and touch no progress', () => {
  const app = renderWithApp(<GroupChatsScreen id={chat.id} seed={3} />, { content });
  const before = JSON.stringify(app.progress());
  click('Questions');
  chat.questions.forEach((q, i) => {
    expect(screen.getByRole('heading', { name: q.q })).toBeTruthy();
    const pick = i === 0 ? q.options[1] : q.options[0];
    fireEvent.click(choices().find((b) => b.textContent === pick)!);
    click('Check');
    expect(screen.getByRole('status').textContent).toContain(q.why);
    click('Continue');
  });
  const n = chat.questions.length;
  expect(screen.getByRole('heading', { level: 1, name: `${n - 1} of ${n} right` })).toBeTruthy();
  expect(JSON.stringify(app.progress())).toBe(before);
  expect(screen.getByRole('link', { name: 'Next chat' }).getAttribute('href')).toBe(`#/chats/${chats[1].id}`);
});

test('an unknown chat goes to the list', () => {
  renderWithApp(<GroupChatsScreen id="nope" />, { content });
  expect(screen.getByRole('heading', { level: 1, name: 'Group chats' })).toBeTruthy();
});
