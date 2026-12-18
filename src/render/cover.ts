import type { Point } from '../lips/types';

export interface CoverTransform {
  /** Source pixels → box pixels. */
  readonly scale: number;
  readonly map: (p: Point) => Point;
}

/**
 * Same geometry as CSS `object-fit: cover`: maps a point in the video to where it is drawn inside a box,
 * optionally mirrored (selfie view). Used to keep the lip overlay glued to the lips at any screen size.
 */
export function coverTransform(srcW: number, srcH: number, boxW: number, boxH: number, mirror: boolean): CoverTransform {
  if (srcW <= 0 || srcH <= 0 || boxW <= 0 || boxH <= 0) return { scale: 1, map: (p) => ({ x: p.x, y: p.y }) };
  const scale = Math.max(boxW / srcW, boxH / srcH);
  const offsetX = (boxW - srcW * scale) / 2;
  const offsetY = (boxH - srcH * scale) / 2;
  return {
    scale,
    map: (p) => {
      const x = offsetX + p.x * scale;
      return { x: mirror ? boxW - x : x, y: offsetY + p.y * scale };
    },
  };
}
