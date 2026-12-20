import { describe, expect, it } from 'vitest';
import { buildBaseline, FEATURE_NAMES, toVector } from './baseline';
import { classify, topClass, validateModel, type SoftmaxModel } from './classifier';
import { extractFeatures } from './features';
import bootstrapJson from './model.bootstrap.json';
import { makeFace, type FaceShape } from './testing/faceFixture';
import type { Blendshapes } from './types';

const bootstrap = validateModel(bootstrapJson);
const F = FEATURE_NAMES.length;
const baseline = buildBaseline([extractFeatures(makeFace(), {})!]);

function vectorFor(shape: Partial<FaceShape>, blend: Blendshapes): number[] {
  return toVector(extractFeatures(makeFace(shape), blend)!, baseline);
}

function zeros(n: number): number[] {
  return Array.from({ length: n }, () => 0);
}

function tinyModel(): SoftmaxModel {
  const puckerIndex = FEATURE_NAMES.indexOf('pucker');
  const weightsRound = zeros(F).map((_, i) => (i === puckerIndex ? 10 : 0));
  return {
    version: 1,
    source: 'test',
    classes: ['round', 'other'],
    features: [...FEATURE_NAMES],
    mean: zeros(F),
    std: zeros(F).map(() => 1),
    weights: [weightsRound, zeros(F)],
    bias: [-2, 0],
  };
}

describe('classify', () => {
  it('returns a probability for every articulation class, summing to 1', () => {
    const p = classify(vectorFor({}, { mouthPucker: 0.3 }), bootstrap);
    const total = Object.values(p).reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(1, 6);
    expect(Object.keys(p).sort()).toEqual(['closed', 'dental', 'lipTeeth', 'other', 'round', 'spread']);
  });

  it('follows the weights of a hand-made model; classes outside the model get 0', () => {
    const p = classify(vectorFor({}, { mouthPucker: 0.9 }), tinyModel());
    expect(topClass(p)).toBe('round');
    expect(p.lipTeeth).toBe(0);
    expect(classify(vectorFor({}, {}), tinyModel()).other).toBeGreaterThan(0.8);
  });

  it('rejects a vector of the wrong length', () => {
    expect(() => classify([1, 2, 3], bootstrap)).toThrow(/length/);
  });

  it('bootstrap model: rounded, protruding lips read as "round" (w)', () => {
    const v = vectorFor(
      { mouthWidth: 40, innerGap: 4, protrusion: 10 },
      { mouthPucker: 0.8, mouthFunnel: 0.4 },
    );
    expect(topClass(classify(v, bootstrap))).toBe('round');
  });

  it('bootstrap model: lower lip tucked under the teeth reads as "lipTeeth" (f/v)', () => {
    const v = vectorFor(
      { lowerLip: 3, innerGap: 2 },
      { mouthRollLower: 0.7, mouthShrugLower: 0.3, mouthUpperUpLeft: 0.2, mouthUpperUpRight: 0.2 },
    );
    expect(topClass(classify(v, bootstrap))).toBe('lipTeeth');
  });

  it('bootstrap model: tongue visible between slightly open lips reads as "dental" (th)', () => {
    const f = extractFeatures(makeFace({ innerGap: 9 }), { jawOpen: 0.12 }, { teeth: 0.2, tongue: 0.7, dark: 0.1, n: 80 })!;
    expect(topClass(classify(toVector(f, baseline), bootstrap))).toBe('dental');
  });

  it('bootstrap model: spread lips with teeth together read as "spread" (s)', () => {
    const f = extractFeatures(makeFace({ mouthWidth: 58, innerGap: 2 }), { mouthStretchLeft: 0.4, mouthStretchRight: 0.4, mouthSmileLeft: 0.3, mouthSmileRight: 0.3 }, { teeth: 0.8, tongue: 0, dark: 0.1, n: 30 })!;
    expect(topClass(classify(toVector(f, baseline), bootstrap))).toBe('spread');
  });
});

describe('validateModel', () => {
  it('accepts the bootstrap model', () => {
    expect(bootstrap.classes.length).toBeGreaterThan(1);
  });

  it.each([
    ['missing weights row', (m: SoftmaxModel) => ({ ...m, weights: m.weights.slice(1) })],
    ['short bias', (m: SoftmaxModel) => ({ ...m, bias: [] })],
    ['wrong feature order', (m: SoftmaxModel) => ({ ...m, features: [...m.features].reverse() })],
    ['zero std', (m: SoftmaxModel) => ({ ...m, std: m.std.map(() => 0) })],
    ['NaN weight', (m: SoftmaxModel) => ({ ...m, weights: m.weights.map((r) => r.map(() => Number.NaN)) })],
    ['unknown class', (m: SoftmaxModel) => ({ ...m, classes: ['round', 'banana'] })],
  ])('rejects %s', (_label, mutate) => {
    expect(() => validateModel(mutate(tinyModel()))).toThrow();
  });

  it('rejects non-objects', () => {
    expect(() => validateModel(null)).toThrow();
    expect(() => validateModel('model')).toThrow();
  });

  it('keeps the decision thresholds a trained model ships with', () => {
    const decision = { okMin: 0.3, errorMin: 0.2, notEnoughMax: 0.1, producedMin: 0.25 };
    expect(validateModel({ ...tinyModel(), decision }).decision).toEqual(decision);
    expect(validateModel(tinyModel()).decision).toBeUndefined();
  });

  it('keeps per-sound thresholds', () => {
    const shared = { okMin: 0.3, errorMin: 0.2, notEnoughMax: 0.1, producedMin: 0.25 };
    const bySound = { V: { okMin: 0.5, errorMin: 0.4, notEnoughMax: 0, producedMin: 0.25 } };
    expect(validateModel({ ...tinyModel(), decision: { ...shared, bySound } }).decision).toEqual({ ...shared, bySound });
  });

  it('keeps the sounds a model does not judge', () => {
    const shared = { okMin: 0.3, errorMin: 0.2, notEnoughMax: 0.1, producedMin: 0.25 };
    expect(validateModel({ ...tinyModel(), decision: { ...shared, abstain: ['TH'] } }).decision).toEqual({ ...shared, abstain: ['TH'] });
  });

  it('rejects a broken list of sounds the model does not judge', () => {
    const shared = { okMin: 0.3, errorMin: 0.2, notEnoughMax: 0.1, producedMin: 0.25 };
    expect(() => validateModel({ ...tinyModel(), decision: { ...shared, abstain: 'TH' } })).toThrow();
    expect(() => validateModel({ ...tinyModel(), decision: { ...shared, abstain: [1] } })).toThrow();
  });

  it('rejects broken per-sound thresholds', () => {
    const shared = { okMin: 0.3, errorMin: 0.2, notEnoughMax: 0.1, producedMin: 0.25 };
    expect(() => validateModel({ ...tinyModel(), decision: { ...shared, bySound: { V: { okMin: 2 } } } })).toThrow();
    expect(() => validateModel({ ...tinyModel(), decision: { ...shared, bySound: ['V'] } })).toThrow();
  });

  it.each([
    ['a threshold above 1', { okMin: 1.2, errorMin: 0.2, notEnoughMax: 0.1, producedMin: 0.25 }],
    ['a missing threshold', { okMin: 0.3, errorMin: 0.2, producedMin: 0.25 }],
    ['"not enough" above "ok"', { okMin: 0.3, errorMin: 0.2, notEnoughMax: 0.4, producedMin: 0.25 }],
    ['a negative threshold', { okMin: 0.3, errorMin: -0.1, notEnoughMax: 0.1, producedMin: 0.25 }],
    ['null instead of thresholds', null],
  ])('rejects decision thresholds with %s', (_label, decision) => {
    expect(() => validateModel({ ...tinyModel(), decision })).toThrow();
  });
});
