import { BookOpen, RotateCcw, SlidersHorizontal } from './kit';

export type Tab = 'learn' | 'review' | 'settings';

/** Learn, Review, Settings: fixed to the bottom of Home and Settings. */
export function TabBar({ current }: { current: Tab }) {
  const tab = (id: Tab, href: string, label: string, Icon: typeof BookOpen) => (
    <a href={href} class="tab" aria-current={current === id ? 'page' : undefined}>
      <Icon aria-hidden="true" />
      {label}
    </a>
  );
  return (
    <nav class="tabbar" aria-label="Main">
      {tab('learn', '#/', 'Learn', BookOpen)}
      {tab('review', '#/review', 'Review', RotateCcw)}
      {tab('settings', '#/settings', 'Settings', SlidersHorizontal)}
    </nav>
  );
}
