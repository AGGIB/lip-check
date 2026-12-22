import { reportError } from '../app/reportError';
import type { AudioLevelMeter } from './audioLevel';
import type { FaceEngine } from './engineKeeper';
import { FrameAnalyzer } from './frameAnalyzer';
import type { TrackedFrame } from './takeRecorder';

type Listener = (frame: TrackedFrame) => void;

export const TRACKING = {
  /** Bad frames in a row before the engine counts as broken. One can happen while the camera turns. */
  maxFailures: 5,
} as const;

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
  private failures = 0;
  private latest: TrackedFrame | null = null;

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly engine: FaceEngine,
    private readonly meter: AudioLevelMeter | null,
    /** The engine is broken and the tracker has stopped. */
    private readonly onFailure: () => void,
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
    this.schedule(); // first, so that nothing below can end the loop by throwing
    const frame = this.track();
    if (!frame) return;
    this.latest = frame;
    this.listeners.forEach((listener) => listener(frame));
  }

  private track(): TrackedFrame | null {
    const { video, engine } = this;
    if (engine.lost()) return this.fail();
    if (video.readyState < 2 || video.videoWidth === 0) return null;
    // VIDEO mode rejects non-increasing timestamps; performance.now() can repeat within a frame.
    const t = Math.max(performance.now(), this.lastTimestamp + 1);
    this.lastTimestamp = t;
    try {
      const result = engine.landmarker.detectForVideo(video, t);
      const frame = this.analyzer.analyze(video, video.videoWidth, video.videoHeight, result, t, this.meter?.level() ?? 0);
      this.failures = 0;
      return frame;
    } catch (error: unknown) {
      reportError('tracking a frame', error);
      this.failures += 1;
      return this.failures >= TRACKING.maxFailures ? this.fail() : null;
    }
  }

  private fail(): null {
    this.stop();
    this.onFailure();
    return null;
  }
}
