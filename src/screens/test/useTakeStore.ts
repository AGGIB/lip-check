import { useCallback, useEffect, useMemo, useRef } from 'react';
import { releaseTake, type RecordedTake } from '../../tracking/takeRecorder';

export interface TakeStore {
  readonly get: (wordIndex: number) => RecordedTake | undefined;
  /** Stores the latest attempt for a word and frees the close-ups of the one it replaces. */
  readonly put: (wordIndex: number, take: RecordedTake) => void;
  readonly clear: () => void;
  readonly snapshot: () => ReadonlyMap<number, RecordedTake>;
}

/**
 * Recorded takes hold ImageBitmaps that must be closed explicitly, so they live in a ref-held registry
 * (not React state) with one owner responsible for releasing them.
 */
export function useTakeStore(): TakeStore {
  const takes = useRef(new Map<number, RecordedTake>());

  const clear = useCallback(() => {
    takes.current.forEach((take) => releaseTake(take));
    takes.current = new Map();
  }, []);

  useEffect(() => clear, [clear]);

  const put = useCallback((wordIndex: number, take: RecordedTake) => {
    const previous = takes.current.get(wordIndex);
    if (previous && previous !== take) releaseTake(previous);
    takes.current = new Map(takes.current).set(wordIndex, take);
  }, []);

  const get = useCallback((wordIndex: number) => takes.current.get(wordIndex), []);
  const snapshot = useCallback((): ReadonlyMap<number, RecordedTake> => takes.current, []);

  return useMemo(() => ({ get, put, clear, snapshot }), [get, put, clear, snapshot]);
}
