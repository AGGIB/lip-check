import { describe, expect, test } from 'vitest';
import type { Baseline, LipFeatures } from '../lips/types';
import { blendMouth, CLOSED_MOUTH, mouthOf, mouthPaths } from './catMouth';

const baseline: Baseline = { mouthWidth: 0.55, innerGap: 0.01, upperLip: 0.07, lowerLip: 0.1, protrusion: 0.1 };
const features = (change: Partial<LipFeatures>): LipFeatures => ({
  ...baseline, jawOpen: 0, pucker: 0, funnel: 0, rollLower: 0, rollUpper: 0, close: 0, press: 0, stretch: 0, smile: 0, upperUp: 0, lowerDown: 0, shrugLower: 0,
  color: { teeth: 0, tongue: 0, dark: 0, n: 0 },
  ...change,
});

describe('the cat repeats the learner', () => {
  test('resting lips: a closed cat smile without a dark opening', () => {
    const mouth = mouthOf(features({}), baseline);
    expect(mouth.open).toBeLessThan(0.05);
    expect(mouthPaths(mouth).cavity).toBe('');
  });

  test('an open mouth opens his, a wider one more', () => {
    const [little, much] = [0.12, 0.4].map((innerGap) => mouthOf(features({ innerGap }), baseline).open);
    expect(little).toBeGreaterThan(0.1);
    expect(much).toBeGreaterThan(little!);
    expect(mouthOf(features({ innerGap: 3 }), baseline).open).toBe(1);
    expect(mouthPaths({ open: 0.5, round: 0, wide: 0 }).cavity).toMatch(/^M/);
  });

  test('a W makes it round, a smile makes it wide', () => {
    expect(mouthOf(features({ mouthWidth: 0.4, pucker: 0.8 }), baseline).round).toBeGreaterThan(0.7);
    const smile = mouthOf(features({ mouthWidth: 0.66, smile: 0.7 }), baseline);
    expect([smile.wide > 0.6, smile.round < 0.1]).toEqual([true, true]);
  });

  test('works before the resting lips are known', () => {
    expect(mouthOf(features({ innerGap: 0.3 }), null).open).toBeGreaterThan(0.4);
  });

  test('moves part of the way with every frame', () => {
    expect(blendMouth(CLOSED_MOUTH, { open: 1, round: 0, wide: 0 }, 0.5).open).toBe(0.5);
  });
});
