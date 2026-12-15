// Test helper: renders a screen inside the app context with progress kept in memory.
import { render } from '@testing-library/preact';
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Content } from '../content/types';
import { defaultProgress, type Progress } from '../domain/progress';
import { AppCtx } from './ctx';

export function renderWithApp(
  ui: ComponentChildren,
  {
    content,
    progress = defaultProgress(),
    today = '2026-12-14',
    now = () => today,
  }: { content: Content; progress?: Progress; today?: string; now?: () => string },
) {
  const store = { current: progress };
  function Wrapper() {
    const [p, setP] = useState(progress);
    const update = (fn: (p: Progress) => Progress) =>
      setP((old) => {
        const next = fn(old);
        store.current = next;
        return next;
      });
    return <AppCtx.Provider value={{ content, progress: p, update, today, now }}>{ui}</AppCtx.Provider>;
  }
  const result = render(<Wrapper />);
  return { ...result, progress: () => store.current };
}
