import { useEffect, useState } from 'react';
import { useLatest } from '../app/useLatest';

interface Before<T> {
  readonly id: string | number;
  readonly value: T;
}

/** What was on the screen under the last `id`, with the look it had: for `ms` after the change it may take its leave. */
export function useBefore<T>(id: string | number, value: T, ms: number): Before<T> | null {
  const [now, setNow] = useState(id);
  const [before, setBefore] = useState<Before<T> | null>(null);
  const shown = useLatest(value);
  if (now !== id) {
    setNow(id);
    setBefore({ id: now, value: shown.current });
  }

  useEffect(() => {
    if (!before) return undefined;
    const timer = window.setTimeout(() => setBefore(null), ms);
    return () => window.clearTimeout(timer);
  }, [before, ms]);
  return before;
}
