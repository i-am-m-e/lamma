import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { followPages } from './back';
import { content } from './content';
import { localDay } from './domain/dates';
import type { Progress } from './domain/progress';
import { SPELL_KINDS, type SpellKind } from './practice/spelling';
import { useProgress } from './state';
import { AccountScreen, type AccountScreenName } from './ui/account/screens';
import { ContentCheck } from './ui/ContentCheck';
import { AppCtx } from './ui/ctx';
import { CookbookScreen } from './ui/Cookbook';
import { DialogueScreen } from './ui/Dialogue';
import { FazzouraScreen } from './ui/Fazzoura';
import { GrammarScreen } from './ui/Grammar';
import { GroupChatsScreen } from './ui/GroupChats';
import { Home } from './ui/Home';
import { KitchenScreen } from './ui/Kitchen';
import { LessonScreen } from './ui/Lesson';
import { LessonsScreen } from './ui/Lessons';
import { PhrasesScreen } from './ui/Phrases';
import { PrivacyScreen } from './ui/Privacy';
import { SufraScreen } from './ui/Sufra';
import { ReviewScreen } from './ui/Review';
import { SaidScreen } from './ui/Said';
import { Settings } from './ui/Settings';
import { SpellingScreen } from './ui/Spelling';
import { StartScreen } from './ui/Start';
import { ReportProblem } from './ui/Report';
import { TabBar } from './ui/TabBar';
import { Welcome } from './ui/Welcome';
import { useCalmClass } from './ui/motion';

export type Route =
  | { name: 'home' }
  | { name: 'lessons' }
  | { name: 'start'; check?: boolean }
  | { name: 'lesson'; id: string }
  | { name: 'review'; all?: boolean }
  | { name: 'dialogue'; unit: number }
  | { name: 'phrases'; unit: number }
  | { name: 'sufra'; arriving?: string }
  | { name: 'cookbook'; dish?: string }
  | { name: 'said'; id?: string }
  | { name: 'spelling'; kind?: SpellKind }
  | { name: 'grammar'; topic?: string }
  | { name: 'chats'; id?: string }
  | { name: 'fazzoura'; today?: boolean }
  | { name: 'kitchen'; dish?: string }
  | { name: 'settings' }
  | { name: 'privacy' }
  | { name: 'account'; screen: AccountScreenName }
  | { name: 'check' };

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/');
  switch (parts[0]) {
    case 'lesson':
      return parts[1] ? { name: 'lesson', id: decodeURIComponent(parts[1]) } : { name: 'home' };
    case 'review':
      return parts[1] === 'all' ? { name: 'review', all: true } : { name: 'review' };
    case 'lessons':
      return { name: 'lessons' };
    case 'start':
      return parts[1] === 'check' ? { name: 'start', check: true } : { name: 'start' };
    case 'dialogue': {
      const unit = Number(parts[1]);
      return Number.isInteger(unit) && unit > 0 ? { name: 'dialogue', unit } : { name: 'home' };
    }
    case 'phrases': {
      const unit = Number(parts[1]);
      return Number.isInteger(unit) && unit > 0 ? { name: 'phrases', unit } : { name: 'home' };
    }
    case 'sufra':
      return parts[1] ? { name: 'sufra', arriving: decodeURIComponent(parts[1]) } : { name: 'sufra' };
    case 'cookbook':
      return parts[1] ? { name: 'cookbook', dish: decodeURIComponent(parts[1]) } : { name: 'cookbook' };
    case 'said':
      return parts[1] ? { name: 'said', id: decodeURIComponent(parts[1]) } : { name: 'said' };
    case 'spelling': {
      const kind = SPELL_KINDS.find((k) => k === parts[1]);
      return kind ? { name: 'spelling', kind } : { name: 'spelling' };
    }
    case 'grammar':
      return parts[1] ? { name: 'grammar', topic: decodeURIComponent(parts[1]) } : { name: 'grammar' };
    case 'chats':
      return parts[1] ? { name: 'chats', id: decodeURIComponent(parts[1]) } : { name: 'chats' };
    case 'fazzoura':
      return parts[1] === 'today' ? { name: 'fazzoura', today: true } : { name: 'fazzoura' };
    case 'kitchen':
      return parts[1] ? { name: 'kitchen', dish: decodeURIComponent(parts[1]) } : { name: 'kitchen' };
    case 'settings':
      return { name: 'settings' };
    case 'privacy':
      return { name: 'privacy' };
    case 'account':
      return parts[1] === 'new' || parts[1] === 'signin' || parts[1] === 'forgot' || parts[1] === 'delete' ? { name: 'account', screen: parts[1] } : { name: 'home' };
    case 'check':
      return { name: 'check' };
    default:
      return { name: 'home' };
  }
}

/** The first open shows the welcome in place of Home, once. */
export function needsWelcome(route: Route, p: Progress): boolean {
  return route.name === 'home' && !p.settings.welcomed;
}

function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  const scrollTo = useRef<number | null>(null);
  useEffect(
    () =>
      followPages((y) => {
        scrollTo.current = y;
        setRoute(parseRoute(location.hash));
      }),
    [],
  );
  // Once the new page is there to scroll.
  useLayoutEffect(() => {
    if (scrollTo.current !== null) window.scrollTo(0, scrollTo.current);
    scrollTo.current = null;
  }, [route]);
  return route;
}

function Screen({ route }: { route: Route }) {
  const [progress, update] = useProgress();
  const today = localDay();
  if (needsWelcome(route, progress)) return <Welcome />;
  switch (route.name) {
    case 'home':
      return (
        <>
          <Home content={content} progress={progress} today={today} />
          <TabBar current="today" />
        </>
      );
    case 'lessons':
      return (
        <>
          <LessonsScreen />
          <TabBar current="lessons" />
        </>
      );
    case 'start':
      return <StartScreen check={route.check} />;
    case 'settings':
      return (
        <>
          <Settings progress={progress} update={update} today={today} />
          <TabBar current="settings" />
        </>
      );
    case 'account':
      return (
        <>
          <AccountScreen screen={route.screen} />
          <TabBar current="settings" />
        </>
      );
    case 'lesson':
      return <LessonScreen key={route.id} lessonId={route.id} />;
    case 'review':
      return <ReviewScreen key={route.all ? 'all' : 'due'} all={route.all} />;
    case 'dialogue':
      return <DialogueScreen unit={route.unit} />;
    case 'phrases':
      return <PhrasesScreen unit={route.unit} />;
    case 'sufra':
      return (
        <>
          <SufraScreen arriving={route.arriving} />
          <TabBar current="sufra" />
        </>
      );
    case 'cookbook':
      return <CookbookScreen dish={route.dish} />;
    case 'said':
      return <SaidScreen id={route.id} />;
    case 'spelling':
      return <SpellingScreen kind={route.kind} />;
    case 'grammar':
      return <GrammarScreen topic={route.topic} />;
    case 'chats':
      return <GroupChatsScreen id={route.id} />;
    case 'fazzoura':
      return <FazzouraScreen today={route.today} />;
    case 'kitchen':
      return <KitchenScreen dish={route.dish} />;
    case 'privacy':
      return <PrivacyScreen />;
    case 'check':
      return <ContentCheck />;
  }
}

export function App() {
  const route = useRoute();
  const [progress, update] = useProgress();
  const today = localDay();
  useCalmClass(progress.settings.calm);
  return (
    <AppCtx.Provider value={{ content, progress, update, today, now: localDay }}>
      <Screen key={location.hash} route={route} />
      <ReportProblem key={`report ${location.hash}`} route={route} />
    </AppCtx.Provider>
  );
}
