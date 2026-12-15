import { useEffect, useState } from 'preact/hooks';
import { content } from './content';
import { localDay } from './domain/dates';
import { useProgress } from './state';
import { AppCtx } from './ui/ctx';
import { DialogueScreen } from './ui/Dialogue';
import { Home } from './ui/Home';
import { LessonScreen, ReviewScreen } from './ui/Lesson';
import { Settings } from './ui/Settings';

export type Route =
  | { name: 'home' }
  | { name: 'lesson'; id: string }
  | { name: 'review' }
  | { name: 'dialogue'; unit: number }
  | { name: 'settings' }
  | { name: 'check' };

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/');
  switch (parts[0]) {
    case 'lesson':
      return parts[1] ? { name: 'lesson', id: decodeURIComponent(parts[1]) } : { name: 'home' };
    case 'review':
      return { name: 'review' };
    case 'dialogue': {
      const unit = Number(parts[1]);
      return Number.isInteger(unit) && unit > 0 ? { name: 'dialogue', unit } : { name: 'home' };
    }
    case 'settings':
      return { name: 'settings' };
    case 'check':
      return { name: 'check' };
    default:
      return { name: 'home' };
  }
}

function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const onHash = () => {
      setRoute(parseRoute(location.hash));
      window.scrollTo(0, 0);
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);
  return route;
}

function Soon() {
  return (
    <main class="screen">
      <a class="back" href="#/">
        ← Home
      </a>
      <p>This part is coming in the next build.</p>
    </main>
  );
}

function Screen({ route }: { route: Route }) {
  const [progress, update] = useProgress();
  const today = localDay();
  switch (route.name) {
    case 'home':
      return <Home content={content} progress={progress} today={today} />;
    case 'settings':
      return <Settings progress={progress} update={update} today={today} />;
    case 'lesson':
      return <LessonScreen key={route.id} lessonId={route.id} />;
    case 'review':
      return <ReviewScreen />;
    case 'dialogue':
      return <DialogueScreen unit={route.unit} />;
    default:
      return <Soon />;
  }
}

export function App() {
  const route = useRoute();
  const [progress, update] = useProgress();
  const today = localDay();
  return (
    <AppCtx.Provider value={{ content, progress, update, today }}>
      <Screen key={location.hash} route={route} />
    </AppCtx.Provider>
  );
}
