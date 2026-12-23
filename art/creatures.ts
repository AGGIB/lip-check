import { C } from './colors';
import { dot, fill, line, oval, type Shape } from './shape';

const n = (v: number): string => String(Math.round(v * 100) / 100);

interface EyeOptions {
  readonly r?: number;
  /** Where the pupil looks. */
  readonly dx?: number;
  readonly dy?: number;
}

export const eye = (x: number, y: number, { r = 16, dx = 0, dy = 0 }: EyeOptions = {}): readonly Shape[] => [
  fill(oval(x, y, r, r * 1.16), C.white),
  fill(dot(x + dx, y + dy, r * 0.48), C.ink),
  fill(dot(x + dx + r * 0.17, y + dy - r * 0.2, r * 0.17), C.white),
];

/** An upper lid over an eye of `r`, down to `y + drop`: bored, smug or sick, as the angle says. */
export function lid(x: number, y: number, r: number, drop: number, tilt: number, color: string): readonly Shape[] {
  const [w, top] = [r + 2.5, r * 1.16 + 3];
  const edge = (side: number): string => `${n(x + side * w)} ${n(y + drop + side * tilt)}`;
  return [fill(`M${edge(-1)}C${n(x - w)} ${n(y - top)} ${n(x + w)} ${n(y - top)} ${edge(1)}Z`, color), line(`M${edge(-1)}L${edge(1)}`, C.ink, 3.4)];
}

/** Lengths of the tufts, so that no two neighbours match. */
const UNEVEN = [0.75, 1.1, 0.6, 1, 0.8, 1.2, 0.65] as const;

interface Fur {
  readonly tufts: number;
  /** How far the hair stands out, in shares of the radius. */
  readonly long: number;
  /** How far each tuft leans to the next one. */
  readonly lean?: number;
}

/** Something round with hair on end. */
export function fur(cx: number, cy: number, rx: number, ry: number, { tufts, long, lean = 0.5 }: Fur): string {
  const at = (turn: number, k: number): string => {
    const a = turn * 2 * Math.PI;
    return `${n(cx + rx * k * Math.cos(a))} ${n(cy + ry * k * Math.sin(a))}`;
  };
  const tuft = (i: number): string => {
    const tall = long * UNEVEN[i % UNEVEN.length]!;
    const turn = (share: number): number => (i + share) / tufts;
    return `Q${at(turn(0.3), 1 + tall * 0.5)} ${at(turn(0.5 + lean), 1 + tall)}Q${at(turn(0.85 + lean * 0.3), 1 + tall * 0.3)} ${at(turn(1), 1)}`;
  };
  return `M${at(0, 1)}${Array.from({ length: tufts }, (_, i) => tuft(i)).join('')}Z`;
}

/** The slice of an ellipse between two uprights: a stripe that goes around something round. */
export function stripe(cx: number, cy: number, rx: number, ry: number, from: number, to: number, bulge = 6): string {
  const rise = (x: number): number => ry * Math.sqrt(Math.max(0, 1 - ((x - cx) / rx) ** 2));
  const [a, b] = [rise(from), rise(to)];
  return (
    `M${n(from)} ${n(cy - a)}A${n(rx)} ${n(ry)} 0 0 1 ${n(to)} ${n(cy - b)}Q${n(to + bulge)} ${n(cy)} ${n(to)} ${n(cy + b)}` +
    `A${n(rx)} ${n(ry)} 0 0 1 ${n(from)} ${n(cy + a)}Q${n(from + bulge)} ${n(cy)} ${n(from)} ${n(cy - a)}Z`
  );
}

/** A bee, 40 units long at size 1; `way` is -1 when it flies to the left and 1 when to the right. */
export function bee(x: number, y: number, k = 1, way: -1 | 1 = -1): readonly Shape[] {
  const at = (u: number, v: number): readonly [number, number] => [x + k * u * way, y + k * v];
  const p = (u: number, v: number): string => at(u, v).map(n).join(' ');
  return [
    fill(`M${p(-13, -4)}L${p(-23, 1)}L${p(-13, 5)}Z`, C.ink),
    fill(oval(...at(-6, -14), k * 6.5, k * 11, -28 * way), C.wing),
    fill(oval(...at(3, -15), k * 6.5, k * 11.5, 14 * way), C.wing),
    fill(oval(...at(0, 0), k * 16, k * 11.5), C.yellow),
    line(`M${p(-7, -8.5)}Q${p(-4.5, 0)} ${p(-7, 8.5)}M${p(1, -9.5)}Q${p(3.5, 0)} ${p(1, 9.5)}`, C.ink, k * 4.6),
    fill(dot(...at(9.5, -2), k * 2.7), C.ink),
  ];
}

/** A twinkle with four points. */
export const twinkle = (x: number, y: number, r: number): string => {
  const w = r * 0.16;
  return `M${n(x)} ${n(y - r)}Q${n(x + w)} ${n(y - w)} ${n(x + r)} ${n(y)}Q${n(x + w)} ${n(y + w)} ${n(x)} ${n(y + r)}Q${n(x - w)} ${n(y + w)} ${n(x - r)} ${n(y)}Q${n(x - w)} ${n(y - w)} ${n(x)} ${n(y - r)}Z`;
};
