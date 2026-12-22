import type { Point } from '../lips/types';
import { blendPoints, type Mouth } from './lipShapes';

/**
 * The lip print: a mouth drawn as contour lines, like hills on a map. Lines inside the lips follow their relief; lines
 * outside spread like ripples, and each one is bent by the voice at one moment of the word. Same word, other person,
 * other print.
 */
export interface LipPrintOptions {
  readonly mouth: Mouth;
  /** Voice over time, oldest first: rows of 0–1 loudness from low to high pitch. Empty = calm rings. */
  readonly voice?: readonly (readonly number[])[];
  /** Lines across the lips themselves. */
  readonly inside: number;
  /** Ripples around the lips. */
  readonly outside: number;
  /** Distance between ripples, as a share of the mouth's half-width. */
  readonly gap: number;
  /** How much the loudest sound stretches the distance between two ripples (1 = doubles it). */
  readonly swing: number;
}

function centerOf(points: readonly Point[]): Point {
  const n = points.length || 1;
  return { x: points.reduce((a, p) => a + p.x, 0) / n, y: points.reduce((a, p) => a + p.y, 0) / n };
}

/** Loudness heard at angle `turn` (0–1 around the mouth): low pitch below, high pitch above, mirrored left and right. */
function voiceAt(row: readonly number[] | undefined, turn: number): number {
  if (!row || row.length === 0) return 0;
  const mirrored = Math.abs(((turn + 0.25) % 1) * 2 - 1);
  const at = mirrored * (row.length - 1);
  const i = Math.floor(at);
  const [a, b] = [row[i] ?? 0, row[Math.min(row.length - 1, i + 1)] ?? 0];
  return a + (b - a) * (at - i);
}

/** Points added between two outline points, so the voice can bend a ripple finely. */
const REFINE = 4;

/** Catmull–Rom subdivision of a closed outline. */
function refine(points: readonly Point[]): readonly Point[] {
  const n = points.length;
  const at = (i: number): Point => points[(i + n) % n] ?? { x: 0, y: 0 };
  return points.flatMap((_, i) =>
    Array.from({ length: REFINE }, (__, k) => {
      const t = k / REFINE;
      const spline = (a: number, b: number, c: number, d: number): number =>
        0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
      const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      return { x: spline(p0.x, p1.x, p2.x, p3.x), y: spline(p0.y, p1.y, p2.y, p3.y) };
    }),
  );
}

export interface LipPrintLines {
  readonly lips: readonly (readonly Point[])[];
  readonly ripples: readonly (readonly Point[])[];
}

export function lipPrintLines({ mouth, voice = [], inside, outside, gap, swing }: LipPrintOptions): LipPrintLines {
  const { outer, inner } = mouth;
  const center = centerOf(outer);
  const xs = outer.map((p) => p.x);
  const half = (Math.max(...xs) - Math.min(...xs)) / 2;
  const lips = Array.from({ length: inside }, (_, k) => blendPoints(inner, outer, inside === 1 ? 1 : k / (inside - 1)));

  // Ripples relax from the outline of the lips towards a circle as they travel. The voice only ever widens the gap
  // between two neighbours, so lines crowd and part like contours on a map but never cross.
  const edge = refine(outer);
  const rays = edge.map((p) => {
    const [dx, dy] = [p.x - center.x, p.y - center.y];
    const r = Math.hypot(dx, dy) || 1;
    return { r, ux: dx / r, uy: dy / r };
  });
  // The newest sound is at the lips, the oldest at the rim.
  const rowFor = (k: number): readonly number[] | undefined => voice[Math.max(0, voice.length - 1 - Math.floor((k * voice.length) / outside))];
  const ripples = Array.from({ length: outside }, (_, k) => k).reduce<{ rings: readonly (readonly Point[])[]; travel: readonly number[] }>(
    ({ rings, travel }, k) => {
      const row = rowFor(k);
      const relax = Math.min(1, ((k + 1) / Math.max(outside, 1)) ** 0.8);
      const next = travel.map((d, i) => d + gap * half * (1 + swing * voiceAt(row, i / edge.length)));
      const ring = rays.map(({ r, ux, uy }, i) => {
        const reach = r + (Math.max(half * 0.98, 0) - r) * relax * 0.85 + (next[i] ?? 0);
        return { x: center.x + ux * reach, y: center.y + uy * reach };
      });
      return { rings: [...rings, ring], travel: next };
    },
    { rings: [], travel: edge.map(() => 0) },
  ).rings;
  return { lips, ripples };
}

/** Closed smooth curve through the points (Catmull–Rom as Béziers). */
export function smoothPath(ctx: CanvasRenderingContext2D | Path2D, points: readonly Point[]): void {
  const n = points.length;
  const at = (i: number): Point => points[(i + n) % n] ?? { x: 0, y: 0 };
  ctx.moveTo(at(0).x, at(0).y);
  for (let i = 0; i < n; i += 1) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    ctx.bezierCurveTo(p1.x + (p2.x - p0.x) / 6, p1.y + (p2.y - p0.y) / 6, p2.x - (p3.x - p1.x) / 6, p2.y - (p3.y - p1.y) / 6, p2.x, p2.y);
  }
  ctx.closePath();
}

export interface LipPrintInk {
  readonly line: string;
  /** Fill of the opening between the lips. */
  readonly cavity: string;
  readonly teeth: string;
  readonly tongue: string;
  readonly width: number;
  /** Ripples fade from this… */
  readonly near: number;
  /** …to this opacity. */
  readonly far: number;
}

/** Teeth and tongue inside the opening: they are what tells a V or a TH apart, so learners must see them. */
function drawInside(ctx: CanvasRenderingContext2D, { inner, teeth = 0, tongue = 0 }: Mouth, ink: LipPrintInk): void {
  if (teeth <= 0.02 && tongue <= 0.02) return;
  const [xs, ys] = [inner.map((p) => p.x), inner.map((p) => p.y)];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const [w, h, cx] = [right - left, bottom - top, (left + right) / 2];
  ctx.save();
  ctx.beginPath();
  smoothPath(ctx, inner);
  ctx.clip();
  if (teeth > 0.02) {
    ctx.fillStyle = ink.teeth;
    ctx.fillRect(left, top, w, h * teeth);
    ctx.fillStyle = ink.cavity;
    // Gaps between six front teeth.
    for (let i = -2; i <= 2; i += 1) ctx.fillRect(cx + (i * w) / 7 - ink.width / 4, top, ink.width / 2, h * teeth);
  }
  if (tongue > 0.02) {
    ctx.fillStyle = ink.tongue;
    ctx.beginPath();
    ctx.ellipse(cx, bottom + h * 0.12, w * 0.3, h * 0.72 * tongue, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = ink.width * 0.9;
    ctx.strokeStyle = ink.cavity;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawLipPrint(ctx: CanvasRenderingContext2D, lines: LipPrintLines, ink: LipPrintInk, mouth?: Mouth): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ink.line;
  lines.ripples.forEach((ring, k) => {
    const t = lines.ripples.length < 2 ? 0 : k / (lines.ripples.length - 1);
    ctx.globalAlpha = ink.near + (ink.far - ink.near) * t;
    ctx.lineWidth = ink.width * (1 - 0.45 * t);
    ctx.beginPath();
    smoothPath(ctx, ring);
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
  lines.lips.forEach((ring, k) => {
    ctx.beginPath();
    smoothPath(ctx, ring);
    if (k === 0) {
      ctx.fillStyle = ink.cavity;
      ctx.fill();
      if (mouth) drawInside(ctx, mouth, ink);
      ctx.beginPath(); // drawInside leaves its own path behind
      smoothPath(ctx, ring);
    }
    ctx.lineWidth = ink.width * (k === lines.lips.length - 1 ? 1.9 : 1);
    ctx.stroke();
  });
  ctx.restore();
}
