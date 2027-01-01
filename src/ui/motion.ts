import { useEffect, useState } from 'preact/hooks';

/**
 * Motion follows the design note: it marks a moment and then stops. "Calm" is the note's reduce
 * motion, from the phone's setting or Settings → Reduce motion: a `calm` class on the page root
 * stops every animation in styles.css, and screens set levels and numbers straight away.
 */
export const isCalm = (): boolean => typeof document !== 'undefined' && document.documentElement.classList.contains('calm');

const phoneQuery = () => (typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null);

/**
 * Keeps the page root's `calm` class in step with the setting and the phone. It is set while App
 * renders, not after: the screens below read it as they first render, before App's effects run.
 */
export function useCalmClass(on: boolean): void {
  if (typeof document !== 'undefined') document.documentElement.classList.toggle('calm', on || !!phoneQuery()?.matches);
  useEffect(() => {
    const phone = phoneQuery();
    const apply = () => document.documentElement.classList.toggle('calm', on || !!phone?.matches);
    apply();
    phone?.addEventListener?.('change', apply);
    return () => phone?.removeEventListener?.('change', apply);
  }, [on]);
}

/** A value that moves to `to` after `delay` ms (straight away when calm), for a pour or a level. */
export function useArrive<T>(from: T, to: T, delay: number): T {
  const [value, setValue] = useState(() => (isCalm() ? to : from));
  useEffect(() => {
    if (isCalm()) {
      setValue(to);
      return;
    }
    const id = setTimeout(() => setValue(to), delay);
    return () => clearTimeout(id);
  }, [to, delay]);
  return value;
}
