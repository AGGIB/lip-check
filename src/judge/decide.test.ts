import { describe, expect, it } from 'vitest';
import { drillById, PRACTICE, type Drill, type Sound } from '../drills/drills';
import type { ClassProbabilities } from '../lips/types';
import { decide, DEFAULT_TUNING, mistakesOf, SOUND_RULES } from './decide';

const get = (id: string): Drill => drillById(id)!;
const NO_LIPS: ClassProbabilities = { round: 0.1, lipTeeth: 0.1, dental: 0.1, spread: 0.1, closed: 0.1, other: 0.5 };
const lips = (p: Partial<ClassProbabilities>): ClassProbabilities => ({ ...NO_LIPS, ...p });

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

  it('calls TH an F only when the lip is seen on the teeth: by ear the two are nearly the same', () => {
    const heard = { TH: 0.15, S: 0.02, F: 0.7, T: 0.03 };
    expect(decide(get('en-think'), heard, null).status).toBe('ok');
    expect(decide(get('en-think'), heard, lips({ dental: 0.5, lipTeeth: 0.1 })).status).toBe('ok');
    expect(decide(get('en-think'), heard, lips({ dental: 0.05, lipTeeth: 0.7 })).errorKind).toBe('thAsF');
  });

  it('reads near misses in the light of the word: an F in "very" is a V, a W in "vino" is a soft B', () => {
    expect(decide(get('en-very'), { V: 0.3, F: 0.35, W: 0.05, B: 0.05 }, null).status).toBe('ok');
    expect(decide(get('es-vino'), { B: 0.2, W: 0.4, V: 0.15, OTHER: 0.2 }, null).status).toBe('ok');
  });

  it('says "almost" when the sound is between the right one and the mistake', () => {
    expect(decide(get('en-well'), { W: 0.44, V: 0.5, OTHER: 0.06 }, null)).toMatchObject({ status: 'mistake', errorKind: 'notEnough' });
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
    for (const kind of mistakesOf(rule)) {
      for (const d of PRACTICE[sound as Sound]) expect(d.heard[kind], `${d.id} ${kind}`).toBeDefined();
    }
    expect(DEFAULT_TUNING.okMin).toBeGreaterThan(DEFAULT_TUNING.mistakeMax);
  }
});
