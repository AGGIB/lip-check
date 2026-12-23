import { describe, expect, test } from 'vitest';
import { arrive, change, framesOf, halt, placeAt, type Rider, type Stretch } from './road';
import { bend } from './track';

const total = (road: readonly Stretch[]): number => road.reduce((sum, s) => sum + s.ms, 0);
const covered = (road: readonly Stretch[]): number => placeAt(road, total(road)).at;

/** What the browser shows after `ms`, from the keyframes alone. */
function shown(road: readonly Stretch[], rider: Rider, ms: number): number {
  const frames = framesOf(road, rider);
  const at = ms / total(road);
  const i = Math.max(0, frames.findLastIndex((f) => f.offset <= at && f.offset < 1));
  const [a, b] = [frames[i]!, frames[i + 1]!];
  const share = (at - a.offset) / (b.offset - a.offset);
  return a.x + (b.x - a.x) * bend(a.ease, share);
}

const times = (road: readonly Stretch[], n = 97): readonly number[] => Array.from({ length: n }, (_, i) => (total(road) * (i + 0.5)) / n);

describe('a stretch of the road', () => {
  test('an even change of speed covers the mean of both speeds', () => {
    expect(change(100, 300, 500)).toEqual({ by: 100, ms: 500, from: 100, to: 300 });
  });

  test('knows the way and the speed at every moment', () => {
    const road = [change(0, 200, 1000), change(200, 200, 1000)];
    expect(placeAt(road, 0)).toEqual({ at: 0, speed: 0 });
    expect(placeAt(road, 500).at).toBeCloseTo(25, 6);
    expect(placeAt(road, 500).speed).toBeCloseTo(100, 6);
    expect(placeAt(road, 1500).at).toBeCloseTo(200, 6);
    expect(placeAt(road, 1500).speed).toBeCloseTo(200, 6);
  });

  test('stays at the end once it is over', () => {
    expect(placeAt([change(0, 200, 1000)], 5000)).toEqual({ at: 100, speed: 200 });
    expect(placeAt([], 5000)).toEqual({ at: 0, speed: 0 });
  });
});

describe('plans', () => {
  test.each([
    ['from a stand', 0],
    ['while running', 110],
    ['while running much too fast', 700],
  ])('arrive is there in time %s, and the speed never jumps', (_, speed) => {
    const road = arrive(speed, 308, 3600);
    expect(total(road)).toBeCloseTo(3600, 6);
    expect(covered(road)).toBeCloseTo(308, 6);
    expect(road[0]!.from).toBe(speed);
    road.slice(1).forEach((s, i) => expect(s.from).toBeCloseTo(road[i]!.to, 6));
  });

  test('halt stands still at the end, in time and in place', () => {
    const road = halt(60, 256, 1500);
    expect(total(road)).toBeCloseTo(1500, 6);
    expect(covered(road)).toBeCloseTo(256, 6);
    expect(road.at(-1)!.to).toBe(0);
    road.slice(1).forEach((s, i) => expect(s.from).toBeCloseTo(road[i]!.to, 6));
  });
});

describe('framesOf: what the browser plays is what we have planned', () => {
  const rush: readonly Stretch[] = [{ by: 262, ms: 330, from: 85, to: 36 }, change(36, 0, 1700), change(0, 760, 200), change(760, 110, 700), change(110, 110, 9000)];

  test('for the obstacle, that stands on the road', () => {
    const rider: Rider = { start: 440, factor: -1 };
    times(rush).forEach((ms) => expect(shown(rush, rider, ms)).toBeCloseTo(440 - placeAt(rush, ms).at, 3));
  });

  test('for a painted strip, whose picture repeats', () => {
    const rider: Rider = { start: -700, factor: -0.82, period: 760 };
    times(rush).forEach((ms) => {
      const x = shown(rush, rider, ms);
      expect(x).toBeLessThanOrEqual(1e-6);
      expect(x).toBeGreaterThanOrEqual(-760 - 1e-6);
      const apart = (((x - (-700 - 0.82 * placeAt(rush, ms).at)) % 760) + 760) % 760;
      expect(Math.min(apart, 760 - apart)).toBeLessThan(0.001);
    });
  });

  test('backwards, across the end of the picture', () => {
    const back: readonly Stretch[] = [{ by: -308, ms: 520, from: 20, to: 0 }];
    const rider: Rider = { start: 0, factor: -1, period: 760 };
    times(back).forEach((ms) => {
      const apart = (((shown(back, rider, ms) + placeAt(back, ms).at) % 760) + 760) % 760;
      expect(Math.min(apart, 760 - apart)).toBeLessThan(0.001);
    });
  });

  test('turning round in the middle of a stretch', () => {
    const turn: readonly Stretch[] = [change(90, -90, 1000)];
    times(turn).forEach((ms) => expect(shown(turn, { start: 5, factor: -1 }, ms)).toBeCloseTo(5 - placeAt(turn, ms).at, 3));
  });

  test('standing still is a picture, too', () => {
    const still: readonly Stretch[] = [change(0, 0, 90)];
    expect(framesOf(still, { start: -20, factor: -1, period: 760 }).map(({ x, offset }) => [x, offset])).toEqual([
      [-20, 0],
      [-20, 1],
    ]);
  });

  test('from 0 to 1, in order, never more than two frames at one moment', () => {
    const frames = framesOf(rush, { start: -759.9, factor: -1, period: 760 });
    const offsets = frames.map((f) => f.offset);
    expect(offsets[0]).toBe(0);
    expect(offsets.at(-1)).toBe(1);
    expect([...offsets].sort((a, b) => a - b)).toEqual(offsets);
    offsets.slice(2).forEach((o, i) => expect(o).toBeGreaterThan(offsets[i]!));
  });
});
