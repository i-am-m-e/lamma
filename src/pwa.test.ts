// Runs against the built site (npm run build && npm run test:build), not in the everyday test run.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { recorded } from './audio/recorded';
import { content } from './content';
import { lineClipId, phraseClipId } from './content/load';

const dist = join(process.cwd(), 'dist');
const read = (f: string) => readFileSync(join(dist, f), 'utf8');

const clipIds = [
  ...Object.keys(content.phrases).map(phraseClipId),
  ...recorded,
  ...content.units.flatMap((u) => (u.dialogue ? u.dialogue.lines.map((l) => lineClipId(u.dialogue!.id, l.id)) : [])),
];

describe('the built site works offline', () => {
  test('a service worker was built', () => {
    expect(existsSync(join(dist, 'sw.js'))).toBe(true);
  });

  test('every phrase and dialogue clip, at both speeds, is in the offline cache', () => {
    const sw = read('sw.js');
    expect(clipIds.length).toBeGreaterThanOrEqual(155); // Units 1–3
    const missing = clipIds.flatMap((id) => ['n', 's'].map((s) => `audio/${id}.${s}.mp3`)).filter((url) => !sw.includes(`"${url}"`));
    expect(missing).toEqual([]);
  });

  test('clips of units that are not live yet stay out of the offline cache', () => {
    const live = new Set(clipIds);
    const cached = [...read('sw.js').matchAll(/"audio\/([^"]+)\.[ns]\.mp3"/g)].map((m) => m[1]);
    expect(cached.length).toBeGreaterThan(0);
    expect(cached.filter((id) => !live.has(id))).toEqual([]);
  });

  test("the kitchen's pictures are in the offline cache", () => {
    const sw = read('sw.js');
    const art = readdirSync(join(dist, 'art')).filter((f) => f.startsWith('kitchen-'));
    expect(art.length).toBeGreaterThan(20);
    expect(art.filter((f) => !sw.includes(`"art/${f}"`))).toEqual([]);
  });

  test('cached audio answers byte-range requests with partial content (Safari asks for ranges)', () => {
    // The service worker and any Workbox runtime file it loads.
    const code = ['sw.js', ...readdirSync(dist).filter((f) => /^workbox-.*\.js$/.test(f))].map(read).join('\n');
    expect(code).toContain('Content-Range');
    expect(code).toContain('206');
  });

  test('the page and every font file are in the offline cache', () => {
    const sw = read('sw.js');
    expect(sw).toContain('"index.html"');
    const fonts = readdirSync(join(dist, 'assets')).filter((f) => f.endsWith('.woff2'));
    expect(fonts.some((f) => f.includes('noto-sans-arabic'))).toBe(true);
    expect(fonts.some((f) => f.includes('plus-jakarta-sans'))).toBe(true);
    expect(fonts.length, 'only the two cuts the app uses are shipped').toBe(2);
    expect(fonts.filter((f) => !sw.includes(`"assets/${f}"`))).toEqual([]);
  });
});

describe('the built site installs from Safari', () => {
  test('the manifest opens Lamma full screen at /lamma/', () => {
    const m = JSON.parse(read('manifest.webmanifest'));
    expect(m).toMatchObject({ name: 'Lamma', short_name: 'Lamma', start_url: '/lamma/', scope: '/lamma/', display: 'standalone' });
    expect(m.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
    for (const icon of m.icons) expect(existsSync(join(dist, icon.src)), icon.src).toBe(true);
  });

  test('index.html has the home-screen tags, and every link carries the /lamma/ base', () => {
    const html = read('index.html');
    expect(html).toMatch(/<link rel="apple-touch-icon"[^>]*href="\/lamma\/apple-touch-icon-180x180\.png"/);
    expect(html).toContain('<meta name="apple-mobile-web-app-capable" content="yes"');
    expect(html).toContain('href="/lamma/manifest.webmanifest"');
    expect(existsSync(join(dist, 'apple-touch-icon-180x180.png'))).toBe(true);
    const urls = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
    expect(urls.filter((u) => u.startsWith('/') && !u.startsWith('/lamma/'))).toEqual([]);
  });
});
