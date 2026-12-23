import { Color, Group, type Mesh, type MeshPhysicalMaterial } from 'three';
import { clay, geometryOf, paint, solidMesh } from '../engine/clay';
import { brick, drum, melt, placed, ring, solid, type Sdf } from '../engine/sdf';
import type { BufferGeometry } from 'three';

/** Puffed-up letters of the brand's own typeface: the drawing of a glyph becomes a distance field, the field a balloon. */
const FONT = '900 200px "Unbounded Variable", "Unbounded", sans-serif';
const PIXELS_PER_UNIT = 200;
const PAD = 24;
const THICK = 0.17;

/** Exact squared distances to the nearest zero, one row or column at a time (Felzenszwalb and Huttenlocher). */
function pass(f: Float64Array, n: number, at: (i: number) => number, grid: Float64Array): void {
  const [v, z, line] = [new Int32Array(n), new Float64Array(n + 1), new Float64Array(n)];
  for (let i = 0; i < n; i += 1) line[i] = grid[at(i)]!;
  let k = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q += 1) {
    let s = (line[q]! + q * q - (line[v[k]!]! + v[k]! ** 2)) / (2 * q - 2 * v[k]!);
    while (s <= z[k]!) {
      k -= 1;
      s = (line[q]! + q * q - (line[v[k]!]! + v[k]! ** 2)) / (2 * q - 2 * v[k]!);
    }
    k += 1;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q += 1) {
    while (z[k + 1]! < q) k += 1;
    f[q] = (q - v[k]!) ** 2 + line[v[k]!]!;
  }
  for (let i = 0; i < n; i += 1) grid[at(i)] = f[i]!;
}

function distances(inside: (i: number) => number, w: number, h: number): Float64Array {
  const grid = Float64Array.from({ length: w * h }, (_, i) => inside(i));
  const f = new Float64Array(Math.max(w, h));
  for (let x = 0; x < w; x += 1) pass(f, h, (i) => x + w * i, grid);
  for (let y = 0; y < h; y += 1) pass(f, w, (i) => i + w * y, grid);
  return grid.map(Math.sqrt);
}

interface Glyph {
  readonly geometry: BufferGeometry;
  readonly width: number;
}
const FAR = 1e12;
const cache = new Map<string, Glyph>();

function glyph(letter: string): Glyph {
  const known = cache.get(letter);
  if (known) return known;
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  c.font = FONT;
  const width = Math.ceil(c.measureText(letter).width);
  const [w, h] = [width + 2 * PAD, 150 + 2 * PAD];
  [canvas.width, canvas.height] = [w, h];
  c.font = FONT;
  c.fillText(letter, PAD, h - PAD - 2);
  const { data } = c.getImageData(0, 0, w, h);
  const cover = (i: number): number => data[4 * i + 3]! / 255;
  // Grey edge pixels say how much of them is covered: the outline stays smooth.
  const out = distances((i) => (cover(i) >= 1 ? 0 : cover(i) <= 0 ? FAR : Math.max(0, 0.5 - cover(i)) ** 2), w, h);
  const inn = distances((i) => (cover(i) <= 0 ? 0 : cover(i) >= 1 ? FAR : Math.max(0, cover(i) - 0.5) ** 2), w, h);
  const edge = (px: number, py: number): number => {
    const [x, y] = [Math.max(0, Math.min(w - 1.001, px)), Math.max(0, Math.min(h - 1.001, py))];
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [u, v] = [x - i, y - j];
    const d = (a: number, b: number): number => out[a + w * b]! - inn[a + w * b]!;
    return (d(i, j) * (1 - u) + d(i + 1, j) * u) * (1 - v) + (d(i, j + 1) * (1 - u) + d(i + 1, j + 1) * u) * v;
  };
  const round = 0.075;
  const shape: Sdf = (x, y, z) => {
    const d = edge(x * PIXELS_PER_UNIT + w / 2, h / 2 - y * PIXELS_PER_UNIT) / PIXELS_PER_UNIT;
    // Thicker along the middle of the stroke, like a balloon, but without a crease there.
    const k = Math.min(1, Math.max(0, -d / 0.078));
    const puff = 0.055 * k * k * (3 - 2 * k);
    const [a, b] = [d + round, Math.abs(z) - THICK - puff + round];
    return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - round;
  };
  const [hx, hy] = [w / 2 / PIXELS_PER_UNIT, h / 2 / PIXELS_PER_UNIT];
  const made: Glyph = { geometry: geometryOf(solid(shape, [-hx, -hy, -0.3], [hx, hy, 0.3], 0.0125)), width: width / PIXELS_PER_UNIT };
  cache.set(letter, made);
  return made;
}

export interface Letter {
  readonly mesh: Mesh;
  readonly material: MeshPhysicalMaterial;
  readonly width: number;
}

/** One letter is about 0.72 high; its middle is its own origin, so it can be thrown and squeezed. */
export function letter(sign: string, color: string, glow = 0): Letter {
  const { geometry, width } = glyph(sign);
  const material = paint(color, 0.3, { clearcoat: 0.55, clearcoatRoughness: 0.22, emissive: color, emissiveIntensity: glow });
  return { mesh: solidMesh(geometry, material), material, width };
}

const GAP = 0.012;
/** Middles of the letters of a word, the word's own middle at 0. */
export function rowOf(widths: readonly number[]): readonly number[] {
  const all = widths.reduce((s, w) => s + w + GAP, -GAP);
  let x = -all / 2;
  return widths.map((w) => {
    const middle = x + w / 2;
    x += w + GAP;
    return middle;
  });
}

/** The letters of a text side by side, the text's own middle at 0. */
export function lettersInRow(text: string, color: string, glow: number): readonly Letter[] {
  const letters = [...text].map((sign) => letter(sign, color, glow));
  const row = rowOf(letters.map((l) => l.width));
  letters.forEach((l, i) => l.mesh.position.setX(row[i]!));
  return letters;
}

export const INK = '#3b1f52';
const ACCENT = '#ff6a13';
export const WRONG = '#e3174f';
export const GOLD = '#ffb21e';

/** A word that can change its first letters for others: THINK into SINK. */
export class Word {
  readonly group = new Group();
  readonly before: readonly Letter[];
  readonly after: readonly Letter[];
  readonly rest: readonly Letter[];
  private readonly rows: readonly [readonly number[], readonly number[]];

  constructor(before: string, after: string, rest: string, sound = ACCENT) {
    this.before = [...before].map((s) => letter(s, sound));
    this.after = [...after].map((s) => letter(s, WRONG));
    this.rest = [...rest].map((s) => letter(s, INK));
    this.rows = [rowOf([...this.before, ...this.rest].map((l) => l.width)), rowOf([...this.after, ...this.rest].map((l) => l.width))];
    this.group.add(...[...this.before, ...this.after, ...this.rest].map((l) => l.mesh));
  }

  /** Where every letter belongs: `k` 0 is the word as meant, 1 as said. */
  place(k: number): void {
    const [meant, said] = this.rows;
    const at = (l: Letter, x: number): void => {
      l.mesh.position.set(x, 0, 0);
      l.mesh.rotation.set(0, 0, 0);
      l.mesh.scale.setScalar(1);
      l.mesh.visible = true;
    };
    this.before.forEach((l, i) => at(l, meant[i]!));
    this.after.forEach((l, i) => at(l, said[i]!));
    this.rest.forEach((l, i) => at(l, meant[this.before.length + i]! * (1 - k) + said[this.after.length + i]! * k));
  }

  tint(rest: Color): void {
    for (const l of this.rest) l.material.color.copy(rest);
  }
}

/** A small word on a dark tag, as over the obstacles of the game. */
export function tag(text: string): Group {
  const group = new Group();
  const letters = lettersInRow(text, '#ffffff', 0.4);
  const long = letters.reduce((s, l) => s + l.width, 0);
  letters.forEach((l) => l.mesh.position.setZ(0.1));
  const [half, high] = [long / 2 + 0.3, 0.58];
  const plate = clay(melt(0, brick([0, 0, 0], [half, high, 0.14], 0.12), placed(brick([0, 0, 0], [0.2, 0.2, 0.13], 0.06), [0, -high + 0.02, 0], [0, 0, Math.PI / 4])), [-half - 0.1, -high - 0.45, -0.25], [half + 0.1, high + 0.1, 0.25], 0.035, paint(INK, 0.45, { clearcoat: 0.4 }));
  group.add(plate, ...letters.map((l) => l.mesh));
  return group;
}

/** The coin of a sound, half a unit across. */
export function coin(text: string): Group {
  const group = new Group();
  const [body, rim] = [
    clay(melt(0.01, drum([0, 0, 0], 0.235, 0.03, 0.012)), [-0.27, -0.06, -0.27], [0.27, 0.06, 0.27], 0.012, paint('#ffc53a', 0.28, { clearcoat: 0.7, emissive: '#ffae12', emissiveIntensity: 0.25 })),
    clay(ring([0, 0, 0], 0.235, 0.042), [-0.3, -0.06, -0.3], [0.3, 0.06, 0.3], 0.012, paint('#ff9d1e', 0.28, { clearcoat: 0.7, emissive: '#ff8a00', emissiveIntensity: 0.25 })),
  ];
  body.rotation.x = Math.PI / 2;
  rim.rotation.x = Math.PI / 2;
  const sides = [0, Math.PI].map((turn) => {
    const side = new Group();
    side.add(...lettersInRow(text, '#a84300', 0.1).map((l) => l.mesh));
    // Pressed flat, so that they do not come out on the other side.
    side.scale.set(0.2, 0.2, 0.05);
    side.rotation.y = turn;
    side.position.z = turn ? -0.032 : 0.032;
    return side;
  });
  group.add(body, rim, ...sides);
  return group;
}
