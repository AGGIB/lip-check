import { describe, expect, it } from 'vitest';
import { packPoints, unpackPoints } from './packPoints';

describe('packPoints', () => {
  it('brings the points of a face through a worker unchanged', () => {
    const points = Array.from({ length: 478 }, (_, i) => ({ x: i * 1.25, y: 1280 - i, z: -i / 8 }));
    const packed = packPoints(points);
    expect(packed).toHaveLength(478 * 3);
    expect(unpackPoints(packed)).toEqual(points);
  });

  it('puts points without a depth on the plane of the picture', () => {
    expect(unpackPoints(packPoints([{ x: 1, y: 2 }]))).toEqual([{ x: 1, y: 2, z: 0 }]);
  });
});
