import { describe, expect, test } from 'vitest';
import type { Pose } from '../cat/rig';
import { actAt } from './acting';
import { DURATION, END, FLIGHT, LESSON, PHONE, SINK, VET, WHALE } from './cues';

const STEP = 1 / 2400;
const PHONE_TOP = 1.6;
/** Between two scenes everything may change at once. */
const CUTS = [VET.from, WHALE.from, LESSON.from, FLIGHT.from, PHONE.from, END.from];
/** Something hits him, or he hits the ground. */
const BLOWS = [SINK.hit, VET.hit, WHALE.hit, LESSON.gold, FLIGHT.land];

/** How far his body gets from one moment to the next: the squash, the place, the lean. */
const change = (a: Pose, b: Pose): number => Math.max(Math.abs(a.stretch - b.stretch), ...a.at.map((v, i) => Math.abs(v - b.at[i]!)), ...a.turn.map((v, i) => Math.abs(v - b.turn[i]!)));

describe('what the cat does', () => {
  test('his body never jumps to another shape, except on a cut or under a blow', () => {
    const allowed = [...CUTS, ...BLOWS];
    const jumps: string[] = [];
    let before = actAt(0, PHONE_TOP);
    for (let i = 1; i < DURATION / STEP; i += 1) {
      const t = i * STEP;
      const now = actAt(t, PHONE_TOP);
      if (change(before, now) > 0.03 && !allowed.some((at) => Math.abs(at - t) <= STEP)) jumps.push(`${t.toFixed(3)} s`);
      before = now;
    }
    expect(jumps).toEqual([]);
  });

  test('he crouches before he leaps', () => {
    const { from, leap } = FLIGHT;
    expect(actAt(from + 0.02, PHONE_TOP).stretch).toBeCloseTo(1, 2);
    expect(actAt(leap - 0.07, PHONE_TOP).stretch).toBeLessThan(0.85);
    expect(actAt(leap + 0.1, PHONE_TOP).stretch).toBeGreaterThan(1);
  });
});
