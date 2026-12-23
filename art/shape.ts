/** One filled or stroked path. The same data is drawn as SVG on the stage and on canvas for the card. */
export interface Shape {
  readonly d: string;
  readonly fill?: string;
  readonly stroke?: string;
  readonly width?: number;
  readonly opacity?: number;
}

export interface Drawing {
  /** x, y, width, height */
  readonly box: readonly [number, number, number, number];
  readonly shapes: readonly Shape[];
}

export const fill = (d: string, color: string, opacity?: number): Shape => ({ d, fill: color, ...(opacity === undefined ? {} : { opacity }) });
export const line = (d: string, color: string, width: number, opacity?: number): Shape => ({ d, stroke: color, width, ...(opacity === undefined ? {} : { opacity }) });

const n = (v: number): string => String(Math.round(v * 100) / 100);

/** An ellipse as a path, turned by `deg`. */
export function oval(cx: number, cy: number, rx: number, ry: number, deg = 0): string {
  const a = (deg * Math.PI) / 180;
  const [dx, dy] = [rx * Math.cos(a), rx * Math.sin(a)];
  const arc = `A${n(rx)} ${n(ry)} ${n(deg)} 1 1`;
  return `M${n(cx - dx)} ${n(cy - dy)}${arc} ${n(cx + dx)} ${n(cy + dy)}${arc} ${n(cx - dx)} ${n(cy - dy)}Z`;
}

export const dot = (cx: number, cy: number, r: number): string => oval(cx, cy, r, r);

export function box(x: number, y: number, w: number, h: number, r: number): string {
  return `M${n(x + r)} ${n(y)}h${n(w - 2 * r)}q${n(r)} 0 ${n(r)} ${n(r)}v${n(h - 2 * r)}q0 ${n(r)} ${n(-r)} ${n(r)}h${n(2 * r - w)}q${n(-r)} 0 ${n(-r)} ${n(-r)}v${n(2 * r - h)}q0 ${n(-r)} ${n(r)} ${n(-r)}Z`;
}

/** A leaf from its stem to its tip. */
export function leaf(x: number, y: number, length: number, deg: number, plump = 0.42): string {
  const a = (deg * Math.PI) / 180;
  const at = (along: number, side: number): string => {
    const [u, v] = [along * length, side * length * plump];
    return `${n(x + u * Math.cos(a) - v * Math.sin(a))} ${n(y + u * Math.sin(a) + v * Math.cos(a))}`;
  };
  return `M${n(x)} ${n(y)}C${at(0.25, -0.75)} ${at(0.75, -0.65)} ${at(1, 0)}C${at(0.75, 0.65)} ${at(0.25, 0.75)} ${n(x)} ${n(y)}Z`;
}

/** A falling drop; x and y are the middle of its round end. */
export const drop = (x: number, y: number, r: number): string =>
  `M${n(x)} ${n(y - r * 1.9)}C${n(x + r * 0.5)} ${n(y - r)} ${n(x + r)} ${n(y - r * 0.5)} ${n(x + r)} ${n(y)}A${n(r)} ${n(r)} 0 1 1 ${n(x - r)} ${n(y)}C${n(x - r)} ${n(y - r * 0.5)} ${n(x - r * 0.5)} ${n(y - r)} ${n(x)} ${n(y - r * 1.9)}Z`;

/** A rain cloud, 180 wide and 98 high at size 1; x and y are its upper left corner. */
export function cloud(x: number, y: number, k: number): string {
  const at = (u: number, v: number): string => `${n(x + k * u)} ${n(y + k * v)}`;
  const bump = (r: number, u: number, v: number): string => `A${n(k * r)} ${n(k * r)} 0 0 1 ${at(u, v)}`;
  return `M${at(34, 98)}${bump(29, 20, 46)}${bump(33, 62, 20)}${bump(38, 126, 26)}${bump(28, 160, 58)}${bump(21, 152, 98)}Z`;
}

/** Draws path data on a canvas, in the drawing's own units. */
export function paint(ctx: CanvasRenderingContext2D, shapes: readonly Shape[]): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const base = ctx.globalAlpha;
  shapes.forEach((s) => {
    const path = new Path2D(s.d);
    ctx.globalAlpha = base * (s.opacity ?? 1);
    if (s.fill) {
      ctx.fillStyle = s.fill;
      ctx.fill(path);
    }
    if (s.stroke) {
      ctx.strokeStyle = s.stroke;
      ctx.lineWidth = s.width ?? 1;
      ctx.stroke(path);
    }
  });
  ctx.restore();
}
