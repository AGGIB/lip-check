import { describe, expect, it } from 'vitest';
import { lipPrintLines } from './lipPrint';
import { blendMouths, mouthShape, placeMouth, type MouthShape } from './lipShapes';

const width = (pts: readonly { x: number }[]): number => Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x));
const height = (pts: readonly { y: number }[]): number => Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y));
const options = { inside: 4, outside: 6, gap: 0.12, swing: 0.4 };

describe('mouth shapes', () => {
  it('show what each sound needs: round is narrow, closed has no gap, spread is wide', () => {
    const w = (s: MouthShape): number => width(mouthShape(s).outer);
    expect(w('round')).toBeLessThan(w('rest') * 0.75);
    expect(w('spread')).toBeGreaterThan(w('rest'));
    expect(height(mouthShape('closed').inner)).toBeLessThan(0.03);
    expect(height(mouthShape('open').inner)).toBeGreaterThan(0.5);
  });

  it('use the same 20-point layout as the face tracker, starting at the left corner', () => {
    const { outer, inner } = mouthShape('rest');
    expect([outer.length, inner.length]).toEqual([20, 20]);
    expect(outer[0]?.x).toBeCloseTo(-1);
    expect(outer[5]?.y).toBeLessThan(0);
    expect(outer[10]?.x).toBeCloseTo(1);
  });

  it('blend smoothly and scale to the screen', () => {
    const half = blendMouths(mouthShape('rest'), mouthShape('round'), 0.5);
    expect(width(half.outer)).toBeCloseTo((width(mouthShape('rest').outer) + width(mouthShape('round').outer)) / 2);
    expect(width(placeMouth(mouthShape('rest'), 100, 50, 40).outer)).toBeCloseTo(80);
  });
});

describe('lipPrintLines', () => {
  const mouth = mouthShape('round');

  it('draws the lips from the opening to the edge and ripples that grow outwards', () => {
    const { lips, ripples } = lipPrintLines({ mouth, ...options });
    expect(lips).toHaveLength(4);
    expect(width(lips[0] ?? [])).toBeCloseTo(width(mouth.inner));
    expect(width(lips[3] ?? [])).toBeCloseTo(width(mouth.outer));
    const widths = ripples.map(width);
    expect([...widths].sort((a, b) => a - b)).toEqual(widths);
    expect(widths[0]).toBeGreaterThan(width(mouth.outer));
  });

  it('bends differently for different voices: that is what makes a print personal', () => {
    const low = lipPrintLines({ mouth, ...options, voice: [[1, 0.2, 0]] });
    const high = lipPrintLines({ mouth, ...options, voice: [[0, 0.2, 1]] });
    const calm = lipPrintLines({ mouth, ...options });
    expect(low.ripples).not.toEqual(high.ripples);
    expect(width(low.ripples[5] ?? [])).toBeGreaterThanOrEqual(width(calm.ripples[5] ?? []));
  });

  it('is symmetrical, like a face', () => {
    const { ripples } = lipPrintLines({ mouth, ...options, voice: [[0.9, 0.1, 0.5, 0.3]] });
    const ring = ripples[3] ?? [];
    const top = ring.length / 4;
    expect(ring[top]?.x).toBeCloseTo(0);
    expect(ring[top - 3]?.x).toBeCloseTo(-(ring[top + 3]?.x ?? 0));
    expect(ring[top - 3]?.y).toBeCloseTo(ring[top + 3]?.y ?? 0);
  });

  it('never lets two ripples cross, however loud the voice', () => {
    const voice = Array.from({ length: 12 }, (_, t) => Array.from({ length: 8 }, (_, b) => Math.abs(Math.sin(t * 2.3 + b * 1.7))));
    for (const shape of ['round', 'open', 'rest'] as const) {
      const { ripples } = lipPrintLines({ mouth: mouthShape(shape), inside: 4, outside: 20, gap: 0.1, swing: 1.5, voice });
      const reach = ripples.map((ring) => ring.map((p) => Math.hypot(p.x, p.y)));
      reach.slice(1).forEach((ring, k) => ring.forEach((r, i) => expect(r).toBeGreaterThan(reach[k]?.[i] ?? 0)));
    }
  });
});
