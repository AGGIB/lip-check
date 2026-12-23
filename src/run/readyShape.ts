import { SOUND_SPEC, type Drill } from '../drills/drills';
import type { ArticulationClass } from '../lips/types';

/**
 * The lips the cat waits for before the word: when he sees them, he gets ready to leap. Null when there is nothing to
 * wait for. Nobody rounds the lips for the last O of "puerto" that early, and closed lips look like resting ones: he
 * would charge before the learner does anything.
 */
export function readyShape({ sound, target }: Drill): ArticulationClass | null {
  if (SOUND_SPEC[sound].at === 'end') return null;
  return target === 'closed' || target === 'other' ? null : target;
}
