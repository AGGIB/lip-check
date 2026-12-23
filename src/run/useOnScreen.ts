import { useSyncExternalStore } from 'react';

function subscribe(onChange: () => void): () => void {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
}

/** False while the learner is in another app or tab. */
export const useOnScreen = (): boolean => useSyncExternalStore(subscribe, () => document.visibilityState === 'visible');
