import { C } from './colors';
import { dot, fill, type Drawing } from './shape';

const POINTS = 11;
const spikes = (outer: number, inner: number): string =>
  `M${Array.from({ length: POINTS * 2 }, (_, i) => {
    const [a, r] = [(i * Math.PI) / POINTS, i % 2 ? inner : outer];
    return `${(100 + r * Math.cos(a)).toFixed(1)} ${(100 + r * Math.sin(a)).toFixed(1)}`;
  }).join('L')}Z`;

/** The cloud that hides a crash. */
export const BANG: Drawing = {
  box: [0, 0, 200, 200],
  shapes: [fill(spikes(98, 68), '#ff9d1c'), fill(spikes(84, 58), C.yellow), ...([[56, 118, 34], [92, 72, 38], [136, 92, 36], [140, 132, 30], [98, 140, 36], [62, 86, 28], [100, 106, 34]] as const).map(([x, y, r]) => fill(dot(x, y, r), '#fff8ee'))],
};
