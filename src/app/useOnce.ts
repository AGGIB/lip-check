import { useEffect, useRef } from 'react';
import { useLatest } from './useLatest';

/** Runs `effect` once per mounted component, also under StrictMode's double effect pass (for analytics events). */
export function useOnce(effect: () => void): void {
  const done = useRef(false);
  const latest = useLatest(effect);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    latest.current();
  }, [latest]);
}
