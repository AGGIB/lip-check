import type { Point } from '../../src/lips/types';
import { CROP_SIZE, mouthCropBox, type CropBox } from '../../src/tracking/mouthCrop';
import type { RecordedFrame } from '../../src/tracking/takeRecorder';

/**
 * Real tracking data for the video: a GRID clip (CC BY 4.0) and the landmarks the app's own pipeline found on it
 * (eval/extract.ts --keep). Every frame is decoded up front, so drawing a frame is synchronous and deterministic.
 */
export interface Footage {
  readonly id: string;
  readonly fps: number;
  readonly width: number;
  readonly height: number;
  readonly frames: readonly RecordedFrame[];
  readonly images: readonly ImageBitmap[];
}

interface KeepFile {
  readonly width: number;
  readonly height: number;
  readonly fps: number;
  readonly frames: ReadonlyArray<{ readonly t: number; readonly points: readonly number[] | null }>;
}

function unpack(flat: readonly number[] | null): Point[] | null {
  if (!flat) return null;
  const out: Point[] = [];
  for (let i = 0; i + 2 < flat.length; i += 3) out.push({ x: flat[i] ?? 0, y: flat[i + 1] ?? 0, z: flat[i + 2] ?? 0 });
  return out;
}

function once(target: HTMLMediaElement, event: string): Promise<void> {
  return new Promise((resolve, reject) => {
    target.addEventListener(event, () => resolve(), { once: true });
    target.addEventListener('error', () => reject(new Error(`could not load ${target.src}`)), { once: true });
  });
}

async function decodeFrames(url: string, count: number, fps: number): Promise<ImageBitmap[]> {
  const video = document.createElement('video');
  video.muted = true;
  video.preload = 'auto';
  video.src = url;
  await once(video, 'loadeddata');
  const images: ImageBitmap[] = [];
  for (let i = 0; i < count; i += 1) {
    const seeked = once(video, 'seeked');
    video.currentTime = (i + 0.5) / fps;
    await seeked;
    images.push(await createImageBitmap(video));
  }
  return images;
}

export async function loadFootage(id: string): Promise<Footage> {
  const response = await fetch(`/eval/data/keep/${id}.json`);
  if (!response.ok) throw new Error(`missing footage ${id}: run eval/extract.ts with --keep`);
  const data = (await response.json()) as KeepFile;
  const images = await decodeFrames(`/eval/data/keep/${id}.mp4`, data.frames.length, data.fps);
  const frames: RecordedFrame[] = [];
  let prev: CropBox | null = null;
  for (const [i, f] of data.frames.entries()) {
    const points = unpack(f.points);
    const image = images[i];
    const box: CropBox | null = points ? mouthCropBox(points, data.width, data.height, prev) : null;
    prev = box ?? prev;
    const crop =
      box && image
        ? await createImageBitmap(image, box.x, box.y, box.w, box.h, {
            resizeWidth: CROP_SIZE.w,
            resizeHeight: CROP_SIZE.h,
            resizeQuality: 'high',
          })
        : null;
    frames.push({ t: (i * 1000) / data.fps, level: 0, features: null, points, crop, cropBox: box });
  }
  return { id, fps: data.fps, width: data.width, height: data.height, frames, images };
}

export function frameIndex(f: Footage, seconds: number): number {
  return Math.min(f.frames.length - 1, Math.max(0, Math.floor(seconds * f.fps)));
}

/** Landmarks at a time between frames, linearly interpolated and lightly smoothed (for big vector lips). */
export function pointsAt(f: Footage, seconds: number): Point[] | null {
  const x = Math.max(0, seconds * f.fps - 0.5);
  const i = Math.min(f.frames.length - 1, Math.floor(x));
  const k = x - i;
  const pick = (j: number): readonly Point[] | null => f.frames[Math.min(f.frames.length - 1, Math.max(0, j))]?.points ?? null;
  const rings = [pick(i - 1), pick(i), pick(i + 1), pick(i + 2)];
  if (rings.some((r) => r === null)) return pick(i) ? [...(pick(i) as Point[])] : null;
  const [a, b, c, d] = rings as Point[][];
  const smooth = (p: Point[], q: Point[], r: Point[], j: number): Point => ({
    x: 0.25 * (p[j]?.x ?? 0) + 0.5 * (q[j]?.x ?? 0) + 0.25 * (r[j]?.x ?? 0),
    y: 0.25 * (p[j]?.y ?? 0) + 0.5 * (q[j]?.y ?? 0) + 0.25 * (r[j]?.y ?? 0),
  });
  return (b ?? []).map((_, j) => {
    const now = smooth(a ?? [], b ?? [], c ?? [], j);
    const next = smooth(b ?? [], c ?? [], d ?? [], j);
    return { x: now.x + (next.x - now.x) * k, y: now.y + (next.y - now.y) * k };
  });
}
