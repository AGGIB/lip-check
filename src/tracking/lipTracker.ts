import { reportError } from '../app/reportError';
import type { AudioLevelMeter } from './audioLevel';
import type { FaceEngine, Picture } from './faceEngine';
import type { TrackedFrame } from './takeRecorder';

/** `picture` is what the points were found in. It is gone when the listener returns: whoever wants to keep it makes a copy. */
type Listener = (frame: TrackedFrame, picture: Picture) => void;

/** When the camera showed a picture, and how loud it was then. */
interface Moment {
  readonly t: number;
  readonly level: number;
}

export const TRACKING = {
  /** Bad frames in a row before the engine counts as broken. One can happen while the camera turns. */
  maxFailures: 5,
  /** Camera frames that go by without an answer before the engine counts as broken: 8 to 10 seconds. */
  maxMissed: 240,
} as const;

// Per-camera-frame callbacks where supported (Chrome, Safari, Firefox 132+); animation frames otherwise.
const supportsVideoFrames = (v: HTMLVideoElement): boolean => typeof v.requestVideoFrameCallback === 'function';

/**
 * Has the face engine look at what the camera shows and fans the result out to listeners (live overlay, calibration,
 * take recorder), outside React state. The engine gets one picture at a time. When the camera is faster, the newest
 * picture is next and the ones in between are skipped: a slow phone sees less often, but never the past.
 */
export class LipTracker {
  private readonly listeners = new Set<Listener>();
  private handle: number | null = null;
  private lastTimestamp = 0;
  private running = false;
  private failures = 0;
  private looking = false;
  /** Shown by the camera while the engine was busy. */
  private newest: Moment | null = null;
  private missed = 0;

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly engine: FaceEngine,
    private readonly meter: AudioLevelMeter | null,
    /** The engine is broken and the tracker has stopped. */
    private readonly onFailure: () => void,
  ) {}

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
    this.newest = null;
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
    const { video, engine, meter } = this;
    if (engine.lost()) return this.fail();
    if (video.readyState < 2 || video.videoWidth === 0) return;
    // VIDEO mode rejects non-increasing timestamps; performance.now() can repeat within a frame.
    const t = Math.max(performance.now(), this.lastTimestamp + 1);
    this.lastTimestamp = t;
    const moment = { t, level: meter?.level() ?? 0 };
    if (this.looking) this.miss(moment);
    else void this.look(moment);
  }

  private miss(moment: Moment): void {
    this.newest = moment;
    this.missed += 1;
    if (this.missed < TRACKING.maxMissed) return;
    reportError('tracking a frame', new Error('face tracking does not answer'));
    this.fail();
  }

  /** Looks until it has caught up with the camera. */
  private async look(first: Moment): Promise<void> {
    this.looking = true;
    for (let moment: Moment | null = first; moment; moment = this.newest) {
      this.newest = null;
      this.missed = 0;
      await this.see(moment);
    }
    this.looking = false;
  }

  /** On the page the engine answers within the task of the camera frame, so the video still shows this very picture. */
  private async see({ t, level }: Moment): Promise<void> {
    try {
      const { features, points, picture } = await this.engine.look(this.video, t);
      this.failures = 0;
      if (this.running) this.tell({ t, level, features, points }, picture);
      picture.close();
    } catch (error: unknown) {
      if (!this.running) return; // closed under the last picture
      reportError('tracking a frame', error);
      this.failures += 1;
      if (this.failures >= TRACKING.maxFailures) this.fail();
    }
  }

  private tell(frame: TrackedFrame, picture: Picture): void {
    this.listeners.forEach((listener) => {
      try {
        listener(frame, picture);
      } catch (error: unknown) {
        reportError('showing a frame', error); // one bad drawing must not blind the others
      }
    });
  }

  private fail(): void {
    this.stop();
    this.onFailure();
  }
}
