import { describe, expect, it } from 'vitest';
import { PcmRing } from './pcmRing';

const block = (value: number, n = 100): Float32Array => new Float32Array(n).fill(value);

describe('PcmRing', () => {
  it('returns the samples recorded between two moments, on the page clock', () => {
    const ring = new PcmRing(1000, 5000);
    ring.push(block(1), 1100); // covers 1000–1100 ms at 1 kHz
    ring.push(block(2), 1200);
    ring.push(block(3), 1300);
    const audio = ring.between(1150, 1250);
    expect(audio?.startedAt).toBe(1150);
    expect(audio?.pcm.length).toBe(100);
    expect([audio?.pcm[0], audio?.pcm[99]]).toEqual([2, 3]);
  });

  it('forgets sound older than its capacity', () => {
    const ring = new PcmRing(1000, 250);
    [1, 2, 3, 4].forEach((v, i) => ring.push(block(v), 100 * (i + 1)));
    const audio = ring.between(0, 400);
    expect(audio?.startedAt).toBe(100);
    expect(audio?.pcm[0]).toBe(2);
  });

  it('smooths over late messages: samples are contiguous, whatever the arrival times', () => {
    const ring = new PcmRing(1000, 5000);
    ring.push(block(1), 100);
    ring.push(block(2), 230); // 30 ms late
    ring.push(block(3), 300);
    const audio = ring.between(0, 300);
    expect(audio?.pcm.length).toBe(300);
    expect(audio?.pcm[150]).toBe(2);
  });

  it('is null when nothing was recorded in that stretch', () => {
    expect(new PcmRing(1000, 500).between(0, 100)).toBeNull();
    const ring = new PcmRing(1000, 500);
    ring.push(block(1), 100);
    expect(ring.between(500, 600)).toBeNull();
  });
});
