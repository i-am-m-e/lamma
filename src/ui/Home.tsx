import type { Content, Lesson } from '../content/types';
import type { Day } from '../domain/dates';
import { level, totalXp, unitStars } from '../domain/game';
import type { Progress } from '../domain/progress';
import { dueIn } from '../practice/questions';
import { streak } from '../domain/streak';
import { Stars } from './Stars';
import { TeaGlass } from './TeaGlass';

/** The first lesson not done yet, in unit order. */
export function nextLesson(c: Content, p: Progress): Lesson | null {
  for (const u of c.units) for (const l of u.lessons) if (!(l.id in p.lessonsDone)) return l;
  return null;
}

export function Home({ content, progress, today }: { content: Content; progress: Progress; today: Day }) {
  const next = nextLesson(content, progress);
  const due = dueIn(content, progress.cards, today).length;
  const s = streak(progress.xpByDay, today);
  const lv = level(totalXp(progress));
  const name = progress.settings.name.trim();

  return (
    <main class="screen home">
      <header class="home-top">
        <h1 class="brand">
          <span lang="ar" dir="rtl" class="ar">لمّة</span> Lamma
        </h1>
        <TeaGlass xpToday={progress.xpByDay[today] ?? 0} streak={s.count} />
      </header>
      {name && <p class="hello">Ahlan, {name}</p>}

      <section class="level" aria-label="Level">
        <div class="level-row">
          <span class="level-n">Level {lv.n}</span>
          <span class="ar" lang="ar" dir="rtl">{lv.titleAr}</span>
          <span class="level-title">{lv.title}</span>
        </div>
        <div class="bar" aria-hidden="true">
          <div class="bar-fill" style={{ width: `${lv.span ? Math.round((lv.into / lv.span) * 100) : 100}%` }} />
        </div>
      </section>

      <nav class="actions">
        {next ? (
          <a class="btn primary" href={`#/lesson/${next.id}`}>
            <span>Continue</span>
            <small>
              Unit {next.unit} · {next.title}
            </small>
          </a>
        ) : (
          <p class="all-done">Every lesson is done. Mabrook!</p>
        )}
        <a class={due ? 'btn' : 'btn quiet'} href="#/review">
          Review · {due} due
        </a>
      </nav>

      <ol class="units">
        {content.units.map((u) => (
          <li class="unit" key={u.n}>
            <div class="unit-head">
              <span class="unit-n">{u.n}</span>
              <span class="unit-title">
                {u.title}
                <span class="ar" lang="ar" dir="rtl">{u.titleAr}</span>
              </span>
              <Stars n={unitStars(u, progress)} />
            </div>
            <div class="chips">
              {u.lessons.map((l) => {
                const done = l.id in progress.lessonsDone;
                return (
                  <a
                    key={l.id}
                    class={`chip${done ? ' done' : ''}${next?.id === l.id ? ' next' : ''}`}
                    href={`#/lesson/${l.id}`}
                    aria-label={`Lesson ${l.n}: ${l.title}${done ? ' (done)' : ''}`}
                  >
                    {l.n}
                  </a>
                );
              })}
              {u.dialogue && (
                <a
                  class={`chip talk${u.dialogue.id in progress.dialoguesDone ? ' done' : ''}`}
                  href={`#/dialogue/${u.n}`}
                  aria-label={`Dialogue: ${u.dialogue.title}${u.dialogue.id in progress.dialoguesDone ? ' (done)' : ''}`}
                >
                  Chat
                </a>
              )}
            </div>
          </li>
        ))}
      </ol>

      <footer class="home-foot">
        <a class="btn quiet" href="#/settings">
          Settings
        </a>
      </footer>
    </main>
  );
}
