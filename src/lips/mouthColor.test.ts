import { describe, expect, it } from 'vitest';
import { classifyPixel, mouthColorStats, type RgbaImage } from './mouthColor';

function solid(width: number, height: number, rgb: readonly [number, number, number]): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    data.set([rgb[0], rgb[1], rgb[2], 255], i * 4);
  }
  return { width, height, data };
}

const square = [
  { x: 2, y: 2 },
  { x: 8, y: 2 },
  { x: 8, y: 8 },
  { x: 2, y: 8 },
];

describe('classifyPixel', () => {
  it('recognises teeth, tongue and the dark cavity', () => {
    expect(classifyPixel(240, 236, 228)).toBe('teeth');
    expect(classifyPixel(215, 205, 170)).toBe('teeth'); // slightly yellow teeth
    expect(classifyPixel(220, 100, 110)).toBe('tongue');
    expect(classifyPixel(200, 90, 80)).toBe('tongue');
    expect(classifyPixel(20, 12, 14)).toBe('dark');
    expect(classifyPixel(90, 140, 200)).toBe('other');
  });
});

describe('mouthColorStats', () => {
  it('counts only pixels inside the polygon', () => {
    const stats = mouthColorStats(solid(10, 10, [240, 236, 228]), square);
    expect(stats.teeth).toBeCloseTo(1);
    expect(stats.n).toBe(36);
  });

  it('reports a pink mouth interior as tongue', () => {
    expect(mouthColorStats(solid(10, 10, [220, 100, 110]), square).tongue).toBeCloseTo(1);
  });

  it('reports a black interior as dark', () => {
    expect(mouthColorStats(solid(10, 10, [10, 10, 10]), square).dark).toBeCloseTo(1);
  });

  it('returns an empty sample for a degenerate polygon (closed mouth)', () => {
    const line = [
      { x: 2, y: 5 },
      { x: 8, y: 5 },
      { x: 2, y: 5 },
    ];
    expect(mouthColorStats(solid(10, 10, [240, 240, 240]), line)).toEqual({ teeth: 0, tongue: 0, dark: 0, n: 0 });
  });

  it('clips polygons that extend past the image', () => {
    const big = [
      { x: -5, y: -5 },
      { x: 50, y: -5 },
      { x: 50, y: 50 },
      { x: -5, y: 50 },
    ];
    expect(mouthColorStats(solid(4, 4, [10, 10, 10]), big).n).toBe(16);
  });
});
