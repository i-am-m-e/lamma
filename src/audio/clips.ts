export { lineClipId as lineClip, phraseClipId as phraseClip } from '../content/load';

export type Speed = 'n' | 's';

/** Where a pre-made clip lives on the site. Includes the base path (/lamma/ on GitHub Pages). */
export function clipUrl(clipId: string, speed: Speed): string {
  return `${import.meta.env.BASE_URL}audio/${clipId}.${speed}.mp3`;
}
