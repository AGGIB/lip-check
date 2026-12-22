import { describe, expect, it } from 'vitest';
import { pruneTake, RECORDING, shouldStopRecording, type RecordedTake } from './takeRecorder';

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
