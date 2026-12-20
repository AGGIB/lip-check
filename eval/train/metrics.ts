export type Matrix = readonly (readonly number[])[];

/** Rows: actual class; columns: predicted class. */
export function confusionMatrix(actual: readonly number[], predicted: readonly number[], classCount: number): number[][] {
  if (actual.length !== predicted.length) throw new Error('actual and predicted must have the same length');
  const m = Array.from({ length: classCount }, () => new Array<number>(classCount).fill(0));
  actual.forEach((a, i) => {
    const p = predicted[i] ?? 0;
    const row = m[a];
    if (row) row[p] = (row[p] ?? 0) + 1;
  });
  return m;
}

export interface ClassReport {
  readonly precision: number[];
  readonly recall: number[];
  readonly support: number[];
}

export function perClass(cm: Matrix): ClassReport {
  const k = cm.length;
  const support = cm.map((row) => row.reduce((a, b) => a + b, 0));
  const predicted = Array.from({ length: k }, (_, j) => cm.reduce((s, row) => s + (row[j] ?? 0), 0));
  const diag = (i: number): number => cm[i]?.[i] ?? 0;
  return {
    precision: predicted.map((p, i) => (p > 0 ? diag(i) / p : 0)),
    recall: support.map((s, i) => (s > 0 ? diag(i) / s : 0)),
    support,
  };
}

/** Mean recall over the classes that occur: plain accuracy would reward predicting the big "other" class. */
export function balancedAccuracy(cm: Matrix): number {
  const { recall, support } = perClass(cm);
  const present = recall.filter((_, i) => (support[i] ?? 0) > 0);
  return present.length === 0 ? 0 : present.reduce((a, b) => a + b, 0) / present.length;
}
