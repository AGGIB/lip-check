import { describe, expect, test } from 'vitest';
import { LiveMel } from './liveMel';
import { FRAME_MS, logMel, MEL } from './logMel';
import { resampleTo16k } from './resample';

/** A second of something speech-like: a gliding buzz with a hiss in front. */
function sound(rate: number, seconds = 1): Float32Array {
  return Float32Array.from({ length: Math.round(rate * seconds) }, (_, i) => {
    const t = i / rate;
    const hiss = t < 0.3 ? 0.05 * Math.sin(i * 12.9898 * (i % 7)) : 0;
    return hiss + (t > 0.25 ? 0.4 * Math.sin(2 * Math.PI * (180 + 200 * t) * t) + 0.2 * Math.sin(2 * Math.PI * 1900 * t) : 0);
  });
}

function feed(live: LiveMel, pcm: Float32Array, rate: number, block: number, startedAt: number): void {
  for (let at = 0; at + block <= pcm.length; at += block) live.push(pcm.subarray(at, at + block), startedAt + ((at + block) * 1000) / rate);
}

describe('LiveMel', () => {
  test.each([
    [48000, 1024],
    [44100, 1024],
    [16000, 700],
  ])('gives the rows of the whole recording, %i Hz in blocks of %i', (rate, block) => {
    const pcm = sound(rate);
    const live = new LiveMel(rate);
    feed(live, pcm, rate, block, 5000);
    const whole = logMel(resampleTo16k(pcm, rate));
    const { mel, startedAt } = live.since(0);

    expect(startedAt).toBeCloseTo(5000, 0);
    expect(mel.frames).toBeGreaterThan(90);
    const worst = Math.max(...Array.from({ length: (mel.frames - 2) * MEL.bands }, (_, i) => Math.abs((mel.data[i + MEL.bands] ?? 0) - (whole.data[i + MEL.bands] ?? 0))));
    expect(worst).toBeLessThan(0.05);
  });

  test('keeps only the last seconds and still knows when each row was', () => {
    const rate = 48000;
    const live = new LiveMel(rate, 100);
    feed(live, sound(rate, 3), rate, 1024, 1000);
    const { mel, startedAt } = live.since(0);
    expect(mel.frames).toBeLessThanOrEqual(100);
    expect(startedAt + mel.frames * FRAME_MS).toBeGreaterThan(3900);
    expect(startedAt + mel.frames * FRAME_MS).toBeLessThanOrEqual(4000);
  });

  test('returns the rows after a moment', () => {
    const rate = 48000;
    const live = new LiveMel(rate);
    feed(live, sound(rate), rate, 1024, 0);
    const { mel, startedAt, levels } = live.since(500);
    expect(startedAt).toBeGreaterThanOrEqual(500);
    expect(startedAt).toBeLessThan(511);
    expect(levels).toHaveLength(mel.frames);
  });

  test('starts again after the microphone was paused', () => {
    const rate = 48000;
    const live = new LiveMel(rate);
    feed(live, sound(rate, 0.5), rate, 1024, 0);
    feed(live, sound(rate, 0.5), rate, 1024, 9000);
    expect(live.since(0).startedAt).toBeGreaterThan(8900);
  });
});
