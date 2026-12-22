import type { Drill, ErrorKind } from '../drills/drills';
import type { DecisionThresholds, SoftmaxModel } from './classifier';
import { facePresence, readLips, windowIndices } from './lipEvidence';
import { detectOnset, type Onset, type Take } from './onset';
import { wordScore, type TakeStatus } from './scoring';
import { ARTICULATION_CLASSES, type ArticulationClass, type ClassProbabilities } from './types';

/**
 * `notJudged`: the lips alone cannot judge this sound (see `lipsCanJudge`), so no take without a microphone will get a
 * verdict. `notLoaded`: there was sound, but the listening model did not load.
 */
export type UnclearReason = 'noFace' | 'noSpeech' | 'otherWord' | 'lowConfidence' | 'notJudged' | 'notLoaded';

export interface TakeResult {
  readonly status: TakeStatus;
  readonly drillId: string;
  readonly expected: ArticulationClass;
  /** Dominant visible articulation in the window (ignoring vowels), null when nothing could be judged. */
  readonly produced: ArticulationClass | null;
  readonly pExpected: number;
  readonly pError: number;
  readonly errorKind?: ErrorKind;
  readonly reason?: UnclearReason;
  readonly score: number;
  /** False when the sound was judged by ear and the picture does not show its lip shape: do not praise the lips then. */
  readonly lipsShowIt?: boolean;
  /** Frame that best shows the verdict (the evidence still). -1 when there is none. */
  readonly keyFrameIndex: number;
  readonly onset: Onset | null;
  /** Inclusive frame-index range that was analysed. */
  readonly window: readonly [number, number];
}

export const ANALYSIS = {
  /** Lips shape a consonant before the voice starts, so look back further than forward. */
  preMs: 250,
  postMs: 200,
  /** The face must be visible in this share of frames close to the onset. */
  corePreMs: 150,
  minFacePresence: 0.6,
  okMin: 0.5,
  errorMin: 0.4,
  notEnoughMax: 0.25,
  producedMin: 0.25,
} as const;

function dominant(agg: ClassProbabilities, producedMin: number): ArticulationClass {
  const visible = ARTICULATION_CLASSES.filter((c) => c !== 'other');
  const best = visible.reduce((a, b) => (agg[b] > agg[a] ? b : a));
  return agg[best] >= producedMin ? best : 'other';
}

function unclear(drill: Drill, reason: UnclearReason, onset: Onset | null, window: readonly [number, number]): TakeResult {
  return {
    status: 'unclear',
    drillId: drill.id,
    expected: drill.target,
    produced: null,
    pExpected: 0,
    pError: 0,
    reason,
    score: 0,
    keyFrameIndex: -1,
    onset,
    window,
  };
}

/** Not for sounds the model is unreliable at, nor for those whose usual mistake looks the same (a Spanish H, a final O). */
function lipsCanJudge(drill: Drill, model: SoftmaxModel): boolean {
  return Object.keys(drill.errors).length > 0 && !model.decision?.abstain?.includes(drill.sound);
}

/** Judges the target sound of one recorded attempt. Never guesses: low evidence → `unclear`. */
export function analyzeTake(take: Take, drill: Drill, model: SoftmaxModel): TakeResult {
  const onset = detectOnset(take.frames, take.baseline);
  if (!onset) return unclear(drill, 'noSpeech', null, [0, -1]);
  return judgeAtOnset(take, drill, model, onset);
}

/**
 * The verdict for a known speech onset. `analyzeTake` finds the onset from the mic; the GRID evaluation
 * (eval/train.ts) passes the onset from the corpus' word alignment, so both share exactly this decision logic.
 */
export function judgeAtOnset(take: Take, drill: Drill, model: SoftmaxModel, onset: Onset): TakeResult {
  const window = windowIndices(take, onset.t - ANALYSIS.preMs, onset.t + ANALYSIS.postMs);
  const core = windowIndices(take, onset.t - ANALYSIS.corePreMs, onset.t + ANALYSIS.postMs);
  if (facePresence(take, core) < ANALYSIS.minFacePresence) return unclear(drill, 'noFace', onset, window);

  const lips = readLips(take, onset.t - ANALYSIS.preMs, onset.t + ANALYSIS.postMs, model);
  if (!lipsCanJudge(drill, model)) {
    return { ...unclear(drill, 'notJudged', onset, window), keyFrameIndex: lips.bestFrame(drill.target) };
  }
  const agg = lips.shapes;
  const decision: DecisionThresholds = model.decision?.bySound?.[drill.sound] ?? model.decision ?? ANALYSIS;
  const pExpected = agg[drill.target];
  const errorClasses = Object.keys(drill.errors) as ArticulationClass[];
  const worstError = errorClasses.reduce<ArticulationClass | null>((a, b) => (a === null || agg[b] > agg[a] ? b : a), null);
  const pError = worstError ? agg[worstError] : 0;

  let status: TakeStatus;
  let errorKind: ErrorKind | undefined;
  let evidence: ArticulationClass = drill.target;
  if (pExpected >= decision.okMin && pExpected >= pError) {
    status = 'ok';
  } else if (worstError && pError >= decision.errorMin) {
    status = 'mistake';
    errorKind = drill.errors[worstError];
    evidence = worstError;
  } else if (pExpected < decision.notEnoughMax) {
    status = 'mistake';
    errorKind = 'notEnough';
  } else {
    return { ...unclear(drill, 'lowConfidence', onset, window), pExpected, pError, produced: dominant(agg, decision.producedMin) };
  }

  return {
    status,
    drillId: drill.id,
    expected: drill.target,
    produced: dominant(agg, decision.producedMin),
    pExpected,
    pError,
    ...(errorKind ? { errorKind } : {}),
    score: wordScore(status, errorKind, pExpected, pError),
    keyFrameIndex: lips.bestFrame(evidence),
    onset,
    window,
  };
}
