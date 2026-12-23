import { describe, expect, it } from 'vitest';
import { arrived, counted, fallen, flown, grown, isLit } from './entrance';

const RAYS = 30;
const SHOWN = [0, 1, 2];
const steps = Array.from({ length: 101 }, (_, i) => i / 100);

describe('the entrance of the card', () => {
  it('starts with nothing in its place', () => {
    expect([fallen(0), flown(0), counted(0), ...SHOWN.map((i) => arrived(0, i)), grown(0, 0, RAYS)]).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(SHOWN.map((i) => isLit(0, i))).toEqual([false, false, false]);
  });

  it('ends with everything exactly in its place, because that frame is the picture for friends', () => {
    const rays = Array.from({ length: RAYS }, (_, i) => grown(1, i, RAYS));
    expect(new Set([fallen(1), flown(1), counted(1), ...SHOWN.map((i) => arrived(1, i)), ...rays])).toEqual(new Set([1]));
    expect(SHOWN.map((i) => isLit(1, i))).toEqual([true, true, true]);
  });

  it('never carries a part past its place', () => {
    const ways = steps.flatMap((reveal) => [fallen(reveal), flown(reveal), counted(reveal), ...SHOWN.map((i) => arrived(reveal, i))]);
    expect(Math.min(...ways)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ways)).toBeLessThanOrEqual(1);
  });

  it('brings the obstacles in one after the other', () => {
    expect(arrived(0.3, 0)).toBeGreaterThan(arrived(0.3, 1));
    expect(arrived(0.3, 1)).toBeGreaterThan(arrived(0.3, 2));
  });

  it('lets the cat land and hop once, a little', () => {
    const landed = steps.findIndex((reveal) => fallen(reveal) > 0.99);
    const after = steps.slice(landed + 1).map(fallen);
    expect(Math.min(...after)).toBeGreaterThan(0.9);
    expect(Math.min(...after)).toBeLessThan(0.97);
    expect(after.at(-1)).toBe(1);
  });
});
