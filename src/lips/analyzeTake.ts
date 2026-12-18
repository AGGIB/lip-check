import type { Drill, ErrorKind } from '../drills/drills';
import { toVector } from './baseline';
import { classify, type SoftmaxModel } from './classifier';
import { detectOnset, type Onset, type Take } from './onset';
import { wordScore, type TakeStatus } from './scoring';
import { ARTICULATION_CLASSES, type ArticulationClass, type ClassProbabilities } from './types';

export type UnclearReason = 'noFace' | 'noSpeech' | 'lowConfidence';

export interface TakeResult {
  readonly status: TakeStatus;
  readonly drillId: string;
  readonly expected: ArticulationClass;
  /** Dominant visible articulation in the window (ignoring vowels), null when nothing could be judged. */
  readonly produced: ArticulationClass | null;
  readonly pExpected: number;
  readonly pError: number;
  readonly errorKind?: ErrorKind;
  readonly reason?: UnclearReason;
  readonly score: number;
  /** Frame that best shows the verdict (the evidence still). -1 when there is none. */
  readonly keyFrameIndex: number;
  readonly onset: Onset | null;
  /** Inclusive frame-index range that was analysed. */
  readonly window: readonly [number, number];
}

export const ANALYSIS = {
  /** Lips shape a consonant before the voice starts, so look back further than forward. */
  preMs: 250,
  postMs: 200,
  /** The face must be visible in this share of frames close to the onset. */
  corePreMs: 150,
  minFacePresence: 0.6,
  topK: 3,
  okMin: 0.5,
  errorMin: 0.4,
  notEnoughMax: 0.25,
  producedMin: 0.25,
} as const;

interface FrameProbs {
  readonly index: number;
  readonly p: ClassProbabilities;
}

function windowIndices(take: Take, from: number, to: number): readonly [number, number] {
  const idx = take.frames.flatMap((f, i) => (f.t >= from && f.t <= to ? [i] : []));
  return idx.length > 0 ? [idx[0] ?? 0, idx[idx.length - 1] ?? 0] : [0, -1];
}

function facePresence(take: Take, [start, end]: readonly [number, number]): number {
  const slice = take.frames.slice(start, end + 1);
  return slice.length === 0 ? 0 : slice.filter((f) => f.features !== null).length / slice.length;
}

function topKMean(values: readonly number[], k: number): number {
  const top = [...values].sort((a, b) => b - a).slice(0, k);
  return top.length === 0 ? 0 : top.reduce((a, b) => a + b, 0) / top.length;
}

function aggregate(frames: readonly FrameProbs[]): ClassProbabilities {
  const entries = ARTICULATION_CLASSES.map((c) => [c, topKMean(frames.map((f) => f.p[c]), ANALYSIS.topK)] as const);
  return Object.fromEntries(entries) as Record<ArticulationClass, number>;
}

function dominant(agg: ClassProbabilities): ArticulationClass {
  const visible = ARTICULATION_CLASSES.filter((c) => c !== 'other');
  const best = visible.reduce((a, b) => (agg[b] > agg[a] ? b : a));
  return agg[best] >= ANALYSIS.producedMin ? best : 'other';
}

function bestFrame(frames: readonly FrameProbs[], cls: ArticulationClass): number {
  return frames.reduce((best, f) => (best === null || f.p[cls] > best.p[cls] ? f : best), null as FrameProbs | null)?.index ?? -1;
}

function unclear(drill: Drill, reason: UnclearReason, onset: Onset | null, window: readonly [number, number]): TakeResult {
  return {
    status: 'unclear',
    drillId: drill.id,
    expected: drill.target,
    produced: null,
    pExpected: 0,
    pError: 0,
    reason,
    score: 0,
    keyFrameIndex: -1,
    onset,
    window,
  };
}

/** Judges the target sound of one recorded attempt. Never guesses: low evidence → `unclear`. */
export function analyzeTake(take: Take, drill: Drill, model: SoftmaxModel): TakeResult {
  const onset = detectOnset(take.frames, take.baseline);
  if (!onset) return unclear(drill, 'noSpeech', null, [0, -1]);
  const window = windowIndices(take, onset.t - ANALYSIS.preMs, onset.t + ANALYSIS.postMs);
  const core = windowIndices(take, onset.t - ANALYSIS.corePreMs, onset.t + ANALYSIS.postMs);
  if (facePresence(take, core) < ANALYSIS.minFacePresence) return unclear(drill, 'noFace', onset, window);

  const frames: FrameProbs[] = take.frames.slice(window[0], window[1] + 1).flatMap((f, i) =>
    f.features ? [{ index: window[0] + i, p: classify(toVector(f.features, take.baseline), model) }] : [],
  );
  const agg = aggregate(frames);
  const pExpected = agg[drill.target];
  const errorClasses = Object.keys(drill.errors) as ArticulationClass[];
  const worstError = errorClasses.reduce<ArticulationClass | null>((a, b) => (a === null || agg[b] > agg[a] ? b : a), null);
  const pError = worstError ? agg[worstError] : 0;

  let status: TakeStatus;
  let errorKind: ErrorKind | undefined;
  let evidence: ArticulationClass = drill.target;
  if (pExpected >= ANALYSIS.okMin && pExpected >= pError) {
    status = 'ok';
  } else if (worstError && pError >= ANALYSIS.errorMin) {
    status = 'mistake';
    errorKind = drill.errors[worstError];
    evidence = worstError;
  } else if (pExpected < ANALYSIS.notEnoughMax) {
    status = 'mistake';
    errorKind = 'notEnough';
  } else {
    return { ...unclear(drill, 'lowConfidence', onset, window), pExpected, pError, produced: dominant(agg) };
  }

  return {
    status,
    drillId: drill.id,
    expected: drill.target,
    produced: dominant(agg),
    pExpected,
    pError,
    ...(errorKind ? { errorKind } : {}),
    score: wordScore(status, errorKind, pExpected, pError),
    keyFrameIndex: bestFrame(frames, evidence),
    onset,
    window,
  };
}
