import { FEATURE_NAMES } from './baseline';
import { ARTICULATION_CLASSES, type ArticulationClass, type ClassProbabilities } from './types';

/**
 * How sure the pooled class probabilities must be before a verdict is given (see analyzeTake). A trained model ships
 * its own, chosen by speaker-grouped cross-validation, because each model's probabilities sit on their own scale.
 */
export interface DecisionThresholds {
  /** The target shape must reach this to count as correct. */
  readonly okMin: number;
  /** A substitution shape must reach this to be called a mistake. */
  readonly errorMin: number;
  /** Below this the lips "barely moved" for the target. */
  readonly notEnoughMax: number;
  /** The weakest evidence still reported as the shape that was produced. */
  readonly producedMin: number;
}

export interface Decision extends DecisionThresholds {
  /**
   * Thresholds for one sound (keys: the drills' sounds, W / V / TH). Each sound's evidence differs: W rounding is
   * plain to see, V lip–teeth contact is not, so V can be made to say "try again" where W would judge.
   */
  readonly bySound?: Readonly<Record<string, DecisionThresholds>>;
  /**
   * Sounds no thresholds could judge right more than two times out of three in cross-validation. The app shows the
   * learner's lips next to the target shape but gives no verdict, rather than asking for take after take.
   */
  readonly abstain?: readonly string[];
}

/** Multinomial logistic regression over standardised features. Produced by `eval/train.ts`. */
export interface SoftmaxModel {
  readonly version: number;
  readonly source: string;
  readonly classes: readonly ArticulationClass[];
  readonly features: readonly string[];
  readonly mean: readonly number[];
  readonly std: readonly number[];
  readonly weights: ReadonlyArray<readonly number[]>;
  readonly bias: readonly number[];
  /** Absent in hand-set models: the app's defaults apply. */
  readonly decision?: Decision;
}

const EMPTY: ClassProbabilities = Object.freeze({ round: 0, lipTeeth: 0, dental: 0, spread: 0, closed: 0, other: 0 });

function isFiniteArray(value: unknown, length: number): value is number[] {
  return Array.isArray(value) && value.length === length && value.every((v) => typeof v === 'number' && Number.isFinite(v));
}

function fail(reason: string): never {
  throw new Error(`invalid lip model: ${reason}`);
}

const isProbability = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function validateThresholds(raw: unknown): DecisionThresholds {
  if (!isRecord(raw)) fail('decision thresholds must be an object');
  const { okMin, errorMin, notEnoughMax, producedMin } = raw;
  if (!isProbability(okMin) || !isProbability(errorMin) || !isProbability(notEnoughMax) || !isProbability(producedMin)) {
    fail('decision thresholds must be numbers in [0, 1]');
  }
  if (notEnoughMax > okMin) fail('decision: notEnoughMax must not exceed okMin');
  return { okMin, errorMin, notEnoughMax, producedMin };
}

function validateBySound(raw: unknown): Decision['bySound'] {
  if (raw === undefined) return undefined;
  if (!isRecord(raw)) fail('decision.bySound must be an object');
  return Object.fromEntries(Object.entries(raw).map(([sound, t]) => [sound, validateThresholds(t)]));
}

function validateAbstain(raw: unknown): Decision['abstain'] {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw) || !raw.every((s) => typeof s === 'string')) fail('decision.abstain must be a list of sounds');
  return [...raw];
}

function validateDecision(raw: unknown): Decision | undefined {
  if (raw === undefined) return undefined;
  const shared = validateThresholds(raw);
  const { bySound, abstain } = raw as Record<string, unknown>;
  const sounds = validateBySound(bySound);
  const unjudged = validateAbstain(abstain);
  return { ...shared, ...(sounds ? { bySound: sounds } : {}), ...(unjudged ? { abstain: unjudged } : {}) };
}

/** Parses untrusted JSON into a model, checking every shape the classifier relies on. */
export function validateModel(raw: unknown): SoftmaxModel {
  if (typeof raw !== 'object' || raw === null) fail('not an object');
  const m = raw as Record<string, unknown>;
  const classes = m.classes;
  if (!Array.isArray(classes) || classes.length < 2) fail('needs at least two classes');
  if (!classes.every((c) => (ARTICULATION_CLASSES as readonly unknown[]).includes(c))) fail('unknown class');
  if (new Set(classes).size !== classes.length) fail('duplicate class');
  const features = m.features;
  const sameFeatures =
    Array.isArray(features) && features.length === FEATURE_NAMES.length && features.every((f, i) => f === FEATURE_NAMES[i]);
  if (!sameFeatures) fail('feature list does not match FEATURE_NAMES');
  const F = FEATURE_NAMES.length;
  if (!isFiniteArray(m.mean, F)) fail('mean');
  if (!isFiniteArray(m.std, F) || !(m.std as number[]).every((s) => s > 0)) fail('std must be positive');
  const weights = m.weights;
  if (!Array.isArray(weights) || weights.length !== classes.length || !weights.every((row) => isFiniteArray(row, F))) {
    fail('weights must be classes × features');
  }
  if (!isFiniteArray(m.bias, classes.length)) fail('bias');
  const decision = validateDecision(m.decision);
  return {
    version: typeof m.version === 'number' ? m.version : 1,
    source: typeof m.source === 'string' ? m.source : 'unknown',
    classes: classes as ArticulationClass[],
    features: features as string[],
    mean: m.mean as number[],
    std: m.std as number[],
    weights: weights as number[][],
    bias: m.bias as number[],
    ...(decision ? { decision } : {}),
  };
}

function softmax(logits: readonly number[]): number[] {
  const max = Math.max(...logits);
  const exps = logits.map((l) => Math.exp(l - max));
  const total = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / total);
}

/** Probability of each articulation class for one frame's feature vector. */
export function classify(vector: readonly number[], model: SoftmaxModel): ClassProbabilities {
  if (vector.length !== model.mean.length) {
    throw new Error(`feature vector length ${vector.length} ≠ model length ${model.mean.length}`);
  }
  const z = vector.map((x, i) => (x - (model.mean[i] ?? 0)) / (model.std[i] ?? 1));
  const logits = model.weights.map((row, c) => row.reduce((sum, w, i) => sum + w * (z[i] ?? 0), model.bias[c] ?? 0));
  const probs = softmax(logits);
  const entries = model.classes.map((cls, c) => [cls, probs[c] ?? 0] as const);
  return { ...EMPTY, ...Object.fromEntries(entries) };
}

export function topClass(p: ClassProbabilities): ArticulationClass {
  return ARTICULATION_CLASSES.reduce((best, cls) => (p[cls] > p[best] ? cls : best), ARTICULATION_CLASSES[0] ?? 'other');
}
