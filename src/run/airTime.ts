import type { Sound } from '../drills/drills';
import { SOUND_RULES } from '../judge/decide';
import { EAR } from '../voice/liveEar';

export interface AirTime {
  /** The sound to judge is the last one: the ear waits for the end of the word. */
  readonly wholeWord: boolean;
  /** No verdict after this long: the microphone went away in the middle of the word, and the word starts again. */
  readonly lostMs: number;
}

const LOST_MS = 1600;
/** From the longest word on: a slow phone needs a moment to notice the voice, and another one to think. */
const LATE_MS = 700;

/** How long the cat may have to hang in the air for this sound. */
export const airTime = (sound: Sound): AirTime =>
  SOUND_RULES[sound].head === 'ending' ? { wholeWord: true, lostMs: EAR.longestMs + LATE_MS } : { wholeWord: false, lostMs: LOST_MS };

const CLIP = { beforeMs: 150, afterMs: 1100 } as const;

/** From when to when to keep the learner's own voice. A word that is heard out is over at its verdict: a slow last O must not be cut off. */
export const clipSpan = (sound: Sound, spokenAt: number, judgedAt: number): readonly [from: number, to: number] => {
  const usual = spokenAt + CLIP.afterMs;
  return [spokenAt - CLIP.beforeMs, airTime(sound).wholeWord ? Math.max(usual, judgedAt) : usual];
};
