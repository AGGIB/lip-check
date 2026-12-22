import { FEATURE_NAMES } from '../../src/lips/baseline';
import { TEST_DRILLS } from '../../src/drills/drills';
import { classify, topClass, validateModel, type Decision, type DecisionThresholds, type SoftmaxModel } from '../../src/lips/classifier';
import { ARTICULATION_CLASSES, type ArticulationClass } from '../../src/lips/types';
import { netVerdictScore, runCase, summarize, type CaseResult } from './drillCases';
import type { ClipData } from './gridData';
import { confusionMatrix } from './metrics';
import { balancedWeights, fitSoftmax, fitStandardizer, standardize } from './softmax';

export interface Config {
  readonly l2: number;
  /** Class balancing strength: 0 = natural frequencies, 1 = every class weighs the same. */
  readonly power: number;
}

export const TRAINING = { epochs: 300, learningRate: 0.05, lateOnsetMs: 80 } as const;

const CLASS_INDEX = new Map<ArticulationClass, number>(ARTICULATION_CLASSES.map((c, i) => [c, i]));

export interface Samples {
  readonly X: number[][];
  readonly y: number[];
}

export function samplesOf(clips: readonly ClipData[]): Samples {
  const X: number[][] = [];
  const y: number[] = [];
  for (const clip of clips) {
    clip.labels.forEach((label, i) => {
      const v = clip.vectors[i];
      const c = label === null ? undefined : CLASS_INDEX.get(label);
      if (v && c !== undefined) {
        X.push([...v]);
        y.push(c);
      }
    });
  }
  return { X, y };
}

const round6 = (v: number): number => Math.round(v * 1e6) / 1e6;

/** Trains on the labelled frames of `clips` and returns a model in the app's own format (validated). */
export function trainModel(clips: readonly ClipData[], config: Config, source: string): SoftmaxModel {
  const { X, y } = samplesOf(clips);
  const scaler = fitStandardizer(X);
  const Z = X.map((x) => standardize(x, scaler));
  const fit = fitSoftmax(Z, y, ARTICULATION_CLASSES.length, {
    l2: config.l2,
    epochs: TRAINING.epochs,
    learningRate: TRAINING.learningRate,
    sampleWeights: balancedWeights(y, ARTICULATION_CLASSES.length, config.power),
  });
  return validateModel({
    version: 2,
    source,
    classes: ARTICULATION_CLASSES,
    features: FEATURE_NAMES,
    mean: scaler.mean.map(round6),
    std: scaler.std.map(round6),
    weights: fit.weights.map((row) => row.map(round6)),
    bias: fit.bias.map(round6),
  });
}

export interface Evaluation {
  /** Frame level: rows actual, columns predicted (ARTICULATION_CLASSES order). */
  readonly confusion: number[][];
  /** Decision level, cases that look like an isolated word. */
  readonly clean: CaseResult[];
  /** Decision level, cases where the previous word already shows a watched shape. */
  readonly contaminated: CaseResult[];
  /** The clean cases again, with the onset detected 80 ms late (quiet /θ/, /f/ before the vowel). */
  readonly lateOnset: CaseResult[];
}

export function evaluate(model: SoftmaxModel, clips: readonly ClipData[]): Evaluation {
  const { X, y: actual } = samplesOf(clips);
  const predicted = X.map((x) => CLASS_INDEX.get(topClass(classify(x, model))) ?? 0);
  const clean: CaseResult[] = [];
  const contaminated: CaseResult[] = [];
  const lateOnset: CaseResult[] = [];
  for (const clip of clips) {
    for (const c of clip.cases) {
      const result = { speaker: clip.speaker, drillId: c.drillId, expect: c.expect, outcome: runCase(clip.take, c, model) };
      (c.contaminated ? contaminated : clean).push(result);
      if (!c.contaminated) {
        lateOnset.push({ ...result, outcome: runCase(clip.take, c, model, TRAINING.lateOnsetMs) });
      }
    }
  }
  return { confusion: confusionMatrix(actual, predicted, ARTICULATION_CLASSES.length), clean, contaminated, lateOnset };
}

export function mergeEvaluations(parts: readonly Evaluation[]): Evaluation {
  const k = ARTICULATION_CLASSES.length;
  const confusion = Array.from({ length: k }, (_, r) =>
    Array.from({ length: k }, (_, c) => parts.reduce((s, p) => s + (p.confusion[r]?.[c] ?? 0), 0)),
  );
  return {
    confusion,
    clean: parts.flatMap((p) => p.clean),
    contaminated: parts.flatMap((p) => p.contaminated),
    lateOnset: parts.flatMap((p) => p.lateOnset),
  };
}

export interface FoldModel {
  readonly model: SoftmaxModel;
  /** The fold's own speakers, which its model never saw. */
  readonly test: readonly ClipData[];
}

/** Speaker-grouped cross-validation: each fold's speakers are never seen while training that fold's model. */
export function foldModels(clips: readonly ClipData[], folds: readonly (readonly string[])[], config: Config): FoldModel[] {
  return folds.map((held) => ({
    model: trainModel(
      clips.filter((c) => !held.includes(c.speaker)),
      config,
      'cv',
    ),
    test: clips.filter((c) => held.includes(c.speaker)),
  }));
}

export const withDecision = (model: SoftmaxModel, decision: Decision): SoftmaxModel => ({ ...model, decision });

const strictness = (t: DecisionThresholds): number => t.okMin + t.errorMin - t.notEnoughMax;

/**
 * Candidate verdict thresholds, strictest first: when two do equally well, the one that says "try again" more often
 * wins. Each model's probabilities sit on their own scale, so they are chosen per model.
 * `notEnoughMax` 0 turns the "lips barely moved" verdict off.
 */
export const DECISION_GRID: readonly DecisionThresholds[] = [0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8]
  .flatMap((okMin) =>
    [0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7].flatMap((errorMin) =>
      [0, 0.1].map((notEnoughMax) => ({ okMin, errorMin, notEnoughMax, producedMin: 0.25 })),
    ),
  )
  .sort((a, b) => strictness(b) - strictness(a));

/** Verdicts on the clean cases only: all that threshold tuning needs, without classifying every frame again. */
export function verdictCases(model: SoftmaxModel, clips: readonly ClipData[]): CaseResult[] {
  return clips.flatMap((clip) =>
    clip.cases
      .filter((c) => !c.contaminated)
      .map((c) => ({ speaker: clip.speaker, drillId: c.drillId, expect: c.expect, outcome: runCase(clip.take, c, model) })),
  );
}

export interface TunedDecision {
  readonly decision: Decision;
  /** Cross-validated evaluation with these thresholds. */
  readonly evaluation: Evaluation;
}

/** The highest-scoring item; on a tie, the earliest. */
function best<T>(items: readonly T[], score: (item: T) => number): T {
  const top = items.reduce<T | null>((a, b) => (a === null || score(b) > score(a) ? b : a), null);
  if (top === null) throw new Error('nothing to choose from');
  return top;
}

/**
 * Picks verdict thresholds for each sound, on the best cross-validated net verdict score of that sound's drills
 * (fold models, unseen speakers). A drill's verdicts depend only on its own thresholds, so sounds are tuned
 * independently; the shared thresholds, best over all drills, are the fallback for any other sound. A sound whose
 * best thresholds still score no better than judging nothing (net ≤ 0: right no more than two times out of three)
 * goes in `abstain`, and the app gives it no verdict.
 */
export function tuneDecision(folds: readonly FoldModel[], grid: readonly DecisionThresholds[] = DECISION_GRID): TunedDecision {
  const tried = grid.map((thresholds) => ({
    thresholds,
    clean: folds.flatMap((f) => verdictCases(withDecision(f.model, thresholds), f.test)),
  }));
  const netOf = (results: readonly CaseResult[]): number => netVerdictScore(summarize(results));
  const sounds = [...new Set(TEST_DRILLS.en.map((d) => d.sound))];
  const perSound = sounds.map((sound) => {
    const ids = new Set(TEST_DRILLS.en.filter((d) => d.sound === sound).map((d) => d.id));
    const netForSound = (t: (typeof tried)[number]): number => netOf(t.clean.filter((r) => ids.has(r.drillId)));
    const top = best(tried, netForSound);
    return { sound, thresholds: top.thresholds, judged: netForSound(top) > 0 };
  });
  const bySound = Object.fromEntries(perSound.map((s) => [s.sound, s.thresholds]));
  const abstain = perSound.filter((s) => !s.judged).map((s) => s.sound);
  const decision: Decision = {
    ...best(tried, (t) => netOf(t.clean)).thresholds,
    bySound,
    ...(abstain.length > 0 ? { abstain } : {}),
  };
  return { decision, evaluation: mergeEvaluations(folds.map((f) => evaluate(withDecision(f.model, decision), f.test))) };
}
