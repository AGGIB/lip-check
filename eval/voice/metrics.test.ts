import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { SOUND_RULES, type Decision } from '../../src/judge/decide';
import { fitCalibration } from './calibrate';
import { wavData } from './isolated';
import type { Heard } from './evaluate';
import { expectedOf, measurable, measure, verdictTable, type Result } from './metrics';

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
    expect(() => fitCalibration([{ speaker, word: 'well', lang: 'en', sound: 'W', said: 'W', heard: { W: 1 } }])).toThrow(/choose/);
  });

  it('shows what was answered to each kind of word, also when some kinds are missing', () => {
    const rows = verdictTable([{ sound: 'V', expected: 'vAsB', decision: wrong }, { sound: 'V', expected: 'vAsB', decision: ok }]).split('\n');
    expect(rows).toHaveLength(2);
    expect(rows[1]!.split(/\s+/)).toEqual(['V', 'vAsB', '2', '50.0', '0.0', '50.0', '50.0', '0.0']);
  });

  it('lets a few native words count as much as many Russian ones when it learns what a mistake sounds like', () => {
    const speaker = Array.from({ length: 100 }, (_, i) => String(i)).find((s) => crc32(s) % 10 === 8)!;
    const say = (sound: Heard['sound'], said: string, lang: Heard['lang'], heard: Heard['heard'], n: number): Heard[] =>
      Array.from({ length: n }, () => ({ speaker, word: said, lang, sound, said, heard }));
    const others = (Object.keys(SOUND_RULES) as Heard['sound'][]).filter((s) => s !== 'W').flatMap((s) =>
      [SOUND_RULES[s].target, ...Object.values(SOUND_RULES[s].mistakes), 'OTHER'].flatMap((said) => say(s, said, 'en', { [said]: 1 }, 1)));
    const right = [...say('W', 'W', 'en', { W: 1 }, 4), ...say('W', 'OTHER', 'en', { OTHER: 1 }, 4)];
    // Native V is heard as V, the Russian one as something between F and V.
    const native = say('W', 'V', 'en', { V: 1 }, 2);
    const fit = (russian: number) => fitCalibration([...others, ...right, ...native, ...say('W', 'V', 'ru', { F: 0.5, V: 0.5 }, russian)]).W;
    expect(fit(200)).toEqual(fit(2));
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
