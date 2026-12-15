import { buildContent } from './load';
import type { Content } from './types';

const files = import.meta.glob('/content/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<
  string,
  string
>;

const unitFiles = Object.keys(files)
  .filter((path) => path.startsWith('/content/units/'))
  .sort()
  .map((path) => files[path]);

/** All of the app's lessons, phrases and dialogues. */
export const content: Content = buildContent(
  files['/content/cast.yaml'] ?? '',
  unitFiles,
  files['/content/renamed.yaml'] ?? '',
);
