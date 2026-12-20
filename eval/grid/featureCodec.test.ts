import { describe, expect, it } from 'vitest';
import type { LipFeatures } from '../../src/lips/types';
import { packFeatures, RAW_FIELDS, unpackFeatures } from './featureCodec';

const features: LipFeatures = {
  mouthWidth: 0.512345678,
  innerGap: 0.0312,
  upperLip: 0.081,
  lowerLip: 0.094,
  protrusion: -0.0213,
  jawOpen: 0.2,
  pucker: 0.61,
  funnel: 0.05,
  rollLower: 0.01,
  rollUpper: 0.02,
  close: 0.03,
  press: 0.04,
  stretch: 0.05,
  smile: 0.06,
  upperUp: 0.07,
  lowerDown: 0.08,
  shrugLower: 0.09,
  color: { teeth: 0.25, tongue: 0.125, dark: 0.5, n: 412 },
};

describe('featureCodec', () => {
  it('packs every raw field in a fixed order, rounded to 5 decimals', () => {
    const row = packFeatures(features);
    expect(row).toHaveLength(RAW_FIELDS.length);
    expect(row[0]).toBe(0.51235);
    expect(row[RAW_FIELDS.indexOf('tongue')]).toBe(0.125);
    expect(row[RAW_FIELDS.indexOf('colorN')]).toBe(412);
  });

  it('round-trips features through pack and unpack', () => {
    const back = unpackFeatures(packFeatures(features));
    expect(back.mouthWidth).toBeCloseTo(features.mouthWidth, 4);
    expect(back.pucker).toBe(features.pucker);
    expect(back.color).toEqual(features.color);
  });

  it('rejects rows of the wrong length or with non-finite values', () => {
    expect(() => unpackFeatures([1, 2, 3])).toThrow(/expected 21 values/);
    const row = packFeatures(features);
    expect(() => unpackFeatures(row.map((v, i) => (i === 3 ? Number.NaN : v)))).toThrow(/not finite/);
  });
});
