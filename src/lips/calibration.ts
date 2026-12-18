import { buildBaseline } from './baseline';
import { MOUTH_CORNER_LEFT, MOUTH_CORNER_RIGHT } from './landmarks';
import type { Baseline, LipFeatures, Point } from './types';

export const CALIBRATION = {
  /** ≈0.8 s of still lips at 30 fps. */
  frames: 24,
  /** Mouth width as a share of the video width. Smaller than this and the lips are too few pixels to read. */
  minMouthFraction: 0.06,
  /** Largest change of lip opening / mouth width (eye-distance units) that still counts as "holding still". */
  maxGapSpread: 0.06,
  maxWidthSpread: 0.06,
} as const;

export type CalibrationHint = 'searching' | 'closer' | 'hold' | 'ready';

export interface CalibrationState {
  readonly samples: readonly LipFeatures[];
  readonly hint: CalibrationHint;
  /** The learner's resting lips; set once, then calibration is over. */
  readonly baseline: Baseline | null;
}

export interface CalibrationFrame {
  readonly features: LipFeatures | null;
  readonly mouthFraction: number;
}

export function initialCalibration(): CalibrationState {
  return { samples: [], hint: 'searching', baseline: null };
}

const spread = (values: readonly number[]): number => Math.max(...values) - Math.min(...values);

function isStill(samples: readonly LipFeatures[]): boolean {
  return (
    spread(samples.map((s) => s.innerGap)) <= CALIBRATION.maxGapSpread &&
    spread(samples.map((s) => s.mouthWidth)) <= CALIBRATION.maxWidthSpread
  );
}

/** One camera frame of calibration. Any movement, lost face or a too-small mouth restarts the count. */
export function stepCalibration(state: CalibrationState, frame: CalibrationFrame): CalibrationState {
  if (state.baseline) return state;
  if (!frame.features) return { samples: [], hint: 'searching', baseline: null };
  if (frame.mouthFraction < CALIBRATION.minMouthFraction) return { samples: [], hint: 'closer', baseline: null };
  const candidate = [...state.samples, frame.features];
  const samples = isStill(candidate) ? candidate : [frame.features];
  if (samples.length < CALIBRATION.frames) return { samples, hint: 'hold', baseline: null };
  return { samples, hint: 'ready', baseline: buildBaseline(samples) };
}

/** Mouth width (corner to corner) as a share of the video width. */
export function mouthFraction(points: readonly Point[], videoWidth: number): number {
  const right = points[MOUTH_CORNER_RIGHT];
  const left = points[MOUTH_CORNER_LEFT];
  if (!right || !left || videoWidth <= 0) return 0;
  return Math.hypot(left.x - right.x, left.y - right.y) / videoWidth;
}
