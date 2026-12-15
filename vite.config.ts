import { configDefaults, defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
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
        // Everything, every audio clip included, so lessons work with no signal.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,mp3,json}'],
        maximumFileSizeToCacheInBytes: 5_000_000,
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    // The built-site test needs dist/; it runs on its own via npm run test:build.
    exclude: process.env.LAMMA_BUILT ? configDefaults.exclude : [...configDefaults.exclude, 'src/pwa.test.ts'],
  },
});
