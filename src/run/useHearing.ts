import { useEffect, useState } from 'react';
import type { AudioLevelMeter } from '../tracking/audioLevel';

const CHECK_MS = 1200;

/** `asleep`: the browser waits for a tap, or the phone has given the microphone to a call. `broken`: no sound will ever come. */
export type Hearing = 'awake' | 'asleep' | 'broken';

function check(meter: AudioLevelMeter): Hearing {
  if (meter.broken) return 'broken';
  return meter.awake ? 'awake' : 'asleep';
}

/** Whether sound is coming in. */
export function useHearing(meter: AudioLevelMeter | null): Hearing {
  const [hearing, setHearing] = useState<Hearing>('awake');
  useEffect(() => {
    setHearing('awake');
    if (!meter) return undefined;
    const timer = window.setInterval(() => setHearing(check(meter)), CHECK_MS);
    return () => window.clearInterval(timer);
  }, [meter]);
  return hearing;
}
