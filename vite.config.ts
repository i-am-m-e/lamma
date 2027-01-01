import { execSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { configDefaults, defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { LIVE_THROUGH } from './src/content/live';

/** Clips of units that aren't live yet: on the site, but not downloaded to her phone. */
const hiddenClips = readdirSync(new URL('./content/units', import.meta.url))
  .map((name) => Number(/^u(\d+)\.yaml$/.exec(name)?.[1]))
  .filter((n) => n > LIVE_THROUGH)
  .flatMap((n) => [`audio/p/u${n}-*.mp3`, `audio/d/u${n}-dlg/*.mp3`]);

/** The fazzoura (f) and kitchen (k) lines recorded so far, at both speeds, as clip ids. */
const recordedClips = ['f', 'k'].flatMap((kind) => {
  const dir = new URL(`./public/audio/${kind}`, import.meta.url);
  const files = new Set(existsSync(dir) ? readdirSync(dir) : []);
  return [...files]
    .filter((name) => name.endsWith('.n.mp3') && files.has(name.replace(/\.n\.mp3$/, '.s.mp3')))
    .map((name) => `${kind}/${name.replace(/\.n\.mp3$/, '')}`);
});

/** The day and commit of this build, for problem reports. */
function build(): string {
  let commit = process.env.GITHUB_SHA ?? '';
  try {
    commit ||= execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString();
  } catch {
    // Not in a git checkout: the day alone will do.
  }
  return [new Date().toISOString().slice(0, 10), commit.trim().slice(0, 7)].filter(Boolean).join(' ');
}

export default defineConfig({
  define: { __RECORDED_CLIPS__: JSON.stringify(recordedClips), __BUILD__: JSON.stringify(build()) },
  base: '/lamma/',
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      // Our own service worker (src/sw/sw.ts), so audio can answer the byte-range requests iPhones make.
      strategies: 'injectManifest',
      srcDir: 'src/sw',
      filename: 'sw.ts',
      // Icons and their <link> tags come from pwa-assets.config.ts.
      pwaAssets: { config: true, overrideManifestIcons: true, injectThemeColor: false },
      manifest: {
        name: 'Lamma',
        short_name: 'Lamma',
        description: 'Egyptian Arabic for talking with family.',
        lang: 'en',
        start_url: '/lamma/',
        scope: '/lamma/',
        display: 'standalone',
        theme_color: '#f6efe4',
        background_color: '#f6efe4',
      },
      injectManifest: {
        // Everything, every live audio clip included, so lessons work with no signal.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,mp3,json}', 'art/face-*.webp', 'art/kitchen-*.webp', 'art/cook-*.webp', 'art/keepsake-*.webp', 'music/*.m4a'],
        globIgnores: ['**/node_modules/**/*', ...hiddenClips],
        maximumFileSizeToCacheInBytes: 5_000_000,
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    // GitHub's machines can be several times slower than a Mac, and whole review rounds take a while.
    testTimeout: 20_000,
    // The built-site test needs dist/; it runs on its own via npm run test:build.
    exclude: process.env.LAMMA_BUILT ? configDefaults.exclude : [...configDefaults.exclude, 'src/pwa.test.ts'],
  },
});
