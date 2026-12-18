import { useEffect, useState } from 'react';
import type { LipTracker } from './lipTracker';
import { INITIAL_PRESENCE, stepPresence } from './presence';

/** True while the lips have been out of view for a moment. Re-renders only when that flips. */
export function useFaceLost(tracker: LipTracker | null): boolean {
  const [lost, setLost] = useState(false);
  useEffect(() => {
    if (!tracker) return undefined;
    let presence = INITIAL_PRESENCE;
    const unsubscribe = tracker.subscribe((frame) => {
      const next = stepPresence(presence, frame.features !== null);
      if (next.lost !== presence.lost) setLost(next.lost);
      presence = next;
    });
    return () => {
      unsubscribe();
      setLost(false);
    };
  }, [tracker]);
  return lost;
}
