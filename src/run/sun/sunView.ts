import { EYE_OUTER_LEFT, EYE_OUTER_RIGHT, MOUTH_CORNER_LEFT, MOUTH_CORNER_RIGHT } from '../../lips/landmarks';
import type { Point } from '../../lips/types';
import type { Size } from '../../render/lipView';

/** Video point (cx, cy) sits in the middle of the sun, `scale` screen px per video px. */
export interface SunView {
  readonly scale: number;
  readonly cx: number;
  readonly cy: number;
}

/** Distance between the outer eye corners as a share of the sun: the face from the brows to the chin. */
const EYES_SHARE = 0.47;
/** Beyond this a front camera turns to mush. */
const MAX_ZOOM = 3.2;
const EASE = 0.2;
const LIDS = { right: [159, 145], left: [386, 374] } as const;
/** Opening of the eyes in distances between the eyes. */
const SHUT_BELOW = 0.045;

const clamp = (v: number, lo: number, hi: number): number => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));

export function coverView({ w, h }: Size, size: number): SunView {
  return { scale: Math.max(size / w, size / h), cx: w / 2, cy: h / 2 };
}

export function faceView(points: readonly Point[] | null, video: Size, size: number): SunView {
  const cover = coverView(video, size);
  const [a, b, c, d] = [EYE_OUTER_RIGHT, EYE_OUTER_LEFT, MOUTH_CORNER_RIGHT, MOUTH_CORNER_LEFT].map((i) => points?.[i]);
  if (!a || !b || !c || !d) return cover;
  const eyes = Math.hypot(b.x - a.x, b.y - a.y);
  if (eyes <= 0) return cover;
  const scale = clamp((size * EYES_SHARE) / eyes, cover.scale, cover.scale * MAX_ZOOM);
  const half = size / 2 / scale;
  return {
    scale,
    cx: clamp((a.x + b.x + c.x + d.x) / 4, half, video.w - half),
    cy: clamp((a.y + b.y + c.y + d.y) / 4, half, video.h - half),
  };
}

export function easeSun(from: SunView | null, to: SunView): SunView {
  if (!from) return to;
  const mix = (p: number, q: number): number => p + (q - p) * EASE;
  return { scale: mix(from.scale, to.scale), cx: mix(from.cx, to.cx), cy: mix(from.cy, to.cy) };
}

/** Video pixels → pixels of the sun, mirrored like a selfie. */
export function sunMap({ scale, cx, cy }: SunView, size: number): (p: Point) => Point {
  return (p) => ({ x: size / 2 - (p.x - cx) * scale, y: size / 2 + (p.y - cy) * scale });
}

/** The same as a CSS transform for a <video> laid out at its natural size with origin 0 0. */
export function sunTransform({ scale, cx, cy }: SunView, size: number): string {
  return `matrix(${-scale}, 0, 0, ${scale}, ${size / 2 + cx * scale}, ${size / 2 - cy * scale})`;
}

/** Degrees, clockwise on the mirrored picture. */
export function headTilt(points: readonly Point[]): number {
  const [a, b] = [points[EYE_OUTER_RIGHT], points[EYE_OUTER_LEFT]];
  return a && b ? (-Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + 0 : 0;
}

export function eyesShut(points: readonly Point[]): boolean {
  const [a, b] = [points[EYE_OUTER_RIGHT], points[EYE_OUTER_LEFT]];
  if (!a || !b) return false;
  const eyes = Math.hypot(b.x - a.x, b.y - a.y);
  return Object.values(LIDS).every(([up, down]) => {
    const [p, q] = [points[up], points[down]];
    return p !== undefined && q !== undefined && Math.hypot(p.x - q.x, p.y - q.y) / eyes < SHUT_BELOW;
  });
}

/** Length of each ray, 0–1: the voice from low at the bottom to high at the top, mirrored left to right. */
export function rays(spectrum: readonly number[], count: number): readonly number[] {
  return Array.from({ length: count }, (_, i) => {
    const up = 1 - Math.abs((2 * i) / count - 1); // 0 at the top, 1 at the bottom
    const at = (1 - up) * (spectrum.length - 5);
    const low = Math.floor(at);
    const value = (spectrum[low] ?? 0) + ((spectrum[low + 1] ?? 0) - (spectrum[low] ?? 0)) * (at - low);
    return Math.min(1, value * 1.15);
  });
}

/** A ray shoots out at once and comes back slowly: the time it takes for two thirds of the way. */
const OUT_MS = 34;
const BACK_MS = 121;
/** Closer than this it has arrived. */
const ARRIVED = 0.004;

/** The length of a ray `ms` later. The same on a phone that shows 60 frames a second and on one that shows 30. */
export function easeRay(from: number, to: number, ms: number): number {
  if (Math.abs(to - from) < ARRIVED) return to;
  return to + (from - to) * Math.exp(-Math.max(0, ms) / (to > from ? OUT_MS : BACK_MS));
}
