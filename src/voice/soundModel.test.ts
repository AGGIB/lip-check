import { describe, expect, it } from 'vitest';
import { MEL } from './logMel';
import { decodeWeights, encodeWeights, hear, soundWindow, validateSoundModel, WINDOW, type SoundModel } from './soundModel';

const flat = (frames: number, db: number) => ({ frames, data: new Float32Array(frames * MEL.bands).fill(db) });

/** All-zero network except the output bias, so its answer is known in advance. */
function biasedModel(bias: readonly number[]): SoundModel {
  const zeros = (n: number): string => encodeWeights(new Float32Array(n));
  const head = {
    classes: ['A', 'B'],
    lead: 8,
    widths: [16, 32, 48],
    hidden: 64,
    c1w: zeros(16 * 9), c1b: zeros(16),
    c2w: zeros(32 * 9 * 16), c2b: zeros(32),
    c3w: zeros(48 * 9 * 32), c3b: zeros(48),
    d1w: zeros(960 * 64), d1b: zeros(64),
    d2w: zeros(64 * 2), d2b: encodeWeights(Float32Array.from(bias)),
  };
  return validateSoundModel({ version: 1, source: 'test', heads: { onset: head, ending: head } });
}

describe('weights codec', () => {
  it('survives a round trip within one quantisation step', () => {
    const w = Float32Array.from([-1, -0.25, 0, 0.5, 1]);
    decodeWeights(encodeWeights(w), 5).forEach((v, i) => expect(v).toBeCloseTo(w[i] ?? 0, 2));
  });

  it('rejects weights of the wrong size', () => {
    expect(() => decodeWeights(encodeWeights(new Float32Array(4)), 5)).toThrow(/expected 5/);
  });
});

describe('soundWindow', () => {
  it('is relative to the loudness of the word, so distance from the phone does not matter', () => {
    const span = { start: 20, end: 50 };
    const near = soundWindow(flat(80, -20), span, 'onset', 8);
    const far = soundWindow(flat(80, -40), span, 'onset', 8);
    expect([...near]).toEqual([...far]);
  });

  it('treats rows outside the recording as silence', () => {
    const w = soundWindow(flat(20, -20), { start: 2, end: 18 }, 'onset', 8);
    expect(w.length).toBe(WINDOW.frames * MEL.bands);
    expect(w[0]).toBe(WINDOW.min);
    expect(w[8 * MEL.bands]).toBeCloseTo(1.5, 5);
  });

  it('anchors endings on the last row of the word', () => {
    const mel = flat(60, -90);
    mel.data.fill(-20, 39 * MEL.bands, 40 * MEL.bands);
    const w = soundWindow(mel, { start: 10, end: 40 }, 'ending', 32);
    const loud = Array.from({ length: WINDOW.frames }, (_, f) => w[f * MEL.bands] ?? 0);
    expect(loud.indexOf(Math.max(...loud))).toBe(31);
  });
});

describe('hear', () => {
  it('returns one probability per class, summing to 1, driven by the network output', () => {
    const p = hear(flat(80, -20), { start: 20, end: 50 }, 'onset', biasedModel([0, Math.log(3)]));
    expect(p.A).toBeCloseTo(0.25, 2);
    expect(p.B).toBeCloseTo(0.75, 2);
  });
});

describe('validateSoundModel', () => {
  it('refuses a file that is not a model', () => {
    expect(() => validateSoundModel({ version: 1 })).toThrow();
    expect(() => validateSoundModel(null)).toThrow();
  });

  it('refuses layer sizes that do not fit the weights', () => {
    const head = { classes: ['A', 'B'], lead: 8, hidden: 64, c1w: encodeWeights(new Float32Array(9)), c1b: encodeWeights(new Float32Array(1)) };
    const file = (widths: unknown) => ({ version: 1, source: 'test', heads: { onset: { ...head, widths }, ending: { ...head, widths } } });
    expect(() => validateSoundModel(file([1, 0, 1]))).toThrow(/bad layer sizes/);
    expect(() => validateSoundModel(file(undefined))).toThrow(/bad layer sizes/);
    expect(() => validateSoundModel(file([2, 1, 1]))).toThrow(/expected 18 weights/);
  });
});
