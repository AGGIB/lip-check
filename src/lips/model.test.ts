import { describe, expect, it } from 'vitest';
import { TEST_DRILLS } from '../drills/drills';
import { LIP_MODEL } from './model';

describe('the shipped lip model', () => {
  it('carries tuned verdict thresholds for every sound the test judges', () => {
    // A missing or misspelt sound would silently fall back to thresholds tuned for no sound in particular.
    const bySound = LIP_MODEL.decision?.bySound ?? {};
    for (const { sound } of TEST_DRILLS.en) expect(Object.hasOwn(bySound, sound), sound).toBe(true);
  });

  it('names only real sounds as not judged, and still judges at least one', () => {
    // A misspelt sound here would quietly go on being judged.
    const sounds = new Set<string>(TEST_DRILLS.en.map((d) => d.sound));
    const abstain = LIP_MODEL.decision?.abstain ?? [];
    for (const sound of abstain) expect(sounds.has(sound), sound).toBe(true);
    expect(abstain.length).toBeLessThan(sounds.size);
  });
});
