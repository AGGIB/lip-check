import { describe, expect, it } from 'vitest';
import { buildBaseline, FEATURE_NAMES, toVector } from './baseline';
import { extractFeatures, NO_COLOR } from './features';
import { makeFace } from './testing/faceFixture';
import type { LipFeatures } from './types';

const blend = { mouthPucker: 0.7, mouthFunnel: 0.4, jawOpen: 0.1, mouthPressLeft: 0.2, mouthPressRight: 0.4 };

function features(overrides = {}, b = {}): LipFeatures {
  const f = extractFeatures(makeFace(overrides), b);
  if (!f) throw new Error('expected features');
  return f;
}

describe('extractFeatures', () => {
  it('normalises geometry by the eye distance', () => {
    const f = features({ mouthWidth: 50, innerGap: 10, upperLip: 8, lowerLip: 12 });
    expect(f.mouthWidth).toBeCloseTo(0.5);
    expect(f.innerGap).toBeCloseTo(0.1);
    expect(f.upperLip).toBeCloseTo(0.08);
    expect(f.lowerLip).toBeCloseTo(0.12);
  });

  it('is invariant to face size / camera distance', () => {
    const near = features({ scale: 2.5, innerGap: 6 });
    const far = features({ scale: 0.5, innerGap: 6 });
    expect(near.mouthWidth).toBeCloseTo(far.mouthWidth);
    expect(near.innerGap).toBeCloseTo(far.innerGap);
    expect(near.protrusion).toBeCloseTo(far.protrusion);
  });

  it('reports a wider mouth as a larger mouthWidth', () => {
    expect(features({ mouthWidth: 60 }).mouthWidth).toBeGreaterThan(features({ mouthWidth: 45 }).mouthWidth);
  });

  it('measures protrusion of the lips in front of the cheeks', () => {
    expect(features({ protrusion: 12 }).protrusion).toBeGreaterThan(features({ protrusion: 2 }).protrusion);
  });

  it('copies mouth blendshapes and averages left/right pairs', () => {
    const f = features({}, blend);
    expect(f.pucker).toBe(0.7);
    expect(f.funnel).toBe(0.4);
    expect(f.press).toBeCloseTo(0.3);
    expect(f.rollLower).toBe(0);
  });

  it('defaults colour stats to an empty sample', () => {
    expect(features().color).toEqual(NO_COLOR);
  });

  it('returns null for an incomplete landmark set or a degenerate face', () => {
    expect(extractFeatures(makeFace().slice(0, 100), {})).toBeNull();
    expect(extractFeatures(makeFace({ eyeDistance: 0 }), {})).toBeNull();
  });
});

describe('buildBaseline', () => {
  it('takes the median of each geometry field, ignoring a single outlier', () => {
    const samples = [features({ mouthWidth: 50 }), features({ mouthWidth: 52 }), features({ mouthWidth: 90 })];
    expect(buildBaseline(samples).mouthWidth).toBeCloseTo(0.52);
  });

  it('throws without samples', () => {
    expect(() => buildBaseline([])).toThrow();
  });
});

describe('toVector', () => {
  it('produces one value per feature name, in a stable order', () => {
    const base = buildBaseline([features()]);
    const v = toVector(features({ mouthWidth: 55 }), base);
    expect(v).toHaveLength(FEATURE_NAMES.length);
    expect(v[FEATURE_NAMES.indexOf('widthRel')]).toBeCloseTo(0.1);
    expect(v[FEATURE_NAMES.indexOf('lowerLipRel')]).toBeCloseTo(0);
  });

  it('expresses a rolled-in lower lip as a negative lowerLipRel', () => {
    const base = buildBaseline([features({ lowerLip: 10 })]);
    const v = toVector(features({ lowerLip: 4 }), base);
    expect(v[FEATURE_NAMES.indexOf('lowerLipRel')]).toBeCloseTo(-0.6);
  });
});
