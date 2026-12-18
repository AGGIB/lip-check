import type { LipFeatures, Point } from '../lips/types';
import { createFaceLandmarker } from '../tracking/faceLandmarker';
import { FrameAnalyzer } from '../tracking/frameAnalyzer';

/**
 * Dev-only page (eval.html): runs the exact in-app pipeline (MediaPipe → FrameAnalyzer → features) on video files,
 * frame by frame, so the classifier can be trained and evaluated on real faces (GRID corpus) from Node via Playwright.
 */

export interface EvalFrame {
  readonly t: number;
  readonly features: LipFeatures | null;
  /** Flattened x, y, z of all landmarks in video pixels (only when requested — used for the launch video). */
  readonly points: readonly number[] | null;
}

export interface EvalClip {
  readonly width: number;
  readonly height: number;
  readonly fps: number;
  readonly frames: readonly EvalFrame[];
}

interface LipEvalApi {
  extract(url: string, fps: number, withPoints: boolean): Promise<EvalClip>;
}

declare global {
  interface Window {
    lipEval?: LipEvalApi;
  }
}

function waitFor(target: HTMLMediaElement, event: string): Promise<void> {
  return new Promise((resolve, reject) => {
    target.addEventListener(event, () => resolve(), { once: true });
    target.addEventListener('error', () => reject(new Error(`media error while waiting for "${event}"`)), { once: true });
  });
}

async function seek(video: HTMLVideoElement, time: number): Promise<void> {
  const seeked = waitFor(video, 'seeked');
  video.currentTime = time;
  await seeked;
}

const round1 = (v: number): number => Math.round(v * 10) / 10;
const pack = (points: readonly Point[]): number[] => points.flatMap((p) => [round1(p.x), round1(p.y), round1(p.z ?? 0)]);

async function extract(url: string, fps: number, withPoints: boolean): Promise<EvalClip> {
  const video = document.createElement('video');
  video.muted = true;
  video.preload = 'auto';
  video.src = url;
  await waitFor(video, 'loadeddata');
  // VIDEO mode keeps tracking state between frames, so every clip gets a fresh landmarker.
  const landmarker = await createFaceLandmarker();
  const analyzer = new FrameAnalyzer();
  const count = Math.floor(video.duration * fps + 1e-6);
  const frames: EvalFrame[] = [];
  try {
    for (let i = 0; i < count; i += 1) {
      await seek(video, (i + 0.5) / fps); // middle of frame i: no ambiguity at frame boundaries
      const t = (i * 1000) / fps;
      const result = landmarker.detectForVideo(video, t + 1);
      const frame = analyzer.analyze(video, video.videoWidth, video.videoHeight, result, t, 0);
      frames.push({ t, features: frame.features, points: withPoints && frame.points ? pack(frame.points) : null });
    }
  } finally {
    landmarker.close();
  }
  return { width: video.videoWidth, height: video.videoHeight, fps, frames };
}

window.lipEval = { extract };
