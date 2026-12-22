import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { Decision } from '../../src/judge/decide';
import { fitCalibration } from './calibrate';
import { wavData } from './isolated';
import { expectedOf, measurable, measure, type Result } from './metrics';

const ok: Decision = { status: 'ok', score: 95, sureness: 0.95 };
const almost: Decision = { status: 'mistake', errorKind: 'notEnough', score: 50, sureness: 0.5 };
const wrong: Decision = { status: 'mistake', errorKind: 'vAsB', score: 20, sureness: 0.1 };
const retry: Decision = { status: 'unclear', score: 0, sureness: 0 };

describe('voice benchmark', () => {
  it('balances the two sides and each substitution, keeping retries and near misses in the denominator', () => {
    const sample = (expected: Result['expected'], decision: Decision): Result => ({ sound: 'V', expected, decision });
    const score = measure('V', [
      sample('ok', ok), sample('ok', almost), sample('ok', wrong), sample('ok', retry),
      sample('vAsB', wrong), sample('vAsB', ok),
      sample('vAsW', wrong),
      sample('OTHER', ok), sample('OTHER', retry),
    ]);
    expect(score).toMatchObject({
      ok: 0.25, falseAlarm: 0.25, substitutions: 0.75, misses: 0.25,
      balanced: 0.5, exact: 0.25, coverage: 0.75, otherClean: 0.5, otherRejected: 0.5,
    });
  });

  it('counts F even when only the microphone is available and fails on missing groups', () => {
    expect(expectedOf({ sound: 'TH', said: 'F' })).toBe('thAsF');
    const results: Result[] = [
      { sound: 'TH', expected: 'ok', decision: ok },
      { sound: 'TH', expected: 'thAsS', decision: { ...wrong, errorKind: 'thAsS' } },
      { sound: 'TH', expected: 'thAsT', decision: { ...wrong, errorKind: 'thAsT' } },
    ];
    expect(() => measure('TH', results)).toThrow(/thAsF/);
    const score = measure('TH', [...results, { sound: 'TH', expected: 'thAsF', decision: retry }]);
    expect(score.balanced).toBeCloseTo(5 / 6);
    expect(score.withoutF).toBe(1);
  });

  it('leaves out of the mean a sound whose mistakes were never recorded', () => {
    const w: Result[] = [{ sound: 'W', expected: 'ok', decision: ok }, { sound: 'W', expected: 'wAsV', decision: { ...wrong, errorKind: 'wAsV' } }];
    expect(measurable([...w, { sound: 'H', expected: 'ok', decision: ok }])).toEqual(['W']);
  });

  it('refuses to fit on the test speakers', () => {
    const speaker = Array.from({ length: 100 }, (_, i) => String(i)).find((s) => crc32(s) % 10 === 9)!;
    expect(() => fitCalibration([{ speaker, sound: 'W', said: 'W', heard: { W: 1 } }])).toThrow(/choose/);
  });

  it('catches a header-only recording and ignores metadata beyond the sample data', () => {
    const wav = Buffer.alloc(24);
    wav.write('data', 8);
    expect(wavData(wav)).toBeNull();
    wav.writeUInt32LE(20, 12);
    expect(wavData(wav)).toBeNull();
    wav.writeUInt32LE(4, 12);
    expect(wavData(wav)).toHaveLength(4);
  });
});
