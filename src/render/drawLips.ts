import { EYE_OUTER_LEFT, EYE_OUTER_RIGHT, INNER_LIP_RING, OUTER_LIP_RING } from '../lips/landmarks';
import type { ArticulationClass, Point } from '../lips/types';
import { smoothPath } from './lipPrint';
import { blendPoints, type Mouth } from './lipShapes';

type MapPoint = (p: Point) => Point;
const identity: MapPoint = (p) => p;

function ring(points: readonly Point[], indices: readonly number[], map: MapPoint): Point[] {
  return indices.map((i) => points[i]).filter((p): p is Point => p !== undefined).map(map);
}

/** The learner's own lips as the two outlines everything else is drawn from; null when the tracker lost them. */
export function trackedMouth(points: readonly Point[], map: MapPoint = identity): Mouth | null {
  const outer = ring(points, OUTER_LIP_RING, map);
  const inner = ring(points, INNER_LIP_RING, map);
  return outer.length === OUTER_LIP_RING.length && inner.length === INNER_LIP_RING.length ? { outer, inner } : null;
}

/** Tilt of the head on screen and the distance between the eyes: what a drawn shape needs to sit on this face. */
export function facePose(points: readonly Point[], map: MapPoint = identity): { readonly angle: number; readonly eyes: number } | null {
  const [a, b] = [points[EYE_OUTER_RIGHT], points[EYE_OUTER_LEFT]];
  if (!a || !b) return null;
  const [p, q] = [map(a), map(b)].sort((m, n) => m.x - n.x) as [Point, Point];
  return { angle: Math.atan2(q.y - p.y, q.x - p.x), eyes: Math.hypot(q.x - p.x, q.y - p.y) };
}

export interface OverlayStyle {
  readonly line: string;
  readonly lineWidth: number;
  /** Contour lines across the lips, edges included. */
  readonly lines: number;
}

export const LIVE_STYLE: OverlayStyle = { line: '#FFFAF4', lineWidth: 2, lines: 5 };

/** The same style with stroke widths scaled (device pixels, or a bigger canvas). */
export function scaleStyle(style: OverlayStyle, k: number): OverlayStyle {
  return { ...style, lineWidth: style.lineWidth * k };
}

/** The lips as contour lines, like hills on a map: they show how the lips fold, not just where they end. */
export function drawLipOverlay(ctx: CanvasRenderingContext2D, points: readonly Point[], style: OverlayStyle, map: MapPoint = identity): void {
  const mouth = trackedMouth(points, map);
  if (!mouth) return;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = style.line;
  for (let k = 0; k < style.lines; k += 1) {
    const edge = k === 0 || k === style.lines - 1;
    ctx.lineWidth = style.lineWidth * (k === style.lines - 1 ? 1.5 : 0.8);
    ctx.globalAlpha = edge ? 1 : 0.75;
    ctx.beginPath();
    smoothPath(ctx, blendPoints(mouth.inner, mouth.outer, style.lines === 1 ? 1 : k / (style.lines - 1)));
    ctx.stroke();
  }
  ctx.restore();
}

/** Outer lower-lip arc (corner → bottom centre → corner), the part that touches the teeth in f / v. */
const LOWER_OUTER = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291];

/** Marks the part of the mouth the verdict is about, so the evidence still explains itself. */
export function drawFocus(
  ctx: CanvasRenderingContext2D,
  points: readonly Point[],
  cls: ArticulationClass,
  color: string,
  map: MapPoint = identity,
  strokeScale = 1,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (cls === 'lipTeeth' || cls === 'closed') {
    ctx.lineWidth = 6 * strokeScale;
    ctx.beginPath();
    ring(points, LOWER_OUTER, map).forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
  } else if (cls === 'round' || cls === 'spread') {
    ctx.lineWidth = 5 * strokeScale;
    ctx.beginPath();
    smoothPath(ctx, ring(points, OUTER_LIP_RING, map));
    ctx.stroke();
  } else if (cls === 'dental') {
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    smoothPath(ctx, ring(points, INNER_LIP_RING, map));
    ctx.fill();
  }
  ctx.restore();
}
