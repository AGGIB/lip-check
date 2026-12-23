import { BufferAttribute, BufferGeometry, Color, Mesh, MeshStandardMaterial } from 'three';
import { clamp, go, lerp } from '../engine/motion';
import { crests, hills, noise2 } from '../engine/noise';

/** The lie of the land: a sandy road through a meadow, hills behind it, lilac mountains at the end, as in the game. */

const ROAD_HALF = 1.02;
/** Middle of the road: straight where the cat stands, winding further on. */
export const roadAt = (z: number): number => go(-z, 4, 14) * 2.1 * Math.sin((z + 4) * 0.13);
/** Distance to the edge of the road, negative on it. */
export const offRoad = (x: number, z: number): number => Math.abs(x - roadAt(z)) - ROAD_HALF - 0.16 * (noise2(x * 1.3 + 40, z * 1.3) - 0.5) - 0.1 * (noise2(x * 4.1, z * 4.1 + 9) - 0.5);

export function groundAt(x: number, z: number): number {
  const off = offRoad(x, z);
  const meadow = go(off, 0, 0.5) * (0.05 + 0.05 * hills(x * 0.9, z * 0.9, 2)) + go(off, 0.4, 5) * 0.75 * (hills(x * 0.16 + 4, z * 0.16, 3) - 0.32);
  const valley = 0.035 * Math.max(0, Math.abs(x) - 4) ** 1.35;
  const far = go(-z, 12, 46) * (1.0 + 6.2 * hills(x * 0.045 + 8, z * 0.045 + 3, 3) * go(Math.abs(x - roadAt(z)), 1, 14));
  return meadow + Math.min(valley, 3) + far;
}

const SAND = [new Color('#f3d8a6'), new Color('#dcb27a')] as const;
const TURF = [new Color('#4f8f2f'), new Color('#7fb53f'), new Color('#a5c455')] as const;

function grid(columns: readonly number[], rows: readonly number[], height: (x: number, z: number) => number, tint: (x: number, y: number, z: number, into: Color) => Color): BufferGeometry {
  const [w, h] = [columns.length, rows.length];
  const [positions, colors] = [new Float32Array(w * h * 3), new Float32Array(w * h * 3)];
  const color = new Color();
  rows.forEach((z, j) =>
    columns.forEach((x, i) => {
      const y = height(x, z);
      positions.set([x, y, z], 3 * (i + w * j));
      tint(x, y, z, color).toArray(colors, 3 * (i + w * j));
    }),
  );
  const index = new Uint32Array((w - 1) * (h - 1) * 6);
  let n = 0;
  for (let j = 0; j < h - 1; j += 1) {
    for (let i = 0; i < w - 1; i += 1) {
      const [a, b, c, d] = [i + w * j, i + 1 + w * j, i + w * (j + 1), i + 1 + w * (j + 1)];
      index.set([a, c, b, b, c, d], n);
      n += 6;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.computeVertexNormals();
  return geometry;
}

const steps = (n: number, at: (k: number) => number): readonly number[] => Array.from({ length: n + 1 }, (_, i) => at(i / n));

export function ground(): Mesh {
  // Fine near the cat, coarse where nobody looks closely.
  const columns = steps(420, (k) => Math.sign(2 * k - 1) * Math.abs(2 * k - 1) ** 2.1 * 75);
  const rows = steps(460, (k) => (k < 0.5 ? 26 - 34 * (2 * k) : -8 - 70 * (2 * k - 1) ** 1.6)).toReversed();
  const geometry = grid(columns, rows, groundAt, (x, _y, z, into) => {
    const off = offRoad(x, z);
    const grains = noise2(x * 17, z * 17) * 0.5 + noise2(x * 5.3, z * 5.3) * 0.5;
    const turf = hills(x * 0.35, z * 0.35, 3);
    into.copy(TURF[0]).lerp(TURF[1], turf).lerp(TURF[2], clamp((-z - 8) / 40) * 0.6 * turf);
    const sand = 1 - go(off + 0.06 * (grains - 0.5), -0.1, 0.05);
    const wheel = 0.35 * Math.exp(-(((Math.abs(x - roadAt(z)) - 0.5) / 0.16) ** 2));
    return into.lerp(new Color().copy(SAND[0]).lerp(SAND[1], clamp(0.55 * grains + wheel * 0.8)), sand);
  });
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true, roughness: 0.96 }));
  [mesh.receiveShadow, mesh.castShadow, mesh.frustumCulled] = [true, false, false];
  return mesh;
}

export function mountains(): Mesh {
  const columns = steps(210, (k) => lerp(-190, 190, k) + 1.4 * (noise2(k * 511, 3) - 0.5));
  const rows = steps(46, (k) => lerp(-190, -92, k));
  const top = (x: number, z: number): number => {
    const range = go(z, -92, -120) * (1 - 0.35 * go(z, -150, -190));
    return -3 + range * (4 + 30 * crests(x * 0.034 + 3.1, z * 0.034, 4) ** 2.1);
  };
  const [foot, stone, snow] = [new Color('#8a78c8'), new Color('#a48ce0'), new Color('#fffafd')];
  const geometry = grid(columns, rows, top, (x, y, z, into) => {
    into.copy(foot).lerp(stone, clamp(y / 16));
    return into.lerp(snow, go(y + 5 * (noise2(x * 0.3, z * 0.3) - 0.5), 13, 14.5));
  });
  const flat = geometry.toNonIndexed();
  // One colour per facet, like folded paper: the mountains of the game.
  const tint = flat.getAttribute('color') as BufferAttribute;
  for (let i = 0; i < tint.count; i += 3) {
    const mean = [0, 1, 2].map((c) => (tint.array[3 * i + c]! + tint.array[3 * i + 3 + c]! + tint.array[3 * i + 6 + c]!) / 3);
    for (let v = 0; v < 3; v += 1) tint.setXYZ(i + v, mean[0]!, mean[1]!, mean[2]!);
  }
  flat.computeVertexNormals();
  const mesh = new Mesh(flat, new MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
  mesh.frustumCulled = false;
  return mesh;
}
