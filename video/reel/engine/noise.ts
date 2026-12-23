/** Repeatable chance: the meadow grows the same way in every render. */
export function dice(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lattice = (x: number, y: number): number => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Smooth noise between 0 and 1. */
export function noise2(x: number, y: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - i, y - j];
  const [u, v] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
  const [a, b, c, d] = [lattice(i, j), lattice(i + 1, j), lattice(i, j + 1), lattice(i + 1, j + 1)];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Hills on hills. */
export function hills(x: number, y: number, octaves: number): number {
  let [sum, size, all] = [0, 1, 0];
  for (let i = 0; i < octaves; i += 1) {
    sum += size * noise2(x * 2 ** i + 17.3 * i, y * 2 ** i - 9.1 * i);
    all += size;
    size *= 0.5;
  }
  return sum / all;
}

/** Sharp crests, for mountains. */
export function crests(x: number, y: number, octaves: number): number {
  let [sum, size, all] = [0, 1, 0];
  for (let i = 0; i < octaves; i += 1) {
    sum += size * (1 - Math.abs(2 * noise2(x * 2 ** i + 5.7 * i, y * 2 ** i + 3.1 * i) - 1));
    all += size;
    size *= 0.48;
  }
  return sum / all;
}
