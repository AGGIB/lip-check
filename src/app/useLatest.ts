import { useLayoutEffect, useRef, type RefObject } from 'react';

/** A ref that always holds the latest value — lets long-lived subscriptions call fresh callbacks without resubscribing. */
export function useLatest<T>(value: T): RefObject<T> {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}
