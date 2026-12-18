import type { Baseline, LipFeatures } from './types';

/** One video frame of a recorded attempt: lip features (null if no face) and the mic level (RMS, 0..1). */
export interface TakeFrame {
  readonly t: number;
  readonly features: LipFeatures | null;
  readonly level: number;
}

export interface Take {
  readonly frames: readonly TakeFrame[];
  readonly baseline: Baseline;
}

export interface Onset {
  readonly t: number;
  readonly source: 'audio' | 'motion';
}

export const ONSET = {
  /** Percentile of mic levels treated as the room's noise floor. */
  floorPercentile: 0.2,
  floorMultiplier: 3,
  /** Below this RMS nothing counts as speech, however quiet the room. */
  minLevel: 0.02,
  /** Consecutive frames (≈100 ms at 30 fps) the signal must stay up — filters clicks. */
  sustainFrames: 3,
  /** Lip "motion energy" above rest that counts as starting to speak when the mic is unusable. */
  motionThreshold: 0.3,
} as const;

function percentile(values: readonly number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0;
}

function firstSustained(flags: readonly boolean[], run: number): number {
  for (let i = 0; i + run <= flags.length; i += 1) {
    if (flags.slice(i, i + run).every(Boolean)) return i;
  }
  return -1;
}

/** How far the lips are from their resting shape — a rough "is the mouth doing something" signal. */
export function motionEnergy(f: LipFeatures, b: Baseline): number {
  const rel = (v: number, base: number): number => (base > 1e-6 ? Math.abs(v / base - 1) : 0);
  return (
    rel(f.mouthWidth, b.mouthWidth) +
    3 * Math.abs(f.innerGap - b.innerGap) +
    rel(f.lowerLip, b.lowerLip) +
    f.pucker +
    f.rollLower +
    f.jawOpen
  );
}

function audioOnset(frames: readonly TakeFrame[]): Onset | null {
  const levels = frames.map((f) => f.level);
  if (Math.max(...levels) < ONSET.minLevel) return null;
  const threshold = Math.max(ONSET.floorMultiplier * percentile(levels, ONSET.floorPercentile), ONSET.minLevel);
  const index = firstSustained(levels.map((l) => l > threshold), ONSET.sustainFrames);
  const frame = frames[index];
  return frame ? { t: frame.t, source: 'audio' } : null;
}

function motionOnset(frames: readonly TakeFrame[], baseline: Baseline): Onset | null {
  const moving = frames.map((f) => (f.features ? motionEnergy(f.features, baseline) > ONSET.motionThreshold : false));
  const frame = frames[firstSustained(moving, ONSET.sustainFrames)];
  return frame ? { t: frame.t, source: 'motion' } : null;
}

/** When the learner started the word: from the mic if it heard speech, otherwise from lip movement. */
export function detectOnset(frames: readonly TakeFrame[], baseline: Baseline): Onset | null {
  if (frames.length === 0) return null;
  return audioOnset(frames) ?? motionOnset(frames, baseline);
}
