import { C } from './colors';
import { box, fill, leaf, line, type Shape } from './shape';

/** Small things of the steppe. They stand on y = 0, the middle is x = 0. */
const n = (v: number): number => Math.round(v * 10) / 10;

const tulip = (color: string): readonly Shape[] => [
  line('M0 0Q3 -28 0 -46', C.leafDark, 4.5),
  fill(leaf(0, 0, 36, -116, 0.3), C.leaf),
  fill(leaf(0, 0, 32, -60, 0.3), C.leafLight),
  fill('M-13 -72Q-6 -60 0 -72Q6 -60 13 -72C19 -46 8 -40 0 -40C-8 -40 -19 -46 -13 -72Z', color),
];

/** Slim spruces of the Tien Shan. */
const spruce: readonly Shape[] = [
  line('M0 0V-14', '#6d4a3a', 5),
  ...[0, 1, 2, 3, 4].map((i) => {
    const [w, top, foot] = [17 - i * 2.9, -34 - i * 16, -8 - i * 16];
    return fill(`M0 ${n(top)}C${n(w * 0.4)} ${n(top + 12)} ${n(w * 0.8)} ${n(foot - 4)} ${n(w)} ${n(foot)}Q0 ${n(foot + 7)} ${n(-w)} ${n(foot)}C${n(-w * 0.8)} ${n(foot - 4)} ${n(-w * 0.4)} ${n(top + 12)} 0 ${n(top)}Z`, i % 2 ? '#4c8a6c' : '#41795f');
  }),
];

const yurt: readonly Shape[] = [
  fill('M-40 0V-26C-36 -50 -14 -60 0 -62C14 -60 36 -50 40 -26V0Q0 7 -40 0Z', '#fff4e2'),
  line('M-39 -26Q0 -19 39 -26', '#e8434b', 6),
  line('M-32 -23l8 -4l8 5l8 -4l8 5l8 -5l8 4l8 -5l8 4', '#ffd76a', 2),
  line('M-24 -28L-9 -58M24 -28L9 -58', '#d9a47a', 2.5),
  fill(box(-10, -23, 20, 24, 3), '#e08a3c'),
  line('M0 -22V0', '#b8642a', 2),
  fill('M-13 -58Q0 -70 13 -58Q0 -52 -13 -58Z', '#b8642a'),
];

export const PROPS = {
  tulipRed: { box: [-26, -80, 52, 84], shapes: tulip('#f4413f') },
  tulipPink: { box: [-26, -80, 52, 84], shapes: tulip('#ff7f9d') },
  tulipYellow: { box: [-26, -80, 52, 84], shapes: tulip('#ffc23a') },
  spruce: { box: [-22, -104, 44, 108], shapes: spruce },
  yurt: { box: [-46, -74, 92, 82], shapes: yurt },
} as const satisfies Readonly<Record<string, { readonly box: readonly [number, number, number, number]; readonly shapes: readonly Shape[] }>>;
