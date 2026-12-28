import { useEffect, useState } from 'preact/hooks';
import { stopAudio } from '../audio/player';
import { COOKBOOK, COOK_STEPS, cookedCount, markCooked, newStep, type CookDish, type CookStep } from '../domain/cookbook';
import { useApp } from './ctx';
import { ChevronRight, MainButton, PlayButton, SecondButton, Sparkles } from './kit';
import { artUrl, dayLabel, MasriLine } from './Prizes';
import { chime } from './sfx';
import { TabBar } from './TabBar';

/** What the family says to whoever cooked (Unit 4), with its clip. */
const THANKS = { clip: 'p/u4-teslam-edek', line: { ar: 'تسلم إيدِك!', tr: 'teslam edek!', en: 'Bless your hands! (what they say to the cook)' } };

/** The cookbook (`#/cookbook`): Egyptian dishes to cook at home. She collects each one by cooking it. No XP. */
export function CookbookScreen({ dish }: { dish?: string }) {
  const found = COOKBOOK.find((d) => d.id === dish);
  return found ? <Dish key={found.id} dish={found} /> : <Menu />;
}

function Menu() {
  const { progress } = useApp();
  const count = cookedCount(progress);
  return (
    <>
      <main class="screen with-tabs cookbook">
        <a class="back" href="#/sufra">
          ← Sufra
        </a>
        <p class="label">Cookbook</p>
        <h1>
          {count} of {COOKBOOK.length} cooked
        </h1>
        <p class="lead">Pick a dish, follow the recipe, and collect it once you've made it.</p>
        <ul class="cook-steps" aria-label="Achievements">
          {COOK_STEPS.map((s) => (
            <li key={s.n} class={count >= s.n ? 'earned' : undefined}>
              <strong>{s.title}</strong>
              <small>{count >= s.n ? 'Earned' : s.n === 1 ? 'Cook your first dish' : `Cook ${s.n} dishes`}</small>
            </li>
          ))}
        </ul>
        <ul class="cook-dishes" aria-label="Dishes">
          {COOKBOOK.map(({ id, prize }) => {
            const day = progress.cooked[id];
            return (
              <li key={id}>
                <a class={day ? 'card cooked' : 'card'} href={`#/cookbook/${id}`}>
                  <img src={artUrl(prize.id)} alt="" width={384} height={384} loading="lazy" />
                  <strong>{prize.name}</strong>
                  <span class="ar" lang="ar" dir="rtl">
                    {prize.ar}
                  </span>
                  {day && <small>Cooked {dayLabel(day)}</small>}
                </a>
              </li>
            );
          })}
        </ul>
      </main>
      <TabBar current="sufra" />
    </>
  );
}

function Dish({ dish: { id, prize, recipe } }: { dish: CookDish }) {
  const { progress, update, now } = useApp();
  const [asking, setAsking] = useState(false);
  const [fresh, setFresh] = useState<{ step?: CookStep }>();
  const day = progress.cooked[id];
  useEffect(() => stopAudio, []);

  function collect() {
    const today = now();
    const before = cookedCount(progress);
    setFresh({ step: newStep(before, cookedCount(markCooked(progress, id, today))) });
    update((p) => markCooked(p, id, today));
    chime(true, progress.settings.sfx);
  }

  return (
    <>
      <main class="screen with-tabs cookbook cook-dish">
        <a class="back" href="#/cookbook">
          ← Cookbook
        </a>
        <img class="cook-hero" src={artUrl(prize.id)} alt="" width={384} height={384} />
        <h1>
          {prize.name}{' '}
          <span class="ar" lang="ar" dir="rtl">
            {prize.ar}
          </span>
        </h1>
        <p class="sub">{prize.about}</p>
        <MasriLine line={prize.line} />
        <a class="row cook-recipe" href={recipe.url} target="_blank" rel="noopener noreferrer" aria-label={`Open the recipe at ${recipe.name}, opens a new page`}>
          <span class="row-text">
            <strong>
              Open the recipe <span aria-hidden="true">↗</span>
            </strong>
            <small>{recipe.name}</small>
          </span>
        </a>
        {fresh ? (
          <section class="card cook-done" role="status">
            <h2>It's in your collection!</h2>
            <MasriLine line={THANKS.line} />
            <PlayButton clip={THANKS.clip} label="Play teslam edek" />
            {fresh.step && (
              <p class="cook-new">
                <Sparkles aria-hidden="true" /> New achievement: <b>{fresh.step.title}</b>
              </p>
            )}
          </section>
        ) : day ? (
          <p class="pill cook-day">Cooked {dayLabel(day)}</p>
        ) : asking ? (
          <section class="card cook-ask" aria-label="Did you cook it?">
            <h2>Did you really cook it?</h2>
            <MainButton label="Yes, add it" onClick={collect} />
            <SecondButton label="Not yet" onClick={() => setAsking(false)} />
          </section>
        ) : (
          <MainButton label="I cooked it!" onClick={() => setAsking(true)} />
        )}
      </main>
      <TabBar current="sufra" />
    </>
  );
}

/** The way in, on the sufra. */
export function CookbookLink() {
  const { progress } = useApp();
  return (
    <a class="row cookbook-link" href="#/cookbook">
      <img src={artUrl('dish-mahshi')} alt="" width={48} height={48} />
      <span class="row-text">
        <strong>Cookbook</strong>
        <small>
          Recipes to try at home. {cookedCount(progress)} of {COOKBOOK.length} cooked
        </small>
      </span>
      <ChevronRight class="row-go" aria-hidden="true" />
    </a>
  );
}
