import {
  CHEEK_DEPTH_POINTS,
  EYE_OUTER_LEFT,
  EYE_OUTER_RIGHT,
  INNER_GAP_PAIRS,
  LANDMARK_COUNT_MIN,
  LIP_DEPTH_POINTS,
  LOWER_LIP_PAIRS,
  MOUTH_CORNER_LEFT,
  MOUTH_CORNER_RIGHT,
  UPPER_LIP_PAIRS,
} from './landmarks';
import type { Blendshapes, ColorStats, LipFeatures, Point } from './types';

export const NO_COLOR: ColorStats = Object.freeze({ teeth: 0, tongue: 0, dark: 0, n: 0 });

const ORIGIN: Point = { x: 0, y: 0, z: 0 };
const MIN_SCALE = 1e-6;

function at(points: readonly Point[], index: number): Point {
  return points[index] ?? ORIGIN;
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function meanPairDistance(points: readonly Point[], pairs: ReadonlyArray<readonly [number, number]>): number {
  const total = pairs.reduce((sum, [a, b]) => sum + distance(at(points, a), at(points, b)), 0);
  return total / pairs.length;
}

function meanDepth(points: readonly Point[], indices: readonly number[]): number {
  const total = indices.reduce((sum, i) => sum + (at(points, i).z ?? 0), 0);
  return total / indices.length;
}

function score(blend: Blendshapes, name: string): number {
  return blend[name] ?? 0;
}

function sidePair(blend: Blendshapes, base: string): number {
  return (score(blend, `${base}Left`) + score(blend, `${base}Right`)) / 2;
}

/**
 * Turns one frame of MediaPipe output into Lip Check features.
 * `points` must be in isotropic units (pixels), not MediaPipe's normalised [0,1] image coordinates.
 * Returns null when the landmark set is incomplete or the face is degenerate.
 */
export function extractFeatures(
  points: readonly Point[],
  blend: Blendshapes,
  color: ColorStats = NO_COLOR,
): LipFeatures | null {
  if (points.length < LANDMARK_COUNT_MIN) return null;
  const scale = distance(at(points, EYE_OUTER_RIGHT), at(points, EYE_OUTER_LEFT));
  if (!(scale > MIN_SCALE)) return null;

  // Depth grows away from the camera, so lips in front of the cheeks have a smaller z.
  const protrusion = (meanDepth(points, CHEEK_DEPTH_POINTS) - meanDepth(points, LIP_DEPTH_POINTS)) / scale;

  return {
    mouthWidth: distance(at(points, MOUTH_CORNER_RIGHT), at(points, MOUTH_CORNER_LEFT)) / scale,
    innerGap: meanPairDistance(points, INNER_GAP_PAIRS) / scale,
    upperLip: meanPairDistance(points, UPPER_LIP_PAIRS) / scale,
    lowerLip: meanPairDistance(points, LOWER_LIP_PAIRS) / scale,
    protrusion,
    jawOpen: score(blend, 'jawOpen'),
    pucker: score(blend, 'mouthPucker'),
    funnel: score(blend, 'mouthFunnel'),
    rollLower: score(blend, 'mouthRollLower'),
    rollUpper: score(blend, 'mouthRollUpper'),
    close: score(blend, 'mouthClose'),
    press: sidePair(blend, 'mouthPress'),
    stretch: sidePair(blend, 'mouthStretch'),
    smile: sidePair(blend, 'mouthSmile'),
    upperUp: sidePair(blend, 'mouthUpperUp'),
    lowerDown: sidePair(blend, 'mouthLowerDown'),
    shrugLower: score(blend, 'mouthShrugLower'),
    color,
  };
}
