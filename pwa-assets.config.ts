import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// Icons for the home screen and browser tab, generated from public/icon.svg at build time.
const background = '#b9532c';

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background } },
  },
  images: ['public/icon.svg'],
});
