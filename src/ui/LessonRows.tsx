import { teachingItems } from '../content/load';
import type { Content, Lesson, Unit } from '../content/types';
import type { Progress } from '../domain/progress';
import { Check, ChevronRight, MessageCircle } from './kit';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** One unit's lessons and its chat, each a link: on the Lessons tab and in Home's "All lessons". */
export function LessonRows({ unit: u, content, progress, next }: { unit: Unit; content: Content; progress: Progress; next: Lesson | null }) {
  const chatDone = u.dialogue ? u.dialogue.id in progress.dialoguesDone : false;
  return (
    <ol class="rows" aria-label={`Unit ${u.n} lessons`}>
      {u.lessons.map((l) => {
        const done = l.id in progress.lessonsDone;
        const isNext = next?.id === l.id;
        const count = plural(teachingItems(l, content).length, 'phrase');
        return (
          <li key={l.id}>
            <a
              class={`row${done ? ' done' : ''}${isNext ? ' next' : ''}`}
              href={`#/lesson/${l.id}`}
              aria-label={`Lesson ${l.n}: ${l.title}${done ? ', done' : isNext ? ', up next' : ''}`}
              aria-current={isNext ? 'step' : undefined}
            >
              <span class="row-mark" aria-hidden="true">
                {done ? <Check /> : l.n}
              </span>
              <span class="row-text">
                <strong>{l.title}</strong>
                <small>{done ? `Done · ${count}` : isNext ? `Up next · ${count}` : count}</small>
              </span>
              <ChevronRight class="row-go" aria-hidden="true" />
            </a>
          </li>
        );
      })}
      {u.dialogue && (
        <li>
          <a
            class={`row talk${chatDone ? ' done' : ''}`}
            href={`#/dialogue/${u.n}`}
            aria-label={`Chat: ${u.dialogue.title}${chatDone ? ', done' : ''}`}
          >
            <span class="row-mark" aria-hidden="true">
              {chatDone ? <Check /> : <MessageCircle />}
            </span>
            <span class="row-text">
              <strong>Chat: {u.dialogue.title}</strong>
              <small>{chatDone ? 'Done · the whole conversation' : 'The whole conversation, line by line'}</small>
            </span>
            <ChevronRight class="row-go" aria-hidden="true" />
          </a>
        </li>
      )}
    </ol>
  );
}
