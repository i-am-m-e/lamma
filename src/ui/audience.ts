import type { Audience } from '../content/types';

export const AUDIENCE_LABEL: Record<Audience, string> = {
  f: 'to a woman',
  m: 'to a man',
  pl: 'to a group',
  self: 'you about yourself',
  any: 'to anyone',
};

const ORDER: Audience[] = ['f', 'm', 'pl', 'self', 'any'];

export const byAudience = (a: { to: Audience }, b: { to: Audience }) => ORDER.indexOf(a.to) - ORDER.indexOf(b.to);

/** "How are you? (to a woman)" → "How are you?" */
export function withoutAudience(en: string): string {
  return en.replace(/\s*\((?:reply, )?to (?:a woman|a man|a group)\)\s*$/, '').trim();
}
