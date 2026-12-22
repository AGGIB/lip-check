import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FaceEngine } from './engineKeeper';
import { LipTracker, TRACKING } from './lipTracker';

/** A video that shows the next frame when told to. */
function fakeVideo() {
  let callback: (() => void) | null = null;
  const video = {
    readyState: 4,
    videoWidth: 720,
    videoHeight: 1280,
    requestVideoFrameCallback: (next: () => void) => ((callback = next), 1),
    cancelVideoFrameCallback: () => void (callback = null),
  };
  const frame = (): void => {
    const next = callback;
    callback = null;
    next?.();
  };
  return { video: video as unknown as HTMLVideoElement, frame, waiting: () => callback !== null };
}

const engineOf = (detect: () => unknown, lost = () => false): FaceEngine => ({ landmarker: { detectForVideo: detect } as unknown as FaceLandmarker, lost });
const NO_FACE = { faceLandmarks: [], faceBlendshapes: [] };

describe('LipTracker', () => {
  beforeEach(() => void vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) }));
  afterEach(() => void vi.unstubAllGlobals());

  it('survives a bad frame', () => {
    const { video, frame } = fakeVideo();
    const detect = vi.fn(() => NO_FACE).mockImplementationOnce(() => { throw new Error('hiccup'); });
    const [seen, failed] = [vi.fn(), vi.fn()];
    const tracker = new LipTracker(video, engineOf(detect), null, failed);
    tracker.subscribe(seen);
    tracker.start();
    frame();
    frame();
    expect(seen).toHaveBeenCalledTimes(1);
    expect(failed).not.toHaveBeenCalled();
  });

  it('stops and says so when the engine keeps failing', () => {
    const { video, frame, waiting } = fakeVideo();
    const failed = vi.fn();
    const tracker = new LipTracker(video, engineOf(() => { throw new Error('dead'); }), null, failed);
    tracker.start();
    for (let i = 0; i < TRACKING.maxFailures + 2; i += 1) frame();
    expect(failed).toHaveBeenCalledTimes(1);
    expect(waiting()).toBe(false);
  });

  it('counts a frame that cannot be read as a failure too', () => {
    const { video, frame } = fakeVideo();
    const failed = vi.fn();
    const tracker = new LipTracker(video, engineOf(() => undefined), null, failed);
    tracker.start();
    for (let i = 0; i < TRACKING.maxFailures; i += 1) frame();
    expect(failed).toHaveBeenCalledTimes(1);
  });

  it('says so at once when the phone has taken the graphics away', () => {
    const { video, frame } = fakeVideo();
    const [detect, failed] = [vi.fn(() => NO_FACE), vi.fn()];
    let lost = false;
    const tracker = new LipTracker(video, engineOf(detect, () => lost), null, failed);
    tracker.start();
    frame();
    lost = true;
    frame();
    expect(detect).toHaveBeenCalledTimes(1);
    expect(failed).toHaveBeenCalledTimes(1);
  });

  it('keeps going when a listener throws', () => {
    const { video, frame, waiting } = fakeVideo();
    const tracker = new LipTracker(video, engineOf(() => NO_FACE), null, vi.fn());
    tracker.subscribe(() => { throw new Error('a drawing went wrong'); });
    tracker.start();
    expect(frame).toThrow('a drawing went wrong');
    expect(waiting()).toBe(true);
  });
});
