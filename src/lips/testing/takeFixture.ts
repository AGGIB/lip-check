import { buildBaseline } from '../baseline';
import { extractFeatures } from '../features';
import type { TakeFrame } from '../onset';
import type { Baseline, Blendshapes, ColorStats, LipFeatures } from '../types';
import { makeFace, type FaceShape } from './faceFixture';

export const FRAME_MS = 1000 / 30;

export interface Segment {
  readonly frames: number;
  readonly shape?: Partial<FaceShape>;
  readonly blend?: Blendshapes;
  readonly color?: ColorStats;
  readonly level?: number;
  /** When true the face is not detected in this segment. */
  readonly noFace?: boolean;
}

/** Lip shapes that read clearly as each articulation class with the bootstrap model. */
export const SHAPES = {
  rest: {},
  round: { shape: { mouthWidth: 40, innerGap: 4, protrusion: 10 }, blend: { mouthPucker: 0.8, mouthFunnel: 0.4 } },
  lipTeeth: {
    shape: { lowerLip: 3, innerGap: 2 },
    blend: { mouthRollLower: 0.7, mouthShrugLower: 0.3, mouthUpperUpLeft: 0.2, mouthUpperUpRight: 0.2 },
  },
  dental: { shape: { innerGap: 9 }, blend: { jawOpen: 0.12 }, color: { teeth: 0.2, tongue: 0.7, dark: 0.1, n: 80 } },
  spread: {
    shape: { mouthWidth: 58, innerGap: 2 },
    blend: { mouthStretchLeft: 0.4, mouthStretchRight: 0.4, mouthSmileLeft: 0.3, mouthSmileRight: 0.3 },
    color: { teeth: 0.8, tongue: 0, dark: 0.1, n: 30 },
  },
  vowel: { shape: { innerGap: 30, mouthWidth: 52 }, blend: { jawOpen: 0.5 } },
} as const satisfies Record<string, Omit<Segment, 'frames'>>;

function features(seg: Segment): LipFeatures | null {
  if (seg.noFace) return null;
  return extractFeatures(makeFace(seg.shape), seg.blend ?? {}, seg.color);
}

export function makeTakeFrames(segments: readonly Segment[]): TakeFrame[] {
  const frames: TakeFrame[] = [];
  for (const seg of segments) {
    for (let i = 0; i < seg.frames; i += 1) {
      frames.push({ t: frames.length * FRAME_MS, features: features(seg), level: seg.level ?? 0.004 });
    }
  }
  return frames;
}

export const REST_BASELINE: Baseline = buildBaseline([extractFeatures(makeFace(), {})!]);
