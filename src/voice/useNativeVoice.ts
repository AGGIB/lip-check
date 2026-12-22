import { useEffect, useState } from 'react';
import type { Course } from '../drills/drills';
import { canSpeak, onVoicesChanged } from './speaker';

/** Whether the device can say words of this language. */
export function useNativeVoice(course: Course): boolean {
  const [ready, setReady] = useState(() => canSpeak(course));
  useEffect(() => {
    const update = (): void => setReady(canSpeak(course));
    update();
    return onVoicesChanged(update);
  }, [course]);
  return ready;
}
