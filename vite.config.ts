import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';

export default defineConfig({
  base: '/lamma/',
  plugins: [preact()],
  test: { environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'] },
});
