import { describe, expect, it } from 'vitest';
import { TEST_DRILLS } from '../drills/drills';
import { OUTER_LIP_RING } from '../lips/landmarks';
import type { TakeResult } from '../lips/analyzeTake';
import type { Point } from '../lips/types';
import type { RecordedTake } from '../tracking/takeRecorder';
import { cardPrint, cardWords, normaliseMouth } from './cardContent';

const ok: TakeResult = {
  status: 'ok', drillId: 'en-well', expected: 'round', produced: 'round', pExpected: 0.9, pError: 0.1, score: 90, keyFrameIndex: 0, onset: null, window: [0, 0],
};
const drills = TEST_DRILLS.en;

/** A face with an oval mouth `half` px wide each side, head tilted by `angle`. */
function face(half: number, angle: number): Point[] {
  const turn = (x: number, y: number): Point => ({ x: 300 + x * Math.cos(angle) - y * Math.sin(angle), y: 200 + x * Math.sin(angle) + y * Math.cos(angle) });
  const points = Array.from({ length: 478 }, () => turn(0, 0));
  OUTER_LIP_RING.forEach((index, i) => {
    const a = Math.PI - (i / OUTER_LIP_RING.length) * 2 * Math.PI;
    points[index] = turn(half * Math.cos(a), -half * 0.4 * Math.sin(a));
  });
  points[33] = turn(-90, -120);
  points[263] = turn(90, -120);
  return points;
}

describe('normaliseMouth', () => {
  it('gives the same print however close the phone is and however the head is tilted', () => {
    const a = normaliseMouth(face(40, 0))!;
    const b = normaliseMouth(face(95, 0.3))!;
    a.outer.forEach((p, i) => {
      expect(b.outer[i]!.x).toBeCloseTo(p.x, 4);
      expect(b.outer[i]!.y).toBeCloseTo(p.y, 4);
    });
    const xs = a.outer.map((p) => p.x);
    expect(Math.max(...xs)).toBeCloseTo(1, 4);
    expect(Math.min(...xs)).toBeCloseTo(-1, 4);
  });

  it('has nothing to print without a mouth', () => {
    expect(normaliseMouth([])).toBeNull();
  });
});

describe('card content', () => {
  const take = (points: readonly Point[] | null): RecordedTake => ({
    startedAt: 0, audio: null, frames: [{ t: 0, level: 0, features: null, points, crop: null, cropBox: null }],
  });

  it('prints the lead word, or the first judged one, or a drawn mouth when nobody was in the frame', () => {
    const takes = new Map([[1, take(face(50, 0))]]);
    const own = cardPrint(drills, [null, ok, null], takes, -1).mouth;
    expect(own).toEqual(normaliseMouth(face(50, 0)));
    const drawn = cardPrint(drills, [null, null, null], new Map(), -1);
    expect(drawn.mouth.outer).toHaveLength(20);
    expect(drawn.voice).toEqual([]);
  });

  it('says what was heard in place of each word', () => {
    const mistake: TakeResult = { ...ok, status: 'mistake', errorKind: 'thAsS', score: 20 };
    const almost: TakeResult = { ...ok, status: 'mistake', errorKind: 'notEnough', score: 55 };
    expect(cardWords(drills, [ok, mistake, almost])).toEqual([
      { word: 'well', state: 'clean', heard: null },
      { word: 'think', state: 'mistake', heard: 'sink' },
      { word: 'very', state: 'almost', heard: null },
    ]);
    expect(cardWords(drills, [null, null, null]).every((w) => w.state === 'unclear')).toBe(true);
  });
});
