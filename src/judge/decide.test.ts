import { describe, expect, it } from 'vitest';
import { drillById, PRACTICE, type Drill, type Sound } from '../drills/drills';
import type { ClassProbabilities } from '../lips/types';
import type { Calibrations } from './calibration';
import { decide, DEFAULT_TUNING, mistakesOf, SOUND_RULES, type Tuning } from './decide';

const get = (id: string): Drill => drillById(id)!;
const NO_LIPS: ClassProbabilities = { round: 0.1, lipTeeth: 0.1, dental: 0.1, spread: 0.1, closed: 0.1, other: 0.5 };
const lips = (p: Partial<ClassProbabilities>): ClassProbabilities => ({ ...NO_LIPS, ...p });

/** Takes the ear at its word, so a test of the rules does not depend on the fitted weights. */
const PLAIN: Tuning = {
  ...DEFAULT_TUNING,
  calibration: Object.fromEntries(
    Object.entries(SOUND_RULES).map(([sound, rule]) => {
      const inputs = [rule.target, ...mistakesOf(rule).map((kind) => rule.mistakes[kind]!), 'OTHER'];
      const labels = ['ok', ...mistakesOf(rule), 'OTHER'];
      return [sound, { inputs, rows: Object.fromEntries(labels.map((label, i) => [label, [0, ...inputs.map((_, j) => (i === j ? 1 : 0))]])) }];
    }),
  ) as unknown as Calibrations,
};

describe('decide', () => {
  it('passes a clear W and names a clear V', () => {
    expect(decide(get('en-well'), { W: 0.9, V: 0.05, OTHER: 0.05 }, null)).toMatchObject({ status: 'ok' });
    expect(decide(get('en-well'), { W: 0.05, V: 0.9, OTHER: 0.05 }, null)).toMatchObject({ status: 'mistake', errorKind: 'wAsV' });
  });

  it('names which substitution was heard for TH', () => {
    const kind = (heard: Record<string, number>) => decide(get('en-think'), heard, null).errorKind;
    expect(kind({ TH: 0.05, S: 0.85, F: 0.1 })).toBe('thAsS');
    expect(kind({ TH: 0.05, T: 0.9 })).toBe('thAsT');
  });

  it('uses lip contact to disambiguate a weak TH and F', () => {
    const heard = { TH: 0.4, S: 0.02, F: 0.55, T: 0.03 };
    expect(decide(get('en-think'), heard, null, PLAIN).status).toBe('ok');
    expect(decide(get('en-think'), heard, lips({ dental: 0.5, lipTeeth: 0.1 }), PLAIN).status).toBe('ok');
    expect(decide(get('en-think'), heard, lips({ dental: 0.05, lipTeeth: 0.7 }), PLAIN).errorKind).toBe('thAsF');
  });

  it('recognises a clear F by ear even with no face in view', () => {
    expect(decide(get('en-think'), { TH: 0.01, F: 0.98, T: 0.01 }, null).errorKind).toBe('thAsF');
  });

  it('treats both forms of the Spanish consonant as valid', () => {
    const check = (B: number, SB: number) => decide(get('es-vino'), { B, SB, V: 0.05 }, null);
    expect(check(0.95, 0)).toEqual(check(0, 0.95));
    expect(check(0.4, 0.55).status).toBe('ok');
  });

  it('does not substitute the shape of a W when the ear hears a B in very', () => {
    const heard = { B: 0.9, V: 0.08, W: 0.02 };
    expect(decide(get('en-very'), heard, lips({ round: 0.9, lipTeeth: 0.05 })).errorKind).toBe('vAsB');
  });

  it('keeps silence and unrelated sounds out even if the lips look perfect', () => {
    for (const drill of Object.values(PRACTICE).flat()) {
      const seen = lips({ [drill.target]: 0.95 });
      expect(decide(drill, {}, seen)).toMatchObject({ status: 'unclear', score: 0 });
      expect(decide(drill, { OTHER: 1 }, seen)).toMatchObject({ status: 'unclear', score: 0 });
    }
  });

  it('reads near misses in the light of the word: an F in "very" is a V, a W in "vino" is a soft B', () => {
    expect(decide(get('en-very'), { V: 0.3, F: 0.35, W: 0.05, B: 0.05 }, null).status).toBe('ok');
    expect(decide(get('es-vino'), { SB: 0.3, W: 0.4, V: 0.1, OTHER: 0.2 }, null).status).toBe('ok');
  });

  it('says "almost" when the sound is between the right one and the mistake', () => {
    expect(decide(get('en-well'), { W: 0.44, V: 0.5, OTHER: 0.06 }, null, PLAIN)).toMatchObject({ status: 'mistake', errorKind: 'notEnough' });
  });

  it('lets the lips settle a sound the ear is unsure about', () => {
    const heard = { W: 0.45, V: 0.45, OTHER: 0.1 };
    expect(decide(get('en-well'), heard, lips({ round: 0.9, lipTeeth: 0.02 })).status).toBe('ok');
    expect(decide(get('en-well'), heard, lips({ round: 0.02, lipTeeth: 0.9 })).errorKind).toBe('wAsV');
  });

  it('does not let the lips overrule a clear sound', () => {
    expect(decide(get('en-well'), { W: 0.97, V: 0.01, OTHER: 0.02 }, lips({ round: 0.2, lipTeeth: 0.6 })).status).toBe('ok');
  });

  it('gives no verdict when a different word was said', () => {
    expect(decide(get('en-well'), { W: 0.03, V: 0.03, OTHER: 0.94 }, null)).toMatchObject({ status: 'unclear', score: 0 });
  });

  it('judges Spanish: two-lip V, silent H, final O', () => {
    expect(decide(get('es-vino'), { B: 0.9, V: 0.05 }, null).status).toBe('ok');
    expect(decide(get('es-vino'), { B: 0.05, V: 0.9 }, null).errorKind).toBe('bAsV');
    expect(decide(get('es-hola'), { VOW: 0.95, HX: 0.02 }, null).status).toBe('ok');
    expect(decide(get('es-hola'), { VOW: 0.05, HX: 0.9 }, null).errorKind).toBe('hAsX');
    expect(decide(get('es-amigo'), { O: 0.05, A: 0.9 }, null).errorKind).toBe('oAsA');
  });

  it('keeps scores in line with the verdict: clean above almost above mistake', () => {
    const score = (w: number) => decide(get('en-well'), { W: w, V: 1 - w }, null).score;
    const scores = [0.02, 0.3, 0.5, 0.75, 0.98].map(score);
    expect([...scores].sort((a, b) => a - b)).toEqual(scores);
    expect(scores[0]).toBeLessThan(40);
    expect(scores[4]).toBeGreaterThanOrEqual(90);
  });
});

it('has a rule for every sound, and every mistake it can report has words in the drills', () => {
  for (const [sound, rule] of Object.entries(SOUND_RULES)) {
    const { inputs, rows } = DEFAULT_TUNING.calibration[sound as Sound];
    expect(Object.keys(rows).sort()).toEqual(['ok', 'OTHER', ...mistakesOf(rule)].sort());
    for (const row of Object.values(rows)) {
      expect(row).toHaveLength(inputs.length + 1);
      expect(row.every(Number.isFinite)).toBe(true);
    }
    for (const kind of mistakesOf(rule)) {
      for (const d of PRACTICE[sound as Sound]) expect(d.heard[kind], `${d.id} ${kind}`).toBeDefined();
    }
    expect(DEFAULT_TUNING.okMin).toBeGreaterThan(DEFAULT_TUNING.mistakeMax);
  }
});
