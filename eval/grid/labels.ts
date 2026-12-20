import type { ArticulationClass } from '../../src/lips/types';
import type { AlignedWord } from './align';

/**
 * Which lip shapes each GRID word shows, judged from its phonemes (British English).
 * `onset`/`offset` label the first/last sound; `body` is everything in between.
 * 'skip' marks shapes too close to a target class to call "other" (rounded vowels like /uː/, /əʊ/, the rounded
 * /s/ of "soon" and /f/ of "four", /dʒ/, the medial /v/ of "seven"): they are left out of training rather than
 * labelled wrongly.
 */
export interface WordSounds {
  readonly onset: ArticulationClass | 'skip';
  readonly offset?: ArticulationClass | 'skip';
  readonly body: 'other' | 'skip';
}

const OTHER: WordSounds = { onset: 'other', body: 'other' };
const ROUNDED: WordSounds = { onset: 'skip', body: 'skip' };
const UNKNOWN: WordSounds = { onset: 'skip', offset: 'skip', body: 'skip' };

export const GRID_WORDS: Readonly<Record<string, WordSounds>> = {
  // commands
  bin: { onset: 'closed', body: 'other' },
  lay: OTHER,
  place: { onset: 'closed', offset: 'spread', body: 'other' },
  set: { onset: 'spread', body: 'other' },
  // colours
  blue: { onset: 'closed', body: 'skip' },
  green: OTHER,
  red: OTHER, // English /r/ is slightly rounded; labelling it "other" teaches the model that /r/ is not /w/
  white: { onset: 'round', body: 'other' },
  // prepositions
  at: OTHER,
  by: { onset: 'closed', body: 'other' },
  in: OTHER,
  with: { onset: 'round', offset: 'dental', body: 'other' },
  // letters (GRID has no "w")
  a: OTHER,
  b: { onset: 'closed', body: 'other' },
  c: { onset: 'spread', body: 'other' },
  d: OTHER,
  e: OTHER,
  f: { onset: 'other', offset: 'lipTeeth', body: 'other' },
  g: { onset: 'skip', body: 'other' },
  h: { onset: 'other', offset: 'skip', body: 'other' },
  i: OTHER,
  j: { onset: 'skip', body: 'other' },
  k: OTHER,
  l: OTHER,
  m: { onset: 'other', offset: 'closed', body: 'other' },
  n: OTHER,
  o: ROUNDED,
  p: { onset: 'closed', body: 'other' },
  q: ROUNDED,
  r: OTHER,
  s: { onset: 'other', offset: 'spread', body: 'other' },
  t: OTHER,
  u: ROUNDED,
  v: { onset: 'lipTeeth', body: 'other' },
  x: { onset: 'other', offset: 'spread', body: 'other' },
  y: { onset: 'round', body: 'other' },
  z: { onset: 'spread', body: 'other' },
  // digits
  zero: { onset: 'spread', body: 'skip' },
  one: { onset: 'round', body: 'other' },
  two: ROUNDED,
  three: { onset: 'dental', body: 'other' },
  four: { onset: 'skip', body: 'skip' }, // like "soon": the lips round for /ɔː/ during the /f/, so it looks like W
  five: { onset: 'lipTeeth', offset: 'lipTeeth', body: 'other' },
  six: { onset: 'spread', offset: 'spread', body: 'other' },
  seven: { onset: 'spread', body: 'skip' },
  eight: OTHER,
  nine: OTHER,
  // adverbs
  again: OTHER,
  now: { onset: 'other', offset: 'skip', body: 'other' },
  please: { onset: 'closed', offset: 'spread', body: 'other' },
  soon: ROUNDED,
};

export const GRID_VOCABULARY = Object.keys(GRID_WORDS);

const SILENCE = new Set(['sil', 'sp']);

/**
 * Label windows, measured rather than assumed: averaged over GRID speakers, lip shapes peak 0–100 ms after the
 * aligned word start (pucker for W, lower lip under the teeth for F/V) and around the aligned word end for final
 * consonants. See eval/README.md.
 */
export const LABELING = {
  onsetPreMs: 20,
  onsetPostMs: 100,
  offsetPreMs: 60,
  offsetPostMs: 40,
  /** Lips move before speech starts and relax after it ends: those silence frames are neither rest nor sound. */
  transitionMs: 120,
  /** "other" frames this close to a labelled sound are boundary cases and are dropped. */
  guardFrames: 1,
  /** Silence is plentiful; keep every n-th resting frame so it does not swamp the "other" class. */
  restStride: 3,
} as const;

type Claim = ArticulationClass | 'skip' | 'rest';

/** null = frame not used for training. */
export type FrameLabel = ArticulationClass | null;

const isSound = (c: Claim): c is Exclude<ArticulationClass, 'other'> => c !== 'other' && c !== 'skip' && c !== 'rest';

function resolveClaims(claims: readonly Claim[]): Claim | null {
  const sounds = claims.filter(isSound);
  if (sounds.length > 0) return sounds.every((s) => s === sounds[0]) ? (sounds[0] ?? null) : null;
  if (claims.includes('skip')) return null;
  if (claims.includes('other')) return 'other';
  return claims.includes('rest') ? 'rest' : null;
}

const frameCentres = (count: number, fps: number): number[] => Array.from({ length: count }, (_, i) => ((i + 0.5) * 1000) / fps);

/** One training label per video frame of a GRID clip, from its word alignment. */
export function labelFrames(words: readonly AlignedWord[], frameCount: number, fps: number): FrameLabel[] {
  const centres = frameCentres(frameCount, fps);
  const claims: Claim[][] = centres.map(() => []);
  const claim = (from: number, to: number, what: Claim, endInclusive: boolean): void => {
    centres.forEach((c, i) => {
      if (c >= from && (endInclusive ? c <= to : c < to)) claims[i]?.push(what);
    });
  };

  words.forEach((w, k) => {
    if (SILENCE.has(w.word)) {
      claim(w.start, w.end, 'rest', false);
      const prev = words[k - 1];
      const next = words[k + 1];
      if (next && !SILENCE.has(next.word)) claim(w.end - LABELING.transitionMs, w.end, 'skip', false);
      if (prev && !SILENCE.has(prev.word)) claim(w.start, w.start + LABELING.transitionMs, 'skip', true);
      return;
    }
    const sounds = GRID_WORDS[w.word] ?? UNKNOWN;
    claim(w.start, w.end, sounds.body, false);
    claim(w.start - LABELING.onsetPreMs, w.start + LABELING.onsetPostMs, sounds.onset, false);
    if (sounds.offset) claim(w.end - LABELING.offsetPreMs, w.end + LABELING.offsetPostMs, sounds.offset, false);
  });

  const resolved = claims.map(resolveClaims);
  const nearSound = (i: number): boolean => {
    for (let d = -LABELING.guardFrames; d <= LABELING.guardFrames; d += 1) {
      const r = resolved[i + d];
      if (d !== 0 && r !== undefined && r !== null && isSound(r)) return true;
    }
    return false;
  };
  return resolved.map((r, i) => {
    if (r === null || isSound(r)) return r;
    if (nearSound(i)) return null;
    if (r === 'rest') return i % LABELING.restStride === 0 ? 'other' : null;
    return r === 'skip' ? null : r;
  });
}

function framesBetween(from: number, to: number, frameCount: number, fps: number): number[] {
  return frameCentres(frameCount, fps).flatMap((c, i) => (c >= from && c < to ? [i] : []));
}

/**
 * Resting-lips frames, like the app's calibration: the leading silence well before the first word. When the clip
 * starts talking too soon to give `minFrames`, the trailing silence (well after the last word) is added.
 */
export function restFrameIndices(words: readonly AlignedWord[], frameCount: number, fps: number, minFrames = 0): number[] {
  const speech = words.filter((w) => !SILENCE.has(w.word));
  const firstWord = speech[0];
  const lastWord = speech[speech.length - 1];
  if (!firstWord || !lastWord) return [];
  const first = words[0];
  const leading =
    first && SILENCE.has(first.word)
      ? framesBetween(first.start, Math.min(first.end, firstWord.start - LABELING.transitionMs), frameCount, fps)
      : [];
  if (leading.length >= minFrames) return leading;
  const last = words[words.length - 1];
  const trailing =
    last && SILENCE.has(last.word)
      ? framesBetween(Math.max(last.start, lastWord.end + LABELING.transitionMs), last.end, frameCount, fps)
      : [];
  return [...leading, ...trailing];
}
