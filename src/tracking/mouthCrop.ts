import { MOUTH_CORNER_LEFT, MOUTH_CORNER_RIGHT } from '../lips/landmarks';
import type { Point } from '../lips/types';
import type { Picture } from './faceEngine';

export interface CropBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Size of stored mouth close-ups (3:2). Sharp enough for the 720-px share clip, small enough to keep ~100 per take. */
export const CROP_SIZE = { w: 360, h: 240 } as const;

const WIDTH_PER_MOUTH = 2.4;
const MIN_WIDTH = 60;
const SMOOTHING = 0.5;

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

/** A stable 3:2 box around the mouth, in video pixels. Smoothed against the previous box to avoid jitter. */
export function mouthCropBox(points: readonly Point[], videoW: number, videoH: number, prev: CropBox | null = null): CropBox | null {
  const right = points[MOUTH_CORNER_RIGHT];
  const left = points[MOUTH_CORNER_LEFT];
  const top = points[0];
  const bottom = points[17];
  if (!right || !left || !top || !bottom || videoW <= 0 || videoH <= 0) return null;
  const mouth = Math.hypot(left.x - right.x, left.y - right.y);
  const w = Math.min(Math.max(mouth * WIDTH_PER_MOUTH, MIN_WIDTH), videoW, videoH * 1.5);
  const h = w / 1.5;
  const cx = (left.x + right.x) / 2;
  const cy = (top.y + bottom.y) / 2;
  const raw = {
    x: Math.min(Math.max(cx - w / 2, 0), videoW - w),
    y: Math.min(Math.max(cy - h / 2, 0), videoH - h),
    w,
    h,
  };
  if (!prev) return raw;
  return { x: lerp(prev.x, raw.x, SMOOTHING), y: lerp(prev.y, raw.y, SMOOTHING), w: lerp(prev.w, raw.w, SMOOTHING), h: lerp(prev.h, raw.h, SMOOTHING) };
}

/** Maps a video-pixel point into the stored crop's pixel space. */
export function toCropSpace(p: Point, box: CropBox): Point {
  return { x: ((p.x - box.x) / box.w) * CROP_SIZE.w, y: ((p.y - box.y) / box.h) * CROP_SIZE.h };
}

export async function captureCrop({ source }: Picture, box: CropBox): Promise<ImageBitmap | null> {
  try {
    return await createImageBitmap(source, box.x, box.y, box.w, box.h, {
      resizeWidth: CROP_SIZE.w,
      resizeHeight: CROP_SIZE.h,
      resizeQuality: 'medium',
    });
  } catch {
    return null; // video not ready / detached: the frame simply has no close-up
  }
}
