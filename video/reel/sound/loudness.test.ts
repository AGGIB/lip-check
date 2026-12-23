import { describe, expect, it } from 'vitest';
import { Bus, rng, SAMPLE_RATE } from '../../audio/synth';
import { db, noise, shape, tone } from './dsp';
import { integratedLoudness, limit, truePeaks } from './loudness';

const both = (seconds: number, sound: Float32Array): Bus => {
  const bus = new Bus(seconds);
  bus.left.set(sound);
  bus.right.set(sound);
  return bus;
};

describe('integratedLoudness', () => {
  it('reads the calibration tone of the standard', () => {
    // 997 Hz in both channels: the peak in dBFS is the loudness in LUFS
    const calm = shape(tone(3, 997), () => db(-23));

    expect(integratedLoudness(both(3, calm))).toBeCloseTo(-23, 1);
  });

  it('does not let silence pull the number down', () => {
    const half = shape(tone(4, 997), (t) => (t < 2 ? db(-20) : 0));

    expect(integratedLoudness(both(4, half))).toBeGreaterThan(-21);
  });
});

describe('limit', () => {
  const ceiling = db(-1);

  it('keeps every peak under the ceiling, also between the samples', () => {
    const wild = both(0.3, shape(noise(0.3, rng(1)), (t) => (t > 0.1 && t < 0.2 ? 3 : 0.5)));

    const calm = limit(wild, ceiling);

    const top = Math.max(...truePeaks(calm.left), ...truePeaks(calm.right));
    expect(top).toBeLessThan(ceiling * 1.02);
    expect(top).toBeGreaterThan(ceiling * 0.8);
  });

  it('leaves alone what is quiet enough', () => {
    const quiet = both(0.2, shape(tone(0.2, 440), () => 0.5));

    const same = limit(quiet, ceiling);

    expect(same.left.length).toBe(Math.round(0.2 * SAMPLE_RATE));
    expect(Math.max(...same.left.map((v, i) => Math.abs(v - (quiet.left[i] ?? 0))))).toBeLessThan(1e-6);
  });
});
