import { useEffect, useState } from 'react';
import { toVector } from '../lips/baseline';
import { classify } from '../lips/classifier';
import { LIP_MODEL } from '../lips/model';
import type { ArticulationClass, Baseline } from '../lips/types';
import type { LipTracker } from './lipTracker';

const SMOOTHING = 0.3;
/** Goes on above, off below: no flicker while the learner is searching for the shape. */
const ON = 0.55;
const OFF = 0.35;

/** True while the learner's lips hold the target shape. Only for shapes the camera can tell from resting lips. */
export function useShapeMatch(tracker: LipTracker | null, baseline: Baseline | null, target: ArticulationClass | null): boolean {
  const [matched, setMatched] = useState(false);
  useEffect(() => {
    setMatched(false);
    if (!tracker || !baseline || !target) return undefined;
    let [sure, on] = [0, false];
    return tracker.subscribe((frame) => {
      const p = frame.features ? classify(toVector(frame.features, baseline), LIP_MODEL)[target] : 0;
      sure += (p - sure) * SMOOTHING;
      const next = on ? sure > OFF : sure > ON;
      if (next !== on) setMatched(next);
      on = next;
    });
  }, [tracker, baseline, target]);
  return matched;
}
