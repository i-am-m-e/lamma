import type { Route } from './app';
import { phraseClip } from './audio/clips';
import type { Content } from './content/types';
import { subjectIds, type Q } from './practice/questions';
import { checkItems } from './ui/notes';

declare const __BUILD__: string;

/** "Report a problem" on every page, for the first outside testers. Turn it off here after the trial. */
export const REPORTS_ON = true;

/** "Share feedback" in Settings. It has its own switch, so either can go without the other. */
export const FEEDBACK_ON = true;

/** The address made for Lamma. It is also in the privacy note. */
export const CONTACT = 'endless.prairie.skies@gmail.com';

/** Which version of Lamma this is: the day it was built, and its commit. */
export const VERSION = __BUILD__;

/** A tap on any Report button is heard by the one ReportProblem (ui/Report), which sits outside the page it's about. */
export const REPORT_EVENT = 'lamma:report';
export const askToReport = (step?: string) => dispatchEvent(new CustomEvent(REPORT_EVENT, { detail: step }));

/** The most words or phrases an email lists. */
const MOST = 4;

export interface Report {
  page: string;
  /** Where in a lesson, review or chat: "3 of 12". */
  step?: string;
  items: string[];
  device: string;
  version: string;
}

/** A page in plain words, with its address. Never from the page's own heading: Home's has her name in it. */
export function pageName(route: Route, hash: string, content: Content): string {
  const name = (() => {
    switch (route.name) {
      case 'home':
        return 'Today';
      case 'lesson': {
        const m = /^u(\d+)l(\d+)$/.exec(route.id);
        const title = m && content.units.find((u) => u.n === Number(m[1]))?.lessons[Number(m[2]) - 1]?.title;
        return m ? `Unit ${m[1]}, lesson ${m[2]}${title ? `: ${title}` : ''}` : 'Lesson';
      }
      case 'dialogue':
        return `Unit ${route.unit} chat`;
      case 'phrases':
        return `Unit ${route.unit} phrases`;
      case 'review':
        return route.all ? 'Review everything' : 'Review';
      case 'start':
        return 'Where to start';
      case 'chats':
        return 'Group chats';
      case 'check':
        return 'Content check';
      default:
        return route.name[0].toUpperCase() + route.name.slice(1);
    }
  })();
  return `${name} (${hash || '#/'})`;
}

/** One word, phrase or line by its clip id, so it can be found whatever is said about it. */
export function describeItem(id: string, content: Content): string {
  for (const { items } of checkItems(content)) {
    const it = items.find((x) => x.key === id);
    if (it) return `${it.tr} | ${it.ar} | ${it.en} [${id}]`;
  }
  const line = /^k\/(.+)$/.exec(id) && content.kitchen[id.slice(2)];
  if (line) return `${line.tr} | ${line.ar} | ${line.en} [${id}]`;
  const f = content.fazzouras.find((x) => `f/${x.id}` === id);
  return f ? `${f.ask} [${id}]` : `[${id}]`;
}

/** The clip ids a question is about, for its `data-about`. */
export const aboutQuestion = (q: Q): string => subjectIds(q).map((id) => (q.kind === 'spell' ? id : phraseClip(id))).join(' ');

/** What is showing in the window: the clip ids in each `data-about`, top first. */
export function aboutOnScreen(root: ParentNode, height: number): string[] {
  const ids = [...root.querySelectorAll<HTMLElement>('[data-about]')]
    .filter((el) => {
      const r = el.getBoundingClientRect();
      return !el.closest('[hidden]') && r.bottom >= 0 && r.top <= height;
    })
    .flatMap((el) => el.dataset.about!.split(' ').filter(Boolean));
  return [...new Set(ids)].slice(0, MOST);
}

/** "iPhone, Safari 27, 375 × 731", from what the browser says about itself. */
export function deviceName(ua: string, installed: boolean, width: number, height: number): string {
  const device = /iPhone|iPad|Android/.exec(ua)?.[0] ?? (/Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Other');
  const named: [string, RegExp][] = [
    ['Edge', /Edg(?:A|iOS)?\/(\d+)/],
    ['Samsung Internet', /SamsungBrowser\/(\d+)/],
    ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/],
    ['Chrome', /(?:Chrome|CriOS)\/(\d+)/],
    ['Safari', /Version\/(\d+).*Safari/],
  ];
  const browser = named.map(([name, re]) => [name, re.exec(ua)?.[1]] as const).find(([, v]) => v);
  return [device, browser?.join(' '), installed && 'home-screen app', `${width} × ${height}`].filter(Boolean).join(', ');
}

/** What goes with feedback: only this. */
export const feedbackText = (device: string): string => `Device: ${device}\nLamma version: ${VERSION}`;

/** The details, as plain text. */
export function reportText(r: Report): string {
  return [
    `Page: ${r.page}`,
    r.step && `Step: ${r.step}`,
    r.items.length > 0 && ['On screen:', ...r.items.map((i) => `- ${i}`)].join('\n'),
    `Device: ${r.device}`,
    `Lamma version: ${r.version}`,
  ]
    .filter(Boolean)
    .join('\n');
}

/** The page without its address: "Unit 1, lesson 2: Who's who". */
const shortPage = (r: Report) => r.page.replace(/ \([^)]*\)$/, '');

/** The most she can write; the store refuses more. */
export const MOST_WORDS = 2000;

/** wait: too many reports today. unsent: anything else that kept it from going. */
export type Sending = 'sent' | 'wait' | 'unsent';

/** Through the store (worker/src/report.ts), which emails it. No name, username or sign-in goes with it. */
async function send(url: string, what: { kind?: 'feedback'; page?: string; message: string; details: string }, replyTo: string): Promise<Sending> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 15_000);
  try {
    const res = await fetch(`${url}/v1/report`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...what, ...(replyTo ? { replyTo } : {}) }),
      signal: abort.signal,
    });
    return res.ok ? 'sent' : res.status === 429 ? 'wait' : 'unsent';
  } catch {
    return 'unsent';
  } finally {
    clearTimeout(timer);
  }
}

export const sendReport = (url: string, r: Report, message: string, replyTo: string) =>
  send(url, { page: shortPage(r), message, details: reportText(r) }, replyTo);

export const sendFeedback = (url: string, details: string, message: string, replyTo: string) =>
  send(url, { kind: 'feedback', message, details }, replyTo);

const mailTo = (subject: string, body: string) =>
  `mailto:${CONTACT}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/g, '\r\n'))}`;

/** Opens her own email app with everything filled in, and what went wrong if she has written it. */
export const reportMail = (r: Report, message = ''): string =>
  mailTo(
    `Lamma problem: ${shortPage(r)}`,
    `${message || 'What went wrong?\n\n'}\n\nThese details help find it. You can delete any of them.\n${reportText(r)}`,
  );

export const feedbackMail = (details: string, message = ''): string => mailTo('Lamma feedback', `${message}\n\n${details}`);
