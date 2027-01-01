import { LIVE_THROUGH } from './live';
import { buildContent } from './load';
import type { Content } from './types';

const files = import.meta.glob('/content/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<
  string,
  string
>;

const unitFiles = Object.keys(files)
  .filter((path) => Number(/^\/content\/units\/u(\d+)\.yaml$/.exec(path)?.[1]) <= LIVE_THROUGH)
  .sort()
  .map((path) => files[path]);

/** All of the live lessons, phrases and dialogues. */
export const content: Content = buildContent(
  files['/content/cast.yaml'] ?? '',
  unitFiles,
  files['/content/renamed.yaml'] ?? '',
  files['/content/spelling.yaml'] ?? '',
  files['/content/grammar.yaml'] ?? '',
  files['/content/fazzouras.yaml'] ?? '',
  files['/content/group-chats.yaml'] ?? '',
  files['/content/kitchen.yaml'] ?? '',
);
