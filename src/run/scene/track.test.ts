import { describe, expect, test } from 'vitest';
import { bend, valueAt, type Step } from './track';

describe('bend: the browser and we agree on every curve', () => {
  test('a straight one stays straight', () => {
    expect(bend([1 / 3, 1 / 3, 2 / 3, 2 / 3], 0.37)).toBeCloseTo(0.37, 6);
  });

  test('matches the values browsers give for "ease" and "ease-in-out"', () => {
    expect(bend([0.25, 0.1, 0.25, 1], 0.5)).toBeCloseTo(0.8024, 3);
    expect(bend([0.42, 0, 0.58, 1], 0.5)).toBeCloseTo(0.5, 6);
    expect(bend([0.42, 0, 0.58, 1], 0.25)).toBeCloseTo(0.1292, 3);
  });

  test('goes past the end where the curve does', () => {
    expect(bend([0.34, 1.56, 0.64, 1], 0.6)).toBeGreaterThan(1);
  });

  test('starts at 0 and ends at 1', () => {
    expect(bend([0.16, 0.84, 0.3, 1], 0)).toBe(0);
    expect(bend([0.16, 0.84, 0.3, 1], 1)).toBe(1);
  });
});

describe('valueAt: where a part is, without asking the page', () => {
  const steps: readonly Step[] = [
    { to: [10, 1], ms: 100, ease: [1 / 3, 1 / 3, 2 / 3, 2 / 3] },
    { to: [10, 1], ms: 50 },
    { to: [0, 2], ms: 200 },
  ];

  test('is at the start before anything has moved', () => {
    expect(valueAt([0, 0], steps, 0)).toEqual([0, 0]);
    expect(valueAt([0, 0], steps, -5)).toEqual([0, 0]);
  });

  test('is on its way in the middle of a step', () => {
    const [x, y] = valueAt([0, 0], steps, 50);
    expect(x).toBeCloseTo(5, 6);
    expect(y).toBeCloseTo(0.5, 6);
  });

  test('reaches every step in time', () => {
    expect(valueAt([0, 0], steps, 100)).toEqual([10, 1]);
    expect(valueAt([0, 0], steps, 149)).toEqual([10, 1]);
    const [x, y] = valueAt([0, 0], steps, 250); // the middle of a symmetric curve
    expect(x).toBeCloseTo(5, 6);
    expect(y).toBeCloseTo(1.5, 6);
  });

  test('stays where the last step has left it', () => {
    expect(valueAt([0, 0], steps, 9999)).toEqual([0, 2]);
    expect(valueAt([3], [], 10)).toEqual([3]);
  });
});
