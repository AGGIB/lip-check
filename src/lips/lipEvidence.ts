import type { ArticulationClass, ClassProbabilities } from './types';
import { ARTICULATION_CLASSES } from './types';
import { toVector } from './baseline';
import { classify, type SoftmaxModel } from './classifier';
import type { Take } from './onset';

/** Strongest frames averaged per shape: a consonant is held for only a few of them. */
const TOP_K = 3;

interface FrameProbs {
  readonly index: number;
  readonly p: ClassProbabilities;
}

/** What the lips did in one stretch of a take. */
export interface LipEvidence {
  /** Inclusive frame-index range; [0, -1] when the stretch holds no frames. */
  readonly window: readonly [number, number];
  /** Share of frames in the stretch where the face was found. */
  readonly presence: number;
  readonly shapes: ClassProbabilities;
  /** The frame that shows a shape most clearly, or -1. */
  readonly bestFrame: (shape: ArticulationClass) => number;
}

export function windowIndices(take: Take, from: number, to: number): readonly [number, number] {
  const idx = take.frames.flatMap((f, i) => (f.t >= from && f.t <= to ? [i] : []));
  return idx.length > 0 ? [idx[0] ?? 0, idx[idx.length - 1] ?? 0] : [0, -1];
}

export function facePresence(take: Take, [start, end]: readonly [number, number]): number {
  const slice = take.frames.slice(start, end + 1);
  return slice.length === 0 ? 0 : slice.filter((f) => f.features !== null).length / slice.length;
}

function topKMean(values: readonly number[]): number {
  const top = [...values].sort((a, b) => b - a).slice(0, TOP_K);
  return top.length === 0 ? 0 : top.reduce((a, b) => a + b, 0) / top.length;
}

/** Reads the lips between two moments (same clock as the frames). */
export function readLips(take: Take, from: number, to: number, model: SoftmaxModel): LipEvidence {
  const window = windowIndices(take, from, to);
  const frames: readonly FrameProbs[] = take.frames.slice(window[0], window[1] + 1).flatMap((f, i) =>
    f.features ? [{ index: window[0] + i, p: classify(toVector(f.features, take.baseline), model) }] : [],
  );
  const shapes = Object.fromEntries(
    ARTICULATION_CLASSES.map((c) => [c, topKMean(frames.map((f) => f.p[c]))]),
  ) as Record<ArticulationClass, number>;
  return {
    window,
    presence: facePresence(take, window),
    shapes,
    bestFrame: (shape) =>
      frames.reduce<FrameProbs | null>((best, f) => (best === null || f.p[shape] > best.p[shape] ? f : best), null)?.index ?? -1,
  };
}
