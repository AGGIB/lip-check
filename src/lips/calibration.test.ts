import { describe, expect, it } from 'vitest';
import { CALIBRATION, initialCalibration, mouthFraction, stepCalibration, type CalibrationState } from './calibration';
import { extractFeatures } from './features';
import { makeFace } from './testing/faceFixture';
import type { LipFeatures } from './types';

const rest = extractFeatures(makeFace(), {})!;
const talking = extractFeatures(makeFace({ innerGap: 30 }), { jawOpen: 0.5 })!;
const NEAR = 0.15;

function feed(state: CalibrationState, features: LipFeatures | null, count: number, fraction = NEAR): CalibrationState {
  let next = state;
  for (let i = 0; i < count; i += 1) next = stepCalibration(next, { features, mouthFraction: fraction });
  return next;
}

describe('stepCalibration', () => {
  it('keeps searching while no face is tracked', () => {
    const state = feed(initialCalibration(), null, 5);
    expect(state.hint).toBe('searching');
    expect(state.baseline).toBeNull();
  });

  it('asks the learner to come closer when the mouth is tiny in the frame', () => {
    const state = feed(initialCalibration(), rest, CALIBRATION.frames * 2, 0.02);
    expect(state.hint).toBe('closer');
    expect(state.baseline).toBeNull();
  });

  it('builds the resting baseline after enough still frames', () => {
    const state = feed(initialCalibration(), rest, CALIBRATION.frames);
    expect(state.hint).toBe('ready');
    expect(state.baseline?.mouthWidth).toBeCloseTo(rest.mouthWidth);
    expect(state.baseline?.innerGap).toBeCloseTo(rest.innerGap);
  });

  it('waits while the lips keep moving', () => {
    let state = initialCalibration();
    for (let i = 0; i < CALIBRATION.frames * 2; i += 1) {
      state = stepCalibration(state, { features: i % 2 === 0 ? rest : talking, mouthFraction: NEAR });
    }
    expect(state.hint).toBe('hold');
    expect(state.baseline).toBeNull();
  });

  it('starts counting again when the face is lost half-way', () => {
    let state = feed(initialCalibration(), rest, CALIBRATION.frames - 1);
    state = feed(state, null, 1);
    state = feed(state, rest, 1);
    expect(state.baseline).toBeNull();
    expect(state.samples).toHaveLength(1);
  });

  it('stays ready once calibrated, whatever comes next', () => {
    const ready = feed(initialCalibration(), rest, CALIBRATION.frames);
    const after = feed(ready, null, 3);
    expect(after).toBe(ready);
  });
});

describe('mouthFraction', () => {
  it('is the mouth width relative to the video width', () => {
    expect(mouthFraction(makeFace({ mouthWidth: 50 }), 500)).toBeCloseTo(0.1);
  });

  it('is 0 without landmarks or without a video size', () => {
    expect(mouthFraction([], 500)).toBe(0);
    expect(mouthFraction(makeFace(), 0)).toBe(0);
  });
});
