import { BookOpen, CircleDot, House, SlidersHorizontal } from './kit';

export type Tab = 'today' | 'lessons' | 'sufra' | 'settings';

/** Today, Lessons, Sufra, Settings (design note): fixed to the bottom of the main screens. */
export function TabBar({ current }: { current: Tab }) {
  const tab = (id: Tab, href: string, label: string, Icon: typeof BookOpen) => (
    <a href={href} class="tab" aria-current={current === id ? 'page' : undefined}>
      <Icon aria-hidden="true" />
      {label}
    </a>
  );
  return (
    <nav class="tabbar" aria-label="Main">
      {tab('today', '#/', 'Today', House)}
      {tab('lessons', '#/lessons', 'Lessons', BookOpen)}
      {tab('sufra', '#/sufra', 'Sufra', CircleDot)}
      {tab('settings', '#/settings', 'Settings', SlidersHorizontal)}
    </nav>
  );
}
