/**
 * Everything solid in the reel is modelled here: shapes are distance functions that melt into each other like clay, and
 * `solid` turns one into a mesh. No modelling program, no downloaded models.
 */
export type Vec3 = readonly [number, number, number];
/** Distance to the surface, negative inside. */
export type Sdf = (x: number, y: number, z: number) => number;

export const ball = ([cx, cy, cz]: Vec3, r: number): Sdf => (x, y, z) => Math.sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) - r;

export const egg = ([cx, cy, cz]: Vec3, [rx, ry, rz]: Vec3): Sdf => (x, y, z) => {
  const [px, py, pz] = [(x - cx) / rx, (y - cy) / ry, (z - cz) / rz];
  const k0 = Math.sqrt(px * px + py * py + pz * pz);
  const k1 = Math.sqrt((px / rx) ** 2 + (py / ry) ** 2 + (pz / rz) ** 2);
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};

/** A limb: thick at one end, thinner at the other, round at both. */
export const limb = (a: Vec3, b: Vec3, r1: number, r2: number): Sdf => {
  const [bx, by, bz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l2 = bx * bx + by * by + bz * bz;
  const rr = r1 - r2;
  const a2 = l2 - rr * rr;
  const il2 = 1 / l2;
  return (x, y, z) => {
    const [px, py, pz] = [x - a[0], y - a[1], z - a[2]];
    const along = px * bx + py * by + pz * bz;
    const rest = along - l2;
    const [qx, qy, qz] = [px * l2 - bx * along, py * l2 - by * along, pz * l2 - bz * along];
    const x2 = qx * qx + qy * qy + qz * qz;
    const y2 = along * along * l2;
    const z2 = rest * rest * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(rest) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(along) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + along * rr) * il2 - r1;
  };
};

/** A box with round edges; `half` is half its size, the rounding included. */
export const brick = ([cx, cy, cz]: Vec3, half: Vec3, round: number): Sdf => (x, y, z) => {
  const [qx, qy, qz] = [Math.abs(x - cx) - half[0] + round, Math.abs(y - cy) - half[1] + round, Math.abs(z - cz) - half[2] + round];
  const outside = Math.sqrt(Math.max(qx, 0) ** 2 + Math.max(qy, 0) ** 2 + Math.max(qz, 0) ** 2);
  return outside + Math.min(Math.max(qx, qy, qz), 0) - round;
};

/** An upright cylinder with round edges. */
export const drum = ([cx, cy, cz]: Vec3, r: number, halfHeight: number, round: number): Sdf => (x, y, z) => {
  const [qx, qy] = [Math.sqrt((x - cx) ** 2 + (z - cz) ** 2) - r + round, Math.abs(y - cy) - halfHeight + round];
  return Math.min(Math.max(qx, qy), 0) + Math.sqrt(Math.max(qx, 0) ** 2 + Math.max(qy, 0) ** 2) - round;
};

/** A lying ring around the y axis. */
export const ring = ([cx, cy, cz]: Vec3, r: number, thick: number): Sdf => (x, y, z) => {
  const q = Math.sqrt((x - cx) ** 2 + (z - cz) ** 2) - r;
  return Math.sqrt(q * q + (y - cy) ** 2) - thick;
};

/** Melts two shapes together over a seam of width k. */
export const melt = (k: number, ...shapes: readonly Sdf[]): Sdf => {
  if (k <= 0) return (x, y, z) => shapes.reduce((d, s) => Math.min(d, s(x, y, z)), Infinity);
  return (x, y, z) => {
    let d = shapes[0]!(x, y, z);
    for (let i = 1; i < shapes.length; i += 1) {
      const e = shapes[i]!(x, y, z);
      const h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.min(d, e) - (h * h * k) / 4;
    }
    return d;
  };
};

/** Presses the second shape into the first, with a soft edge of width k. */
export const carve = (k: number, body: Sdf, tool: Sdf): Sdf => (x, y, z) => {
  const [a, b] = [body(x, y, z), -tool(x, y, z)];
  if (k <= 0) return Math.max(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + (h * h * k) / 4;
};

export const common = (a: Sdf, b: Sdf): Sdf => (x, y, z) => Math.max(a(x, y, z), b(x, y, z));

/** Moves and turns a shape (radians, applied x, then y, then z). */
export const placed = (shape: Sdf, [tx, ty, tz]: Vec3, [ax, ay, az]: Vec3 = [0, 0, 0]): Sdf => {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(ax), Math.sin(ax), Math.cos(ay), Math.sin(ay), Math.cos(az), Math.sin(az)];
  // The inverse of Rz * Ry * Rx is its transpose.
  const m = [cy * cz, cy * sz, -sy, sx * sy * cz - cx * sz, sx * sy * sz + cx * cz, sx * cy, cx * sy * cz + sx * sz, cx * sy * sz - sx * cz, cx * cy] as const;
  return (x, y, z) => {
    const [px, py, pz] = [x - tx, y - ty, z - tz];
    return shape(m[0] * px + m[1] * py + m[2] * pz, m[3] * px + m[4] * py + m[5] * pz, m[6] * px + m[7] * py + m[8] * pz);
  };
};

/** Squeezes a shape along z around the plane z = 0. */
export const flat = (shape: Sdf, k: number): Sdf => (x, y, z) => shape(x, y, z / k) * k;

export interface Solid {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly index: Uint32Array;
}

const FAR = 1e3;
const BLOCK = 8;
/** Distances of eggs and squeezed shapes are only roughly right, so blocks near the surface are found with a margin. */
const MARGIN = 1.9;

function sample(shape: Sdf, lo: Vec3, cell: number, [nx, ny, nz]: Vec3): Float32Array {
  const values = new Float32Array(nx * ny * nz);
  const reach = (Math.sqrt(3) * BLOCK * cell) / 2 + cell;
  for (let bz = 0; bz < nz; bz += BLOCK) {
    for (let by = 0; by < ny; by += BLOCK) {
      for (let bx = 0; bx < nx; bx += BLOCK) {
        const middle = shape(lo[0] + (bx + BLOCK / 2) * cell, lo[1] + (by + BLOCK / 2) * cell, lo[2] + (bz + BLOCK / 2) * cell);
        const skip = Math.abs(middle) > reach * MARGIN;
        for (let k = bz; k < Math.min(bz + BLOCK, nz); k += 1) {
          for (let j = by; j < Math.min(by + BLOCK, ny); j += 1) {
            for (let i = bx; i < Math.min(bx + BLOCK, nx); i += 1) {
              values[i + nx * (j + ny * k)] = skip ? Math.sign(middle) * FAR : shape(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
            }
          }
        }
      }
    }
  }
  return values;
}

const CORNERS = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1] as const);
const EDGES = CORNERS.flatMap((_, a) => [1, 2, 4].filter((bit) => !(a & bit)).map((bit) => [a, a | bit] as const));

/** The slope of the distance: points away from the surface. */
export function slope(shape: Sdf, x: number, y: number, z: number, e: number): Vec3 {
  const gx = shape(x + e, y, z) - shape(x - e, y, z);
  const gy = shape(x, y + e, z) - shape(x, y - e, z);
  const gz = shape(x, y, z + e) - shape(x, y, z - e);
  const l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
  return [gx / l, gy / l, gz / l];
}

/** Surface nets: one point per cell the surface passes through, then every point is pulled onto the exact surface. */
export function solid(shape: Sdf, lo: Vec3, hi: Vec3, cell: number): Solid {
  const size: Vec3 = [0, 1, 2].map((i) => Math.ceil((hi[i]! - lo[i]!) / cell) + 1) as unknown as Vec3;
  const [nx, ny, nz] = size;
  const values = sample(shape, lo, cell, size);
  const at = (i: number, j: number, k: number): number => i + nx * (j + ny * k);
  const step = CORNERS.map(([a, b, c]) => at(a, b, c));
  const pointOf = new Int32Array(values.length).fill(-1);
  const points: number[] = [];

  for (let k = 0; k < nz - 1; k += 1) {
    for (let j = 0; j < ny - 1; j += 1) {
      for (let i = 0; i < nx - 1; i += 1) {
        const o = at(i, j, k);
        let inside = 0;
        for (let c = 0; c < 8; c += 1) if (values[o + step[c]!]! < 0) inside += 1;
        if (inside === 0 || inside === 8) continue;
        let [sx, sy, sz, n] = [0, 0, 0, 0];
        for (const [a, b] of EDGES) {
          const [va, vb] = [values[o + step[a]!]!, values[o + step[b]!]!];
          if (va < 0 === vb < 0) continue;
          const f = va / (va - vb);
          const [p, q] = [CORNERS[a]!, CORNERS[b]!];
          sx += p[0] + f * (q[0] - p[0]);
          sy += p[1] + f * (q[1] - p[1]);
          sz += p[2] + f * (q[2] - p[2]);
          n += 1;
        }
        pointOf[o] = points.length / 3;
        points.push(lo[0] + (i + sx / n) * cell, lo[1] + (j + sy / n) * cell, lo[2] + (k + sz / n) * cell);
      }
    }
  }

  const index: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) index.push(a, c, b, a, d, c);
    else index.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k += 1) {
    for (let j = 1; j < ny - 1; j += 1) {
      for (let i = 1; i < nx - 1; i += 1) {
        const o = at(i, j, k);
        const here = values[o]! < 0;
        if (here !== values[o + 1]! < 0) quad(pointOf[at(i, j - 1, k - 1)]!, pointOf[at(i, j, k - 1)]!, pointOf[o]!, pointOf[at(i, j - 1, k)]!, !here);
        if (here !== values[o + nx]! < 0) quad(pointOf[at(i - 1, j, k - 1)]!, pointOf[at(i - 1, j, k)]!, pointOf[o]!, pointOf[at(i, j, k - 1)]!, !here);
        if (here !== values[o + nx * ny]! < 0) quad(pointOf[at(i - 1, j - 1, k)]!, pointOf[at(i, j - 1, k)]!, pointOf[o]!, pointOf[at(i - 1, j, k)]!, !here);
      }
    }
  }

  const positions = new Float32Array(points);
  const normals = new Float32Array(positions.length);
  const e = cell * 0.35;
  for (let v = 0; v < positions.length; v += 3) {
    let [x, y, z] = [positions[v]!, positions[v + 1]!, positions[v + 2]!];
    for (let round = 0; round < 2; round += 1) {
      const d = Math.max(-cell / 2, Math.min(cell / 2, shape(x, y, z)));
      const [gx, gy, gz] = slope(shape, x, y, z, e);
      [x, y, z] = [x - d * gx, y - d * gy, z - d * gz];
    }
    positions.set([x, y, z], v);
    normals.set(slope(shape, x, y, z, e), v);
  }
  return { positions, normals, index: new Uint32Array(index) };
}
