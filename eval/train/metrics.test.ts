import { describe, expect, it } from 'vitest';
import { balancedAccuracy, confusionMatrix, perClass } from './metrics';

describe('confusionMatrix', () => {
  it('counts actual (rows) against predicted (columns)', () => {
    expect(confusionMatrix([0, 0, 1, 1], [0, 1, 1, 1], 2)).toEqual([
      [1, 1],
      [0, 2],
    ]);
  });

  it('rejects mismatched inputs', () => {
    expect(() => confusionMatrix([0], [], 2)).toThrow(/same length/);
  });
});

describe('perClass', () => {
  it('computes precision, recall and support, using 0 when a class is never predicted', () => {
    const r = perClass([
      [1, 1, 0],
      [0, 2, 0],
      [0, 0, 0],
    ]);
    expect(r.precision).toEqual([1, 2 / 3, 0]);
    expect(r.recall).toEqual([0.5, 1, 0]);
    expect(r.support).toEqual([2, 2, 0]);
  });
});

describe('balancedAccuracy', () => {
  it('averages recall over classes that occur', () => {
    expect(
      balancedAccuracy([
        [1, 1, 0],
        [0, 2, 0],
        [0, 0, 0],
      ]),
    ).toBeCloseTo(0.75);
  });
});
