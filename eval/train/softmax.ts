/**
 * Multinomial logistic regression (softmax) with L2, trained by full-batch Adam on weighted cross-entropy.
 * Small on purpose: 21 features × 6 classes, so the shipped model is a few hundred numbers the app evaluates per frame.
 */

export interface Standardizer {
  readonly mean: readonly number[];
  readonly std: readonly number[];
}

export interface LinearSoftmax {
  readonly weights: readonly (readonly number[])[];
  readonly bias: readonly number[];
}

export interface FitOptions {
  readonly l2: number;
  readonly epochs: number;
  readonly learningRate: number;
  /** One weight per sample (e.g. to balance classes). Defaults to 1. */
  readonly sampleWeights?: readonly number[];
}

const MIN_STD = 1e-9;

export function fitStandardizer(X: readonly (readonly number[])[]): Standardizer {
  const n = X.length;
  const f = X[0]?.length ?? 0;
  const mean = Array.from({ length: f }, (_, j) => X.reduce((s, row) => s + (row[j] ?? 0), 0) / Math.max(n, 1));
  const std = mean.map((m, j) => {
    const sd = Math.sqrt(X.reduce((s, row) => s + ((row[j] ?? 0) - m) ** 2, 0) / Math.max(n, 1));
    return sd > MIN_STD ? sd : 1;
  });
  return { mean, std };
}

export function standardize(x: readonly number[], s: Standardizer): number[] {
  return x.map((v, j) => (v - (s.mean[j] ?? 0)) / (s.std[j] ?? 1));
}

/** Per-sample weights (n / (k · n_class))^power: power 1 fully balances the classes, 0 leaves them as they are. */
export function balancedWeights(y: readonly number[], classCount: number, power: number): number[] {
  const counts = new Array<number>(classCount).fill(0);
  for (const c of y) counts[c] = (counts[c] ?? 0) + 1;
  const raw = y.map((c) => (y.length / (classCount * Math.max(counts[c] ?? 0, 1))) ** power);
  const mean = raw.reduce((a, b) => a + b, 0) / Math.max(raw.length, 1);
  return raw.map((w) => w / mean);
}

export function predictProba(z: readonly number[], model: LinearSoftmax): number[] {
  const logits = model.weights.map((row, c) => row.reduce((s, w, j) => s + w * (z[j] ?? 0), model.bias[c] ?? 0));
  const max = Math.max(...logits);
  const exps = logits.map((l) => Math.exp(l - max));
  const total = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / total);
}

const ADAM = { beta1: 0.9, beta2: 0.999, eps: 1e-8 } as const;

/**
 * Fits standardised inputs `Z` to labels `y` (0..classCount-1).
 * Parameters live in one flat array, row c = [w_c0 … w_c(F-1), b_c]; the numeric kernel uses typed arrays
 * (hence the non-null assertions: every index is in range by construction).
 */
export function fitSoftmax(
  Z: readonly (readonly number[])[],
  y: readonly number[],
  classCount: number,
  options: FitOptions,
): LinearSoftmax {
  const n = Z.length;
  if (n === 0 || y.length !== n) throw new Error('no training samples (or labels do not match samples)');
  const f = Z[0]?.length ?? 0;
  const k = classCount;
  const stride = f + 1;
  const X = Float64Array.from(Z.flat());
  const Y = Int32Array.from(y);
  const sw = Float64Array.from(options.sampleWeights ?? new Array<number>(n).fill(1));
  const totalWeight = sw.reduce((a, b) => a + b, 0);
  const theta = new Float64Array(k * stride);
  const m = new Float64Array(theta.length);
  const v = new Float64Array(theta.length);
  const grad = new Float64Array(theta.length);
  const p = new Float64Array(k);

  for (let epoch = 1; epoch <= options.epochs; epoch += 1) {
    grad.fill(0);
    for (let i = 0; i < n; i += 1) {
      const row = i * f;
      let max = -Infinity;
      for (let c = 0; c < k; c += 1) {
        const base = c * stride;
        let s = theta[base + f]!;
        for (let j = 0; j < f; j += 1) s += theta[base + j]! * X[row + j]!;
        p[c] = s;
        if (s > max) max = s;
      }
      let sum = 0;
      for (let c = 0; c < k; c += 1) {
        p[c] = Math.exp(p[c]! - max);
        sum += p[c]!;
      }
      const weight = sw[i]! / totalWeight;
      for (let c = 0; c < k; c += 1) {
        const g = weight * (p[c]! / sum - (Y[i] === c ? 1 : 0));
        const base = c * stride;
        for (let j = 0; j < f; j += 1) grad[base + j] = grad[base + j]! + g * X[row + j]!;
        grad[base + f] = grad[base + f]! + g;
      }
    }
    const c1 = 1 - ADAM.beta1 ** epoch;
    const c2 = 1 - ADAM.beta2 ** epoch;
    for (let q = 0; q < theta.length; q += 1) {
      const isBias = q % stride === f;
      const g = grad[q]! + (isBias ? 0 : options.l2 * theta[q]!);
      m[q] = ADAM.beta1 * m[q]! + (1 - ADAM.beta1) * g;
      v[q] = ADAM.beta2 * v[q]! + (1 - ADAM.beta2) * g * g;
      theta[q] = theta[q]! - (options.learningRate * (m[q]! / c1)) / (Math.sqrt(v[q]! / c2) + ADAM.eps);
    }
  }

  const weights = Array.from({ length: k }, (_, c) => Array.from(theta.subarray(c * stride, c * stride + f)));
  const bias = Array.from({ length: k }, (_, c) => theta[c * stride + f]!);
  return { weights, bias };
}
