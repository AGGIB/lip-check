import { FEATURE_NAMES } from './baseline';
import { ARTICULATION_CLASSES, type ArticulationClass, type ClassProbabilities } from './types';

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
}

const EMPTY: ClassProbabilities = Object.freeze({ round: 0, lipTeeth: 0, dental: 0, spread: 0, closed: 0, other: 0 });

function isFiniteArray(value: unknown, length: number): value is number[] {
  return Array.isArray(value) && value.length === length && value.every((v) => typeof v === 'number' && Number.isFinite(v));
}

function fail(reason: string): never {
  throw new Error(`invalid lip model: ${reason}`);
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
  return {
    version: typeof m.version === 'number' ? m.version : 1,
    source: typeof m.source === 'string' ? m.source : 'unknown',
    classes: classes as ArticulationClass[],
    features: features as string[],
    mean: m.mean as number[],
    std: m.std as number[],
    weights: weights as number[][],
    bias: m.bias as number[],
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
