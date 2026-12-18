import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import type { AudioLevelMeter } from './audioLevel';
import { FrameAnalyzer } from './frameAnalyzer';
import type { TrackedFrame } from './takeRecorder';

type Listener = (frame: TrackedFrame) => void;

// Per-camera-frame callbacks where supported (Chrome, Safari, Firefox 132+); animation frames otherwise.
const supportsVideoFrames = (v: HTMLVideoElement): boolean => typeof v.requestVideoFrameCallback === 'function';

/**
 * Runs the face landmarker on every new camera frame and fans the result out to listeners
 * (live overlay, calibration, take recorder). Rendering stays outside React state for 30 fps.
 */
export class LipTracker {
  private readonly listeners = new Set<Listener>();
  private readonly analyzer = new FrameAnalyzer();
  private handle: number | null = null;
  private lastTimestamp = 0;
  private running = false;
  private latest: TrackedFrame | null = null;

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly landmarker: FaceLandmarker,
    private readonly meter: AudioLevelMeter | null,
  ) {}

  get last(): TrackedFrame | null {
    return this.latest;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.schedule();
  }

  stop(): void {
    this.running = false;
    if (this.handle === null) return;
    if (supportsVideoFrames(this.video)) this.video.cancelVideoFrameCallback(this.handle);
    else cancelAnimationFrame(this.handle);
    this.handle = null;
  }

  private schedule(): void {
    if (!this.running) return;
    const tick = (): void => this.tick();
    this.handle = supportsVideoFrames(this.video) ? this.video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
  }

  private tick(): void {
    const { video } = this;
    if (video.readyState >= 2 && video.videoWidth > 0) {
      // VIDEO mode rejects non-increasing timestamps; performance.now() can repeat within a frame.
      const t = Math.max(performance.now(), this.lastTimestamp + 1);
      this.lastTimestamp = t;
      const result = this.landmarker.detectForVideo(video, t);
      const frame = this.analyzer.analyze(video, video.videoWidth, video.videoHeight, result, t, this.meter?.level() ?? 0);
      this.latest = frame;
      this.listeners.forEach((listener) => listener(frame));
    }
    this.schedule();
  }
}
