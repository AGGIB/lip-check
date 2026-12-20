import { describe, expect, it } from 'vitest';
import { balancedWeights, fitSoftmax, fitStandardizer, predictProba, standardize } from './softmax';

/** Three well-separated blobs in 2-D, 30 points each. */
function blobs(): { X: number[][]; y: number[] } {
  const centres = [
    [-2, 0],
    [2, 0],
    [0, 2.5],
  ] as const;
  const X: number[][] = [];
  const y: number[] = [];
  centres.forEach(([cx, cy], c) => {
    for (let i = 0; i < 30; i += 1) {
      const a = (i / 30) * Math.PI * 2;
      X.push([cx + 0.4 * Math.cos(a), cy + 0.4 * Math.sin(a)]);
      y.push(c);
    }
  });
  return { X, y };
}

const argmax = (p: readonly number[]): number => p.reduce((best, v, i) => (v > (p[best] ?? -Infinity) ? i : best), 0);

describe('fitStandardizer', () => {
  it('centres and scales each feature, leaving constant features unscaled', () => {
    const s = fitStandardizer([
      [1, 5],
      [3, 5],
    ]);
    expect(s.mean).toEqual([2, 5]);
    expect(s.std).toEqual([1, 1]);
    expect(standardize([3, 5], s)).toEqual([1, 0]);
  });
});

describe('fitSoftmax', () => {
  it('separates separable classes with confident probabilities', () => {
    const { X, y } = blobs();
    const model = fitSoftmax(X, y, 3, { l2: 1e-3, epochs: 400, learningRate: 0.05 });
    const correct = X.filter((x, i) => argmax(predictProba(x, model)) === y[i]).length;
    expect(correct).toBe(X.length);
    expect(Math.max(...predictProba([2, 0], model))).toBeGreaterThan(0.9);
  });

  it('shrinks weights as the L2 penalty grows', () => {
    const { X, y } = blobs();
    const norm = (l2: number): number =>
      fitSoftmax(X, y, 3, { l2, epochs: 300, learningRate: 0.05 })
        .weights.flat()
        .reduce((s, w) => s + w * w, 0);
    expect(norm(1)).toBeLessThan(norm(1e-3));
  });

  it('refuses an empty training set', () => {
    expect(() => fitSoftmax([], [], 3, { l2: 0, epochs: 1, learningRate: 0.1 })).toThrow(/no training samples/);
  });
});

describe('balancedWeights', () => {
  it('weights rare classes up and keeps the mean weight at 1', () => {
    const y = [0, 0, 0, 1];
    const w = balancedWeights(y, 2, 1);
    expect(w[3]).toBeGreaterThan(w[0] ?? Infinity);
    expect(w.reduce((a, b) => a + b, 0) / w.length).toBeCloseTo(1);
  });

  it('returns uniform weights for power 0', () => {
    expect(balancedWeights([0, 0, 1], 2, 0)).toEqual([1, 1, 1]);
  });
});
