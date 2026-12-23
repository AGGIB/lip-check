import { describe, expect, it } from 'vitest';
import type { Point } from '../lips/types';
import { MOUTH, seesTestFace } from './testFace';

const face = (lip: Point): Point[] => Array.from({ length: 478 }, (_, i) => (i === 13 ? lip : { x: 0.5, y: 0.5 }));

describe('test face', () => {
  it('is seen when its lips are found where they were drawn', () => {
    expect(seesTestFace(face(MOUTH))).toBe(true);
    expect(seesTestFace(face({ x: MOUTH.x + 0.02, y: MOUTH.y - 0.02 }))).toBe(true);
  });

  it('is not seen when nothing is found', () => {
    expect(seesTestFace(undefined)).toBe(false);
    expect(seesTestFace([])).toBe(false);
  });

  it('is not seen by broken graphics that find a face somewhere else', () => {
    expect(seesTestFace(face({ x: 0.1, y: 0.9 }))).toBe(false);
    expect(seesTestFace(face({ x: Number.NaN, y: Number.NaN }))).toBe(false);
  });
});
