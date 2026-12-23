/** Control points of a cubic-bezier curve, as in CSS. */
export type Ease = readonly [number, number, number, number];

export interface Step {
  readonly to: readonly number[];
  readonly ms: number;
  /** Slow at both ends unless said otherwise. */
  readonly ease?: Ease;
}

export const SMOOTH: Ease = [0.42, 0, 0.58, 1];

export const css = (ease: Ease): string => `cubic-bezier(${ease.map((v) => Math.round(v * 1e5) / 1e5).join(', ')})`;

/** One coordinate of the curve at `t`, between the fixed ends 0 and 1. */
const curve = (p: number, q: number, t: number): number => 3 * (1 - t) ** 2 * t * p + 3 * (1 - t) * t * t * q + t ** 3;

/** What the browser makes of the share `x` of the time: the same curve, computed here. */
export function bend([x1, y1, x2, y2]: Ease, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let [low, high] = [0, 1];
  for (let i = 0; i < 40; i += 1) {
    const middle = (low + high) / 2;
    if (curve(x1, x2, middle) < x) low = middle;
    else high = middle;
  }
  return curve(y1, y2, (low + high) / 2);
}

/** Where a part is `ms` after it has set out from `from`. The page is never asked: that would make it lay itself out again. */
export function valueAt(from: readonly number[], steps: readonly Step[], ms: number): readonly number[] {
  let [start, left] = [from, ms];
  for (const { to, ms: length, ease = SMOOTH } of steps) {
    if (left < length) {
      const share = bend(ease, left / length);
      return start.map((v, i) => v + ((to[i] ?? v) - v) * share);
    }
    [start, left] = [to, left - length];
  }
  return start;
}
