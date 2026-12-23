import type { Point } from '../lips/types';

const PER_POINT = 3;

/** A face as plain numbers: they move between threads without a copy, while hundreds of small objects would be copied one by one. */
export function packPoints(points: readonly Point[]): Float32Array<ArrayBuffer> {
  const packed = new Float32Array(points.length * PER_POINT);
  points.forEach(({ x, y, z = 0 }, i) => {
    const at = i * PER_POINT;
    packed[at] = x;
    packed[at + 1] = y;
    packed[at + 2] = z;
  });
  return packed;
}

export function unpackPoints(packed: Float32Array): Point[] {
  return Array.from({ length: packed.length / PER_POINT }, (_, i) => {
    const at = i * PER_POINT;
    return { x: packed[at]!, y: packed[at + 1]!, z: packed[at + 2]! };
  });
}
