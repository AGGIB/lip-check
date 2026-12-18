import type { FaceLandmarkerResult } from '@mediapipe/tasks-vision';
import { extractFeatures, NO_COLOR } from '../lips/features';
import { INNER_LIP_RING } from '../lips/landmarks';
import { mouthColorStats } from '../lips/mouthColor';
import type { Blendshapes, ColorStats, Point } from '../lips/types';
import type { TrackedFrame } from './takeRecorder';

const COLOR_SAMPLE_WIDTH = 64;
const MIN_MOUTH_OPENING_PX = 2;

type Source = HTMLVideoElement | HTMLCanvasElement | ImageBitmap;

/** Converts MediaPipe output (normalised coords) into Lip Check frames, sampling inner-mouth colours from the image. */
export class FrameAnalyzer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
  }

  analyze(source: Source, width: number, height: number, result: FaceLandmarkerResult, t: number, level: number): TrackedFrame {
    const landmarks = result.faceLandmarks[0];
    if (!landmarks || width <= 0 || height <= 0) return { t, level, features: null, points: null };
    const points: Point[] = landmarks.map((l) => ({ x: l.x * width, y: l.y * height, z: l.z * width }));
    const blend: Blendshapes = Object.fromEntries(
      (result.faceBlendshapes[0]?.categories ?? []).map((c) => [c.categoryName, c.score]),
    );
    const features = extractFeatures(points, blend, this.sampleColor(source, points));
    return { t, level, features, points };
  }

  private sampleColor(source: Source, points: readonly Point[]): ColorStats {
    const ring = INNER_LIP_RING.map((i) => points[i]).filter((p): p is Point => p !== undefined);
    if (!this.ctx || ring.length < 3) return NO_COLOR;
    const xs = ring.map((p) => p.x);
    const ys = ring.map((p) => p.y);
    const x0 = Math.min(...xs);
    const y0 = Math.min(...ys);
    const bw = Math.max(...xs) - x0;
    const bh = Math.max(...ys) - y0;
    if (bh < MIN_MOUTH_OPENING_PX || bw < MIN_MOUTH_OPENING_PX) return NO_COLOR; // lips closed
    const scale = COLOR_SAMPLE_WIDTH / bw;
    const cw = COLOR_SAMPLE_WIDTH;
    const ch = Math.max(1, Math.round(bh * scale));
    this.canvas.width = cw;
    this.canvas.height = ch;
    this.ctx.drawImage(source, x0, y0, bw, bh, 0, 0, cw, ch);
    const polygon = ring.map((p) => ({ x: (p.x - x0) * scale, y: (p.y - y0) * scale }));
    return mouthColorStats(this.ctx.getImageData(0, 0, cw, ch), polygon);
  }
}
