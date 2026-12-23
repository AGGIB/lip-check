import { afterEach, describe, expect, it, vi } from 'vitest';
import { MOUTH_CORNER_LEFT, MOUTH_CORNER_RIGHT } from '../lips/landmarks';
import type { Point } from '../lips/types';
import { pruneTake, RECORDING, shouldStopRecording, TakeRecorder, type RecordedTake } from './takeRecorder';
import { fakePicture } from './testing/fakeEngine';

const frames = (levels: readonly number[], fps = 30) => levels.map((level, i) => ({ t: (i * 1000) / fps, level }));

describe('shouldStopRecording', () => {
  it('keeps going while the learner has not spoken yet', () => {
    expect(shouldStopRecording(frames([0.01, 0.01, 0.01, 0.01]), 0)).toBe(false);
  });

  it('stops after the maximum duration even in silence', () => {
    const silent = frames(Array.from({ length: 90 }, () => 0.005));
    expect(shouldStopRecording(silent, 0)).toBe(true);
    expect(RECORDING.maxMs).toBeLessThan(3500);
  });

  it('stops once the word is over (speech followed by a pause)', () => {
    const speech = [...Array(6).fill(0.005), ...Array(12).fill(0.3), ...Array(16).fill(0.005)];
    expect(shouldStopRecording(frames(speech), 0)).toBe(true);
  });

  it('does not stop in the middle of a word', () => {
    const speech = [...Array(6).fill(0.005), ...Array(12).fill(0.3), ...Array(4).fill(0.005)];
    expect(shouldStopRecording(frames(speech), 0)).toBe(false);
  });

  it('ignores frames from before the button was pressed (pre-roll)', () => {
    const preRoll = [...Array(12).fill(0.3), ...Array(16).fill(0.005)];
    const startedAt = frames(preRoll)[12]!.t;
    expect(shouldStopRecording(frames(preRoll), startedAt)).toBe(false);
  });
});

describe('pruneTake', () => {
  it('drops close-ups outside the kept range but keeps frame indices stable', () => {
    const closed: number[] = [];
    const crop = (id: number) => ({ id, close: () => closed.push(id) }) as unknown as ImageBitmap;
    const take: RecordedTake = {
      startedAt: 0,
      audio: null,
      frames: Array.from({ length: 6 }, (_, i) => ({ t: i, level: 0, features: null, points: null, cropBox: null, crop: crop(i) })),
    };
    const pruned = pruneTake(take, [2, 3]);
    expect(pruned.frames).toHaveLength(6);
    expect(pruned.frames.map((f) => f.crop !== null)).toEqual([false, false, true, true, false, false]);
    expect([...closed].sort()).toEqual([0, 1, 4, 5]);
    expect(take.frames[0]?.crop).not.toBeNull();
  });
});

describe('TakeRecorder', () => {
  afterEach(() => void vi.unstubAllGlobals());

  /** Lips in the middle of a 720 × 1280 picture. */
  const lips: readonly Point[] = Array.from({ length: 478 }, (_, i) => ({
    x: i === MOUTH_CORNER_RIGHT ? 310 : i === MOUTH_CORNER_LEFT ? 410 : 360,
    y: 640,
  }));

  it('cuts the close-up out of the very picture the points were found in, while that is still there', async () => {
    const crop = { close: vi.fn() } as unknown as ImageBitmap;
    const picture = fakePicture();
    const cut = vi.fn(async (..._: unknown[]) => {
      expect(picture.close).not.toHaveBeenCalled();
      return crop;
    });
    vi.stubGlobal('createImageBitmap', cut);
    const recorder = new TakeRecorder();
    recorder.begin(0);
    recorder.push({ t: 1, level: 0, features: null, points: lips }, picture);
    picture.close(); // what the tracker does when its listeners return
    const take = await recorder.finish();
    expect(take.frames[0]).toMatchObject({ crop, cropBox: { x: 240, y: 560, w: 240, h: 160 } });
    expect(cut).toHaveBeenCalledTimes(1);
    expect(cut.mock.calls[0]?.slice(0, 5)).toEqual([picture.source, 240, 560, 240, 160]);
  });
});
