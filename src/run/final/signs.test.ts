import { describe, expect, it } from 'vitest';
import { signPlaces, type Sign } from './signs';

const EDGE = 1080;
const at = (x: number, w: number, y = 1000): Sign => ({ x, y, w });
const touching = (a: Sign, b: Sign): boolean => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < 58;

describe('the signs over the pile', () => {
  it('stay where they are when there is room for all of them', () => {
    const short = [at(687, 140), at(841, 149), at(995, 149)];
    expect(signPlaces(short, EDGE)).toEqual(short);
  });

  it('let the middle one step up when words are long', () => {
    const [left, middle, right] = signPlaces([at(687, 174), at(841, 245), at(995, 130)], EDGE) as [Sign, Sign, Sign];
    expect([left.y, right.y]).toEqual([1000, 1000]);
    expect(middle.x).toBe(841);
    expect(middle.y).toBeLessThan(1000);
    expect(touching(left, middle) || touching(middle, right) || touching(left, right)).toBe(false);
  });

  it('step over the higher neighbour, not only over their own place', () => {
    const [left, middle, right] = signPlaces([at(687, 200, 930), at(841, 200, 1040), at(995, 160, 990)], EDGE) as [Sign, Sign, Sign];
    expect(touching(left, middle) || touching(middle, right)).toBe(false);
  });

  it('let the second of two step up', () => {
    const [first, second] = signPlaces([at(725, 200), at(956, 290)], EDGE) as [Sign, Sign];
    expect(first).toEqual(at(725, 200));
    expect(touching(first, second)).toBe(false);
  });

  it('move in from the edge of the card', () => {
    const last = signPlaces([at(687, 140), at(841, 140), at(995, 245)], EDGE).at(-1)!;
    expect(last.x + last.w / 2).toBeLessThan(EDGE);
    expect(last.y).toBe(1000);
  });

  it('are fine alone', () => {
    expect(signPlaces([at(841, 290)], EDGE)).toEqual([at(841, 290)]);
    expect(signPlaces([], EDGE)).toEqual([]);
  });
});
