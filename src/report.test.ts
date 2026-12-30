import { expect, test } from 'vitest';
import { content } from './content';
import { parseRoute } from './app';
import { aboutOnScreen, CONTACT, describeItem, deviceName, pageName, reportText, reportMail } from './report';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.1 Mobile/15E148 Safari/604.1';
const IPHONE_ICON = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';

test('the device is named in plain words', () => {
  expect(deviceName(IPHONE, false, 375, 731)).toBe('iPhone, Safari 27, 375 × 731');
  expect(deviceName(IPHONE_ICON, true, 375, 812)).toBe('iPhone, home-screen app, 375 × 812');
  expect(deviceName(ANDROID, true, 412, 915)).toBe('Android, Chrome 143, home-screen app, 412 × 915');
  expect(deviceName(MAC, false, 1280, 800)).toBe('Mac, Chrome 143, 1280 × 800');
  expect(deviceName('something else', false, 10, 20)).toBe('Other, 10 × 20');
});

test('a page is named by what it is, with its address', () => {
  const name = (hash: string) => pageName(parseRoute(hash), hash, content);
  expect(name('#/lesson/u1l2')).toBe(`Unit 1, lesson 2: ${content.units[0].lessons[1].title} (#/lesson/u1l2)`);
  expect(name('#/')).toBe('Today (#/)');
  expect(name('')).toBe('Today (#/)');
  expect(name('#/cookbook/ful')).toBe('Cookbook (#/cookbook/ful)');
  expect(name('#/dialogue/1')).toBe('Unit 1 chat (#/dialogue/1)');
  expect(name('#/account/new')).toBe('Account (#/account/new)');
});

test('a word on screen is given in Arabic, helper spelling and English, with its id', () => {
  const id = content.units[0].lessons[0].phraseIds[0];
  const p = content.phrases[id];
  expect(describeItem(`p/${id}`, content)).toBe(`${p.tr} | ${p.ar} | ${p.en} [p/${id}]`);
  const dlg = content.units[0].dialogue!;
  expect(describeItem(`d/${dlg.id}/${dlg.lines[0].id}`, content)).toContain(dlg.lines[0].ar);
  const tea = content.kitchen['want-tea'];
  expect(describeItem('k/want-tea', content)).toBe(`${tea.tr} | ${tea.ar} | ${tea.en} [k/want-tea]`);
  expect(describeItem('s/unknown', content)).toBe('[s/unknown]');
});

test('only what is showing is listed, once each, and never more than four', () => {
  const root = document.createElement('main');
  const at = (about: string, top: number) => {
    const el = document.createElement('div');
    el.dataset.about = about;
    el.getBoundingClientRect = () => ({ top, bottom: top + 40, width: 300, height: 40 }) as DOMRect;
    root.append(el);
  };
  at('p/above', -200);
  at('p/a', 10);
  at('p/a p/b', 60);
  at('p/c', 120);
  at('p/d', 180);
  at('p/e', 240);
  const hidden = document.createElement('div'); // an earlier question, kept but not showing
  hidden.hidden = true;
  hidden.innerHTML = '<i data-about="p/hidden"></i>';
  root.prepend(hidden);
  expect(aboutOnScreen(root, 700)).toEqual(['p/a', 'p/b', 'p/c', 'p/d']);
  expect(aboutOnScreen(root, 100)).toEqual(['p/a', 'p/b']);
});

test('the email is addressed, has a subject, room to write, and the details under it', () => {
  const r = { page: 'Unit 1, lesson 2: The welcome (#/lesson/u1l2)', step: '3 of 12', items: ['ezzayek | إزيك | How are you? [p/x]'], device: 'iPhone', version: 'abc1234' };
  const url = reportMail(r);
  expect(url.startsWith(`mailto:${CONTACT}?subject=`)).toBe(true);
  const q = new URLSearchParams(url.slice(url.indexOf('?') + 1).replace(/\+/g, '%2B'));
  expect(q.get('subject')).toBe('Lamma problem: Unit 1, lesson 2: The welcome');
  const body = q.get('body')!;
  expect(body).toMatch(/^What went wrong\?\r\n\r\n\r\n/);
  for (const part of ['Page: Unit 1, lesson 2', 'Step: 3 of 12', 'ezzayek | إزيك | How are you?', 'Device: iPhone', 'Lamma version: abc1234']) expect(body).toContain(part);
  expect(reportText(r)).toContain('Step: 3 of 12');
  expect(reportText({ ...r, step: undefined, items: [] })).not.toMatch(/Step:|On screen:/);
});

test('the longest list of details still makes a link every email app opens', () => {
  const longest = [...Object.keys(content.phrases)].sort((a, b) => describeItem(`p/${b}`, content).length - describeItem(`p/${a}`, content).length).slice(0, 4);
  const url = reportMail({ page: 'Unit 10 phrases (#/phrases/10)', items: longest.map((id) => describeItem(`p/${id}`, content)), device: deviceName(IPHONE, false, 375, 731), version: 'abc1234' });
  expect(url.length).toBeLessThan(2000);
});
