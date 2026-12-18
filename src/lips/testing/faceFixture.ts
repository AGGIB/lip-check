import type { Point } from '../types';

export interface FaceShape {
  /** Distance between outer eye corners, in pixels. */
  eyeDistance: number;
  mouthWidth: number;
  innerGap: number;
  upperLip: number;
  lowerLip: number;
  /** How far the lip centre sits in front of the cheeks (positive = protruding), in pixels. */
  protrusion: number;
  /** Multiplies every coordinate — used to check scale invariance. */
  scale: number;
}

export const NEUTRAL_SHAPE: FaceShape = {
  eyeDistance: 100,
  mouthWidth: 50,
  innerGap: 0,
  upperLip: 8,
  lowerLip: 10,
  protrusion: 4,
  scale: 1,
};

/**
 * Builds a synthetic 478-point face whose lip measurements match `shape`.
 * Only the indices Lip Check reads are placed meaningfully; the rest sit at the origin.
 */
export function makeFace(overrides: Partial<FaceShape> = {}): Point[] {
  const s = { ...NEUTRAL_SHAPE, ...overrides };
  const cx = 200;
  const mouthY = 260;
  const points: Point[] = Array.from({ length: 478 }, () => ({ x: 0, y: 0, z: 0 }));
  const put = (i: number, x: number, y: number, z = 0): void => {
    points[i] = { x: x * s.scale, y: y * s.scale, z: z * s.scale };
  };

  put(33, cx - s.eyeDistance / 2, 150);
  put(263, cx + s.eyeDistance / 2, 150);
  put(61, cx - s.mouthWidth / 2, mouthY);
  put(291, cx + s.mouthWidth / 2, mouthY);

  const innerTop = mouthY - s.innerGap / 2;
  const innerBottom = mouthY + s.innerGap / 2;
  const lipZ = -s.protrusion;
  // centre + two side columns, all with identical vertical measurements
  const columns: ReadonlyArray<readonly [number, number, number, number, number]> = [
    // [x, outerTop, innerTop, innerBottom, outerBottom] index sets are mapped below
    [cx, 0, 13, 14, 17],
    [cx - 10, 37, 82, 87, 84],
    [cx + 10, 267, 312, 317, 314],
  ];
  for (const [x, outerTopIdx, innerTopIdx, innerBottomIdx, outerBottomIdx] of columns) {
    put(outerTopIdx, x, innerTop - s.upperLip, lipZ);
    put(innerTopIdx, x, innerTop, lipZ);
    put(innerBottomIdx, x, innerBottom, lipZ);
    put(outerBottomIdx, x, innerBottom + s.lowerLip, lipZ);
  }
  put(234, cx - 80, 230, 0);
  put(454, cx + 80, 230, 0);
  return points;
}
