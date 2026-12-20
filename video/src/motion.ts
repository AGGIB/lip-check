/** Deterministic motion helpers: every animated value in the video is a pure function of time. */

export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

/** 0 → 1 as t goes from `start` to `start + duration` (seconds). */
export const progress = (t: number, start: number, duration: number): number => clamp01((t - start) / duration);

export const easeOutExpo = (x: number): number => (x >= 1 ? 1 : 1 - 2 ** (-10 * x));
export const easeOutCubic = (x: number): number => 1 - (1 - x) ** 3;
export const easeInCubic = (x: number): number => x ** 3;
export const easeInOutCubic = (x: number): number => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
export const easeOutBack = (x: number): number => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2;
};

/** Eased 0 → 1 over a window, the building block of every entrance. */
export const enter = (t: number, start: number, duration: number, ease: (x: number) => number = easeOutExpo): number =>
  ease(progress(t, start, duration));

/** A small deterministic hash in [0, 1), for frame-locked jitter (glitches, shakes). */
export function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
