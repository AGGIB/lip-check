import { useEffect, useState } from 'react';
import type { Course } from '../drills/drills';
import { canSpeak } from './speaker';

/** Whether the device can say words of this language. Browsers load their voices a moment after the page. */
export function useNativeVoice(course: Course): boolean {
  const [ready, setReady] = useState(() => canSpeak(course));
  useEffect(() => {
    const update = (): void => setReady(canSpeak(course));
    update();
    if (!('speechSynthesis' in window)) return undefined;
    window.speechSynthesis.addEventListener('voiceschanged', update);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', update);
  }, [course]);
  return ready;
}
