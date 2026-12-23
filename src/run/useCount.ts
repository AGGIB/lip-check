import { useEffect, useState } from 'react';
import { useLatest } from '../app/useLatest';
import { bend, type Ease } from './scene/track';

const COUNT_MS = 480;
const SLOWING: Ease = [0.2, 0.7, 0.3, 1];

/** The number between `from` and `to` after `ms`. */
export const countAt = (from: number, to: number, ms: number): number => Math.round(from + (to - from) * bend(SLOWING, Math.min(1, Math.max(0, ms / COUNT_MS))));

/** Counts to the new value instead of jumping there. */
export function useCount(value: number): number {
  const [shown, setShown] = useState(value);
  const last = useLatest(shown);
  useEffect(() => {
    const from = last.current;
    if (from === value) return undefined;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let handle = 0;
    let since: number | null = null;
    const step = (now: number): void => {
      since ??= now;
      const next = calm ? value : countAt(from, value, now - since);
      setShown(next);
      if (next !== value) handle = requestAnimationFrame(step);
    };
    handle = requestAnimationFrame(step);
    return () => cancelAnimationFrame(handle);
  }, [value, last]);
  return shown;
}
