/** Time curves. Every pose, camera and prop is a pure function of the moment, so a frame can be drawn in any order. */
export const clamp = (x: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, x));
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
/** 0 before a, 1 after b, straight in between. */
export const ramp = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));

export type Ease = (k: number) => number;
export const smooth: Ease = (k) => k * k * (3 - 2 * k);
export const inQuad: Ease = (k) => k * k;
export const inCubic: Ease = (k) => k * k * k;
export const outCubic: Ease = (k) => 1 - (1 - k) ** 3;
export const outExpo: Ease = (k) => (k >= 1 ? 1 : 1 - 2 ** (-10 * k));
export const inOutCubic: Ease = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
/** Overshoots and settles, like a sticker slapped on. */
export const outBack: Ease = (k) => 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2;
export const outElastic: Ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : 2 ** (-10 * k) * Math.sin((k * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1);

/** 0 to 1 between two moments, or two places, along a curve. */
export const go = (t: number, a: number, b: number, ease: Ease = smooth): number => ease(ramp(t, a, b));

/** What is left of a blow after `age` seconds: swings around zero and dies away. */
export const ring = (age: number, perSecond: number, fade: number): number => (age < 0 ? 0 : Math.exp(-age / fade) * Math.cos(age * perSecond * 2 * Math.PI));
/** The same, starting from rest. */
export const sway = (age: number, perSecond: number, fade: number): number => (age < 0 ? 0 : Math.exp(-age / fade) * Math.sin(age * perSecond * 2 * Math.PI));

export type Key<T> = readonly [at: number, value: T, ease?: Ease];

/** A value that walks from key to key; the curve of a key is the way that leads to it. */
export function track(t: number, keys: readonly Key<number>[]): number {
  const first = keys[0]!;
  if (t <= first[0]) return first[1];
  for (let i = 1; i < keys.length; i += 1) {
    const [at, value, ease = smooth] = keys[i]!;
    const [before, from] = keys[i - 1]!;
    if (t < at) return lerp(from, value, ease((t - before) / (at - before)));
  }
  return keys[keys.length - 1]![1];
}

export type Triple = readonly [number, number, number];
export const track3 = (t: number, keys: readonly Key<Triple>[]): Triple =>
  [0, 1, 2].map((i) => track(t, keys.map(([at, value, ease]) => [at, value[i]!, ease] as const))) as unknown as Triple;

/** A path without corners through its keys: speed passes smoothly from one stretch to the next. */
export function glide(t: number, keys: readonly (readonly [at: number, value: number])[]): number {
  const last = keys.length - 1;
  if (t <= keys[0]![0]) return keys[0]![1];
  if (t >= keys[last]![0]) return keys[last]![1];
  const i = keys.findIndex(([at], n) => t >= at && t < keys[n + 1]![0]);
  const slope = (n: number): number => {
    const [a, b] = [keys[Math.max(0, n - 1)]!, keys[Math.min(last, n + 1)]!];
    return (b[1] - a[1]) / (b[0] - a[0]);
  };
  const [[t0, v0], [t1, v1]] = [keys[i]!, keys[i + 1]!];
  const [h, k] = [t1 - t0, (t - t0) / (t1 - t0)];
  return (2 * k ** 3 - 3 * k ** 2 + 1) * v0 + (k ** 3 - 2 * k ** 2 + k) * h * slope(i) + (3 * k ** 2 - 2 * k ** 3) * v1 + (k ** 3 - k ** 2) * h * slope(i + 1);
}

/** Smooth wandering between -1 and 1, for hands that hold a camera. */
export const drift = (t: number, seed: number): number => 0.5 * Math.sin(t * 1.1 + seed * 5.3) + 0.3 * Math.sin(t * 2.3 + seed * 9.1) + 0.2 * Math.sin(t * 4.1 + seed * 2.7);
