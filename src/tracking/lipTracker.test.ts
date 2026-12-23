import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioLevelMeter } from './audioLevel';
import type { FaceEngine, Sight } from './faceEngine';
import { LipTracker, TRACKING } from './lipTracker';
import { fakeEngine, fakePicture, sight } from './testing/fakeEngine';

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

/** An engine that answers when told to, like one in a worker. */
function slowEngine() {
  const asked: { readonly t: number; readonly answer: (seen: Sight) => void; readonly fail: (error: Error) => void }[] = [];
  const engine: FaceEngine = {
    ...fakeEngine(),
    look: (_, t) => new Promise((answer, fail) => void asked.push({ t, answer, fail })),
  };
  return { engine, asked };
}

const nextTask = (): Promise<void> => new Promise((resolve) => void setTimeout(resolve, 0));

describe('LipTracker', () => {
  beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => undefined));
  afterEach(() => void vi.restoreAllMocks());

  it('hands every listener the frame and the picture it was found in, and lets the picture go after that', async () => {
    const { video, frame } = fakeVideo();
    const engine = fakeEngine();
    const picture = fakePicture();
    engine.look.mockResolvedValueOnce({ ...sight(true), picture });
    const tracker = new LipTracker(video, engine, null, vi.fn());
    const open: boolean[] = [];
    const [first, second] = [vi.fn(() => void open.push(picture.close.mock.calls.length === 0)), vi.fn()];
    tracker.subscribe(first);
    tracker.subscribe(second);
    tracker.start();
    frame();
    await nextTask();
    expect(first).toHaveBeenCalledWith(expect.objectContaining({ level: 0, points: sight(true).points }), picture);
    expect(second).toHaveBeenCalledTimes(1);
    expect(open, 'still there for the listener').toEqual([true]);
    expect(picture.close).toHaveBeenCalledTimes(1);
  });

  it('tells its listeners before the video can move on when the engine works on the page', async () => {
    const { video, frame } = fakeVideo();
    const tracker = new LipTracker(video, fakeEngine(), null, vi.fn());
    const order: string[] = [];
    tracker.subscribe(() => void order.push('listener'));
    tracker.start();
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => void order.push('next task');
    port2.postMessage(null);
    frame();
    await nextTask();
    await nextTask();
    port1.close();
    expect(order[0]).toBe('listener');
  });

  it('never has two pictures on their way, and goes on with the newest one as soon as it has an answer', async () => {
    const { video, frame } = fakeVideo();
    const { engine, asked } = slowEngine();
    const seen = vi.fn();
    const tracker = new LipTracker(video, engine, null, vi.fn());
    tracker.subscribe(seen);
    tracker.start();
    frame();
    frame();
    frame();
    expect(asked).toHaveLength(1);

    asked[0]!.answer(sight());
    await nextTask();
    expect(asked, 'without waiting for the camera').toHaveLength(2);
    expect(seen).toHaveBeenCalledTimes(1);

    asked[1]!.answer(sight());
    await nextTask();
    expect(asked, 'nothing new to look at').toHaveLength(2);
    frame();
    expect(asked).toHaveLength(3);
  });

  it('dates a frame and its loudness by the moment the camera showed it, not by the answer', async () => {
    const { video, frame } = fakeVideo();
    const { engine, asked } = slowEngine();
    const now = vi.spyOn(performance, 'now');
    let level = 0.1;
    const seen: { t: number; level: number }[] = [];
    const tracker = new LipTracker(video, engine, { level: () => level } as AudioLevelMeter, vi.fn());
    tracker.subscribe(({ t, level: loud }) => void seen.push({ t, level: loud }));
    tracker.start();
    now.mockReturnValue(1000);
    frame();
    now.mockReturnValue(1040);
    level = 0.2;
    frame();
    now.mockReturnValue(1070);
    level = 0.3;
    asked[0]!.answer(sight());
    await nextTask();
    asked[1]!.answer(sight());
    await nextTask();
    expect(seen).toEqual([{ t: 1000, level: 0.1 }, { t: 1040, level: 0.2 }]);
    expect(asked.map(({ t }) => t)).toEqual([1000, 1040]);
  });

  it('gives the engine a later time for every picture, also when the clock stands still', async () => {
    const { video, frame } = fakeVideo();
    const engine = fakeEngine();
    vi.spyOn(performance, 'now').mockReturnValue(500);
    const tracker = new LipTracker(video, engine, null, vi.fn());
    tracker.start();
    for (let i = 0; i < 3; i += 1) {
      frame();
      await nextTask();
    }
    expect(engine.look.mock.calls.map(([, t]) => t)).toEqual([500, 501, 502]);
  });

  it('drops an answer that comes after the end, and lets its picture go', async () => {
    const { video, frame } = fakeVideo();
    const { engine, asked } = slowEngine();
    const seen = vi.fn();
    const tracker = new LipTracker(video, engine, null, vi.fn());
    tracker.subscribe(seen);
    tracker.start();
    frame();
    frame();
    tracker.stop();
    const late = sight();
    asked[0]!.answer(late);
    await nextTask();
    expect(seen).not.toHaveBeenCalled();
    expect(late.picture.close).toHaveBeenCalledTimes(1);
    expect(asked, 'and does not look again').toHaveLength(1);
  });

  it('says nothing about an engine that was closed after the end', async () => {
    const { video, frame } = fakeVideo();
    const { engine, asked } = slowEngine();
    const failed = vi.fn();
    const tracker = new LipTracker(video, engine, null, failed);
    tracker.start();
    frame();
    tracker.stop();
    asked[0]!.fail(new Error('closed'));
    await nextTask();
    expect(failed).not.toHaveBeenCalled();
    expect(console.error).not.toHaveBeenCalled();
  });

  it('survives a bad frame', async () => {
    const { video, frame } = fakeVideo();
    const engine = fakeEngine();
    engine.look.mockRejectedValueOnce(new Error('hiccup'));
    const [seen, failed] = [vi.fn(), vi.fn()];
    const tracker = new LipTracker(video, engine, null, failed);
    tracker.subscribe(seen);
    tracker.start();
    frame();
    await nextTask();
    frame();
    await nextTask();
    expect(seen).toHaveBeenCalledTimes(1);
    expect(failed).not.toHaveBeenCalled();
  });

  it('stops and says so when the engine keeps failing', async () => {
    const { video, frame, waiting } = fakeVideo();
    const engine = fakeEngine();
    engine.look.mockRejectedValue(new Error('dead'));
    const failed = vi.fn();
    const tracker = new LipTracker(video, engine, null, failed);
    tracker.start();
    for (let i = 0; i < TRACKING.maxFailures + 2; i += 1) {
      frame();
      await nextTask();
    }
    expect(engine.look).toHaveBeenCalledTimes(TRACKING.maxFailures);
    expect(failed).toHaveBeenCalledTimes(1);
    expect(waiting()).toBe(false);
  });

  it('says so at once when the phone has taken the graphics away, also while it waits for an answer', async () => {
    const { video, frame, waiting } = fakeVideo();
    const { engine, asked } = slowEngine();
    let lost = false;
    const failed = vi.fn();
    const tracker = new LipTracker(video, { ...engine, lost: () => lost }, null, failed);
    tracker.start();
    frame();
    lost = true;
    frame();
    expect(failed).toHaveBeenCalledTimes(1);
    expect(waiting()).toBe(false);
    asked[0]!.answer(sight());
    await nextTask();
    expect(asked).toHaveLength(1);
  });

  it('gives up on an engine that never answers', () => {
    const { video, frame, waiting } = fakeVideo();
    const { engine } = slowEngine();
    const failed = vi.fn();
    const tracker = new LipTracker(video, engine, null, failed);
    tracker.start();
    for (let i = 0; i < TRACKING.maxMissed; i += 1) frame();
    expect(failed, 'a slow phone gets its time').not.toHaveBeenCalled();
    frame();
    expect(failed).toHaveBeenCalledTimes(1);
    expect(waiting()).toBe(false);
  });

  it('does not add up the pauses of a slow engine that does answer', async () => {
    const { video, frame } = fakeVideo();
    const { engine, asked } = slowEngine();
    const failed = vi.fn();
    const tracker = new LipTracker(video, engine, null, failed);
    tracker.start();
    frame();
    for (let round = 0; round < 3; round += 1) {
      for (let i = 0; i < TRACKING.maxMissed - 1; i += 1) frame();
      asked.at(-1)!.answer(sight());
      await nextTask();
    }
    expect(failed).not.toHaveBeenCalled();
  });

  it('keeps going when a listener throws, and tells the others', async () => {
    const { video, frame, waiting } = fakeVideo();
    const tracker = new LipTracker(video, fakeEngine(), null, vi.fn());
    const other = vi.fn();
    tracker.subscribe(() => {
      throw new Error('a drawing went wrong');
    });
    tracker.subscribe(other);
    tracker.start();
    frame();
    await nextTask();
    expect(other).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalledTimes(1);
    expect(waiting()).toBe(true);
  });
});
