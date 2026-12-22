import type { ArticulationClass, Point } from '../lips/types';

/**
 * A mouth as two closed outlines with the same number of points in the same order as the tracker's lip rings
 * (left corner → over the top → right corner → under the bottom). Units: 1 = half the width of resting lips.
 */
export interface Mouth {
  readonly outer: readonly Point[];
  readonly inner: readonly Point[];
  /** 0–1: how much of the opening the top teeth fill, and how far the tongue shows. */
  readonly teeth?: number;
  readonly tongue?: number;
}

export type MouthShape = ArticulationClass | 'rest' | 'open' | 'smile';

/** Half-width, height above and below the corner line, for the outer and the inner outline; `bow` dents the top lip. */
interface Params {
  readonly outer: readonly [width: number, up: number, down: number];
  readonly inner: readonly [width: number, up: number, down: number];
  readonly bow: number;
  /** Raises (+) or lowers (−) the corners. */
  readonly corners: number;
  readonly teeth?: number;
  readonly tongue?: number;
}

const SHAPES: Readonly<Record<MouthShape, Params>> = {
  rest: { outer: [1, 0.36, 0.44], inner: [0.86, 0.02, 0.02], bow: 0.2, corners: 0 },
  other: { outer: [1, 0.36, 0.44], inner: [0.86, 0.02, 0.02], bow: 0.2, corners: 0 },
  closed: { outer: [0.98, 0.25, 0.3], inner: [0.9, 0.004, 0.004], bow: 0.12, corners: 0.02 },
  round: { outer: [0.62, 0.55, 0.6], inner: [0.24, 0.2, 0.22], bow: 0.06, corners: 0 },
  open: { outer: [0.94, 0.52, 0.86], inner: [0.74, 0.2, 0.52], bow: 0.16, corners: 0 },
  lipTeeth: { outer: [1.02, 0.46, 0.3], inner: [0.8, 0.2, 0.03], bow: 0.18, corners: 0.03, teeth: 1 },
  dental: { outer: [1, 0.44, 0.56], inner: [0.8, 0.14, 0.24], bow: 0.18, corners: 0, teeth: 0.42, tongue: 1 },
  spread: { outer: [1.18, 0.34, 0.4], inner: [1, 0.08, 0.12], bow: 0.16, corners: 0.1, teeth: 1 },
  smile: { outer: [1.24, 0.3, 0.5], inner: [1.06, 0.05, 0.22], bow: 0.14, corners: 0.2, teeth: 0.55 },
};

/** Points per half outline, corners included; matches the 20-point rings of the face tracker. */
const HALF = 10;

function outline([width, up, down]: readonly [number, number, number], bow: number, corners: number): readonly Point[] {
  return Array.from({ length: HALF * 2 }, (_, i) => {
    const angle = Math.PI - (i / HALF) * Math.PI;
    const x = Math.cos(angle);
    const s = Math.sin(angle);
    const lift = -corners * x * x;
    if (s >= 0) return { x: x * width, y: -up * s ** 1.05 * (1 - bow * Math.exp(-((x / 0.2) ** 2))) + lift };
    return { x: x * width, y: down * (-s) ** 0.9 + lift };
  });
}

export function mouthShape(shape: MouthShape): Mouth {
  const { outer, inner, bow, corners, teeth = 0, tongue = 0 } = SHAPES[shape];
  return { outer: outline(outer, bow, corners), inner: outline(inner, bow * 0.5, corners), teeth, tongue };
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

export function blendPoints(a: readonly Point[], b: readonly Point[], t: number): readonly Point[] {
  return a.map((p, i) => ({ x: mix(p.x, b[i]?.x ?? p.x, t), y: mix(p.y, b[i]?.y ?? p.y, t) }));
}

export function blendMouths(a: Mouth, b: Mouth, t: number): Mouth {
  return {
    outer: blendPoints(a.outer, b.outer, t),
    inner: blendPoints(a.inner, b.inner, t),
    teeth: mix(a.teeth ?? 0, b.teeth ?? 0, t),
    tongue: mix(a.tongue ?? 0, b.tongue ?? 0, t),
  };
}

/** Places a unit mouth on screen: `scale` pixels per half-width, turned by `angle`. */
export function placeMouth(mouth: Mouth, cx: number, cy: number, scale: number, angle = 0): Mouth {
  const [c, s] = [Math.cos(angle) * scale, Math.sin(angle) * scale];
  const map = (p: Point): Point => ({ x: cx + p.x * c - p.y * s, y: cy + p.x * s + p.y * c });
  return { ...mouth, outer: mouth.outer.map(map), inner: mouth.inner.map(map) };
}
