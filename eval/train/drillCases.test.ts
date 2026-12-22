import { describe, expect, it } from 'vitest';
import type { TakeResult } from '../../src/lips/analyzeTake';
import type { AlignedWord } from '../grid/align';
import { labelFrames } from '../grid/labels';
import { drillCases, netVerdictScore, outcomeOf, summarize, verdictScore, wrongScore } from './drillCases';

const FPS = 25;
const words: AlignedWord[] = [
  { word: 'sil', start: 0, end: 400 },
  { word: 'white', start: 400, end: 700 },
  { word: 'with', start: 700, end: 900 },
  { word: 'three', start: 900, end: 1200 },
  { word: 'now', start: 1200, end: 1500 },
  { word: 'sil', start: 1500, end: 3000 },
];

describe('drillCases', () => {
  const cases = drillCases(words, labelFrames(words, 75, FPS), FPS);

  it('turns a W-word into a correct "well" and a "wery" for the V drill', () => {
    const white = cases.filter((c) => c.word === 'white');
    expect(white.map((c) => [c.drillId, c.expect])).toEqual([
      ['en-well', 'ok'],
      ['en-very', 'vAsW'],
    ]);
    expect(white.every((c) => c.onsetMs === 400 && !c.contaminated)).toBe(true);
  });

  it('turns "three" into a correct TH', () => {
    expect(cases.filter((c) => c.word === 'three').map((c) => [c.drillId, c.expect])).toEqual([['en-think', 'ok']]);
  });

  it('marks a case as contaminated when the previous word ends with a shape the drill looks for', () => {
    // "with three": the /ð/ of "with" sits inside the look-back window of "three"
    expect(cases.find((c) => c.word === 'three')?.contaminated).toBe(true);
  });

  it('ignores words whose first sound is not judged', () => {
    expect(cases.some((c) => c.word === 'now')).toBe(false);
  });

  it('does not use "four" as a V: its lips are already rounding for the vowel', () => {
    const four: AlignedWord[] = [{ word: 'sil', start: 0, end: 400 }, { word: 'four', start: 400, end: 800 }];
    expect(drillCases(four, labelFrames(four, 25, FPS), FPS)).toEqual([]);
  });
});

const result = (status: TakeResult['status'], errorKind?: TakeResult['errorKind']): TakeResult =>
  ({ status, ...(errorKind ? { errorKind } : {}) }) as TakeResult;

describe('outcomeOf', () => {
  it('maps verdicts to outcomes', () => {
    expect(outcomeOf(result('ok'))).toBe('ok');
    expect(outcomeOf(result('mistake', 'wAsV'))).toBe('wAsV');
    expect(outcomeOf(result('mistake', 'notEnough'))).toBe('notEnough');
    expect(outcomeOf(result('unclear'))).toBe('unclear');
  });
});

describe('summarize', () => {
  it('counts outcomes per drill and expectation and scores the share judged right', () => {
    const groups = summarize([
      { speaker: 's1', drillId: 'en-well', expect: 'ok', outcome: 'ok' },
      { speaker: 's1', drillId: 'en-well', expect: 'ok', outcome: 'wAsV' },
      { speaker: 's1', drillId: 'en-very', expect: 'vAsW', outcome: 'vAsW' },
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({ drillId: 'en-well', expect: 'ok', n: 2, correct: 0.5 });
    expect(groups[0]?.counts.wAsV).toBe(1);
    expect(verdictScore(groups)).toBeCloseTo(0.75);
  });

  it('counts a confident verdict other than the expected one as wrong, and "unclear" as neither', () => {
    const groups = summarize([
      { speaker: 's1', drillId: 'en-think', expect: 'thAsS', outcome: 'thAsS' },
      { speaker: 's1', drillId: 'en-think', expect: 'thAsS', outcome: 'ok' },
      { speaker: 's1', drillId: 'en-think', expect: 'thAsS', outcome: 'thAsF' },
      { speaker: 's1', drillId: 'en-think', expect: 'thAsS', outcome: 'unclear' },
      { speaker: 's1', drillId: 'en-very', expect: 'ok', outcome: 'notEnough' },
    ]);
    expect(groups[0]).toMatchObject({ n: 4, correct: 0.25, wrong: 0.5 });
    expect(groups[1]).toMatchObject({ n: 1, correct: 0, wrong: 1 });
    expect(wrongScore(groups)).toBeCloseTo(0.75);
    // right minus twice wrong, per row: (0.25 − 2·0.5 + 0 − 2·1) / 2
    expect(netVerdictScore(groups)).toBeCloseTo(-1.375);
  });

  it('makes a verdict worth showing only when it is right more than two times out of three', () => {
    const row = (right: number, wrong: number) =>
      summarize([
        ...Array.from({ length: right }, () => ({ speaker: 's1', drillId: 'en-well', expect: 'ok' as const, outcome: 'ok' as const })),
        ...Array.from({ length: wrong }, () => ({ speaker: 's1', drillId: 'en-well', expect: 'ok' as const, outcome: 'wAsV' as const })),
      ]);
    expect(netVerdictScore(row(2, 1))).toBeCloseTo(0); // as good as answering "try again"
    expect(netVerdictScore(row(3, 1))).toBeGreaterThan(0);
    expect(netVerdictScore(row(1, 1))).toBeLessThan(0);
  });

  it('scores nothing for no cases', () => {
    expect([verdictScore([]), wrongScore([]), netVerdictScore([])]).toEqual([0, 0, 0]);
  });
});
