import { MOUTH_CORNER_LEFT, MOUTH_CORNER_RIGHT } from '../lips/landmarks';
import type { Point } from '../lips/types';

/** Which part of the camera picture is on screen: video point (cx, cy) sits at the anchor, `scale` screen px per video px. */
export interface LipView {
  readonly scale: number;
  readonly cx: number;
  readonly cy: number;
}

export interface Size {
  readonly w: number;
  readonly h: number;
}

/** Where the mouth is held on screen, as shares of the box. The words and the button take the lower half. */
export const ANCHOR = { x: 0.5, y: 0.36 } as const;
/** The picture must reach this far down; below it lies the dark panel with the word, so an edge there is never seen. */
const COVERED = 0.72;
/** Mouth width as a share of the box when zoomed in. */
const MOUTH_SHARE = 0.44;
/** Beyond this the phone's front camera turns to mush. */
const MAX_ZOOM = 2.8;
const EASE = 0.14;

const clamp = (v: number, lo: number, hi: number): number => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));

/** Keeps the picture covering the box down to `floor`: no empty edges when the face is off to one side. */
function covering(view: LipView, video: Size, box: Size, floor: number): LipView {
  const { scale } = view;
  return {
    scale,
    cx: clamp(view.cx, (box.w * ANCHOR.x) / scale, video.w - (box.w * (1 - ANCHOR.x)) / scale),
    cy: clamp(view.cy, (box.h * ANCHOR.y) / scale, video.h - (box.h * (floor - ANCHOR.y)) / scale),
  };
}

/** The whole picture, like `object-fit: cover`. */
export function wideView(video: Size, box: Size): LipView {
  const scale = Math.max(box.w / video.w, box.h / video.h);
  return covering({ scale, cx: video.w / 2, cy: video.h / 2 }, video, box, 1);
}

/** Close-up of the lips. */
export function lipView(points: readonly Point[], video: Size, box: Size): LipView {
  const wide = wideView(video, box);
  const [right, left] = [points[MOUTH_CORNER_RIGHT], points[MOUTH_CORNER_LEFT]];
  if (!right || !left) return wide;
  const mouth = Math.hypot(left.x - right.x, left.y - right.y);
  if (mouth <= 0) return wide;
  const scale = clamp((box.w * MOUTH_SHARE) / mouth, wide.scale, wide.scale * MAX_ZOOM);
  return covering({ scale, cx: (left.x + right.x) / 2, cy: (left.y + right.y) / 2 }, video, box, COVERED);
}

/** One frame's step from the current view towards the wanted one: smooth, so tracking jitter never shakes the picture. */
export function easeView(from: LipView | null, to: LipView): LipView {
  if (!from) return to;
  const mix = (a: number, b: number): number => a + (b - a) * EASE;
  return { scale: mix(from.scale, to.scale), cx: mix(from.cx, to.cx), cy: mix(from.cy, to.cy) };
}

/** Video pixels → box pixels, mirrored like a selfie. */
export function viewMap(view: LipView, box: Size): (p: Point) => Point {
  return (p) => ({ x: box.w * (1 - ANCHOR.x) - (p.x - view.cx) * view.scale, y: box.h * ANCHOR.y + (p.y - view.cy) * view.scale });
}

/** The same mapping as a CSS transform for a <video> laid out at its natural size with origin 0 0. */
export function viewTransform(view: LipView, box: Size): string {
  const { scale, cx, cy } = view;
  return `matrix(${-scale}, 0, 0, ${scale}, ${box.w * (1 - ANCHOR.x) + cx * scale}, ${box.h * ANCHOR.y - cy * scale})`;
}
