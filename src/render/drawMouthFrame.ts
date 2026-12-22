import type { ArticulationClass, Point } from '../lips/types';
import { CROP_SIZE, toCropSpace, type CropBox } from '../tracking/mouthCrop';
import type { RecordedFrame } from '../tracking/takeRecorder';
import { drawFocus, drawLipOverlay, type OverlayStyle } from './drawLips';

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface MouthFrameOptions {
  /** Lip contour on top of the photo, or null for the bare close-up. */
  readonly overlay: OverlayStyle | null;
  readonly focus: ArticulationClass | null;
  readonly focusColor: string;
  /** Multiplies the focus stroke width (1 suits a 288-px-wide still). */
  readonly strokeScale: number;
}

/** Where a tracked point lands when the frame's close-up is drawn into `dest`, mirrored like a selfie. */
export function closeUpMap(box: CropBox, dest: Rect): (p: Point) => Point {
  return (p) => {
    const c = toCropSpace(p, box);
    return { x: dest.x + dest.w - (c.x * dest.w) / CROP_SIZE.w, y: dest.y + (c.y * dest.h) / CROP_SIZE.h };
  };
}

/**
 * Draws a recorded mouth close-up into `dest`, mirrored like the selfie preview, with the lip contour and the
 * focus mark (what the verdict is about) on top. Returns false when the frame has no close-up.
 */
export function drawMouthFrame(ctx: CanvasRenderingContext2D, frame: RecordedFrame, dest: Rect, options: MouthFrameOptions): boolean {
  const { crop, cropBox, points } = frame;
  if (!crop || !cropBox) return false;
  ctx.save();
  ctx.beginPath();
  ctx.rect(dest.x, dest.y, dest.w, dest.h);
  ctx.clip();
  ctx.save();
  ctx.translate(dest.x * 2 + dest.w, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(crop, 0, 0, crop.width, crop.height, dest.x, dest.y, dest.w, dest.h);
  ctx.restore();
  if (points) {
    const map = closeUpMap(cropBox, dest);
    if (options.overlay) drawLipOverlay(ctx, points, options.overlay, map);
    if (options.focus) drawFocus(ctx, points, options.focus, options.focusColor, map, options.strokeScale);
  }
  ctx.restore();
  return true;
}
