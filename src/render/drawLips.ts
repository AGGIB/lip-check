import { INNER_LIP_RING, OUTER_LIP_RING } from '../lips/landmarks';
import type { ArticulationClass, Point } from '../lips/types';

export interface OverlayStyle {
  readonly stroke: string;
  readonly inner: string;
  readonly dot: string;
  readonly lineWidth: number;
  readonly dotRadius: number;
}

export const LIVE_STYLE: OverlayStyle = {
  stroke: '#FF6A13',
  inner: 'rgba(255, 250, 244, 0.75)',
  dot: '#FFFAF4',
  lineWidth: 3,
  dotRadius: 2.6,
};

/** The same style with stroke widths and dots scaled (device pixels, or a bigger canvas). */
export function scaleStyle(style: OverlayStyle, k: number): OverlayStyle {
  return { ...style, lineWidth: style.lineWidth * k, dotRadius: style.dotRadius * k };
}

type MapPoint = (p: Point) => Point;
const identity: MapPoint = (p) => p;

function ring(points: readonly Point[], indices: readonly number[], map: MapPoint): Point[] {
  return indices.map((i) => points[i]).filter((p): p is Point => p !== undefined).map(map);
}

function tracePath(ctx: CanvasRenderingContext2D, pts: readonly Point[]): void {
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
}

/** Outer + inner lip contours with landmark dots — the "AI is reading your lips" look. */
export function drawLipOverlay(ctx: CanvasRenderingContext2D, points: readonly Point[], style: OverlayStyle, map: MapPoint = identity): void {
  const outer = ring(points, OUTER_LIP_RING, map);
  const inner = ring(points, INNER_LIP_RING, map);
  if (outer.length < 3) return;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineWidth = style.lineWidth;
  ctx.strokeStyle = style.stroke;
  tracePath(ctx, outer);
  ctx.stroke();
  ctx.lineWidth = style.lineWidth * 0.6;
  ctx.strokeStyle = style.inner;
  tracePath(ctx, inner);
  ctx.stroke();
  ctx.fillStyle = style.dot;
  for (const p of outer) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, style.dotRadius, 0, Math.PI * 2);
    ctx.fill();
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
    const arc = ring(points, LOWER_OUTER, map);
    ctx.lineWidth = 5 * strokeScale;
    ctx.beginPath();
    arc.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
  } else if (cls === 'round' || cls === 'spread') {
    ctx.lineWidth = 4 * strokeScale;
    tracePath(ctx, ring(points, OUTER_LIP_RING, map));
    ctx.stroke();
  } else if (cls === 'dental') {
    ctx.globalAlpha = 0.35;
    tracePath(ctx, ring(points, INNER_LIP_RING, map));
    ctx.fill();
  }
  ctx.restore();
}
