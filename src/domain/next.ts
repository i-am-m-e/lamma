import type { Content } from '../content/types';
import type { Progress } from './progress';

/** The next step towards a unit's dish, and what the dish still needs. */
export interface UpNext {
  unit: number;
  /** Lessons and chat still to do in the unit. */
  lessons: number;
  chat: boolean;
  /** The next lesson, or the chat once the lessons are done. */
  title: string;
  href: string;
}

/**
 * What comes after a finish: the unit she is in until its dish is ready, then the first unfinished
 * unit from her starting unit on, then the ones she skipped.
 */
export function upNext(c: Content, p: Progress, current: number): UpNext | undefined {
  const from = p.settings.startUnit;
  const order = [...c.units.filter((u) => u.n === current), ...c.units.filter((u) => u.n >= from), ...c.units.filter((u) => u.n < from)];
  for (const u of order) {
    const lessons = u.lessons.filter((l) => !(l.id in p.lessonsDone));
    const chat = u.dialogue && !(u.dialogue.id in p.dialoguesDone) ? u.dialogue : undefined;
    const left = { unit: u.n, lessons: lessons.length, chat: !!chat };
    if (lessons.length > 0) return { ...left, title: lessons[0].title, href: `#/lesson/${lessons[0].id}` };
    if (chat) return { ...left, title: chat.title, href: `#/dialogue/${u.n}` };
  }
  return undefined;
}

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

/** "Two lessons and a chat to go." */
export function toGo({ lessons, chat }: { lessons: number; chat: boolean }): string {
  if (lessons === 0) return 'Just the chat to go.';
  return `${WORDS[lessons] ?? lessons} ${lessons === 1 ? 'lesson' : 'lessons'}${chat ? ' and a chat' : ''} to go.`;
}
