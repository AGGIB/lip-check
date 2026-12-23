import { Bus, SAMPLE_RATE } from '../../audio/synth';
import type { Sound } from './dsp';

/** Loudness as the platforms measure it (ITU-R BS.1770: K-weighting, 400 ms blocks, two gates), and a peak limiter. */
const BLOCK_S = 0.4;
const BLOCK_STEP_S = 0.1;
const ABSOLUTE_GATE = -70;
const RELATIVE_GATE = -10;
const OFFSET = -0.691;
/** The ear needs about this long to take in the loudness of a short sound. */
const GLANCE_S = 0.1;

interface Biquad {
  readonly b: readonly [number, number, number];
  readonly a: readonly [number, number];
}

const K_SHELF: Biquad = (() => {
  const k = Math.tan((Math.PI * 1681.974450955533) / SAMPLE_RATE);
  const q = 0.7071752369554196;
  const vh = 10 ** (3.999843853973347 / 20);
  const vb = vh ** 0.4996667741545416;
  const n = 1 + k / q + k * k;
  return { b: [(vh + (vb * k) / q + k * k) / n, (2 * (k * k - vh)) / n, (vh - (vb * k) / q + k * k) / n], a: [(2 * (k * k - 1)) / n, (1 - k / q + k * k) / n] };
})();
const K_HIGHPASS: Biquad = (() => {
  const k = Math.tan((Math.PI * 38.13547087602444) / SAMPLE_RATE);
  const q = 0.5003270373238773;
  const n = 1 + k / q + k * k;
  return { b: [1, -2, 1], a: [(2 * (k * k - 1)) / n, (1 - k / q + k * k) / n] };
})();

function biquad(x: Float32Array | Float64Array, { b, a }: Biquad): Float64Array {
  const out = new Float64Array(x.length);
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  for (let i = 0; i < x.length; i += 1) {
    const v = x[i] ?? 0;
    const y = b[0] * v + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2;
    [x2, x1, y2, y1] = [x1, v, y1, y];
    out[i] = y;
  }
  return out;
}

/** Running sum of the K-weighted power, so the power of any stretch is one subtraction. */
function powerSum(channels: readonly Float32Array[]): Float64Array {
  const weighted = channels.map((c) => biquad(biquad(c, K_SHELF), K_HIGHPASS));
  const sum = new Float64Array((channels[0]?.length ?? 0) + 1);
  for (let i = 0; i + 1 < sum.length; i += 1) sum[i + 1] = (sum[i] ?? 0) + weighted.reduce((p, w) => p + (w[i] ?? 0) ** 2, 0);
  return sum;
}

const toLufs = (power: number): number => OFFSET + 10 * Math.log10(Math.max(power, 1e-12));

function blocks(channels: readonly Float32Array[], seconds: number, step: number): readonly number[] {
  const sum = powerSum(channels);
  const size = Math.min(Math.round(seconds * SAMPLE_RATE), sum.length - 1);
  const hop = Math.max(1, Math.round(step * SAMPLE_RATE));
  const count = Math.floor((sum.length - 1 - size) / hop) + 1;
  return Array.from({ length: count }, (_, k) => ((sum[k * hop + size] ?? 0) - (sum[k * hop] ?? 0)) / size);
}

const mean = (v: readonly number[]): number => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);

export function integratedLoudness(bus: Bus): number {
  const all = blocks([bus.left, bus.right], BLOCK_S, BLOCK_STEP_S).filter((p) => toLufs(p) > ABSOLUTE_GATE);
  const gate = toLufs(mean(all)) + RELATIVE_GATE;
  return toLufs(mean(all.filter((p) => toLufs(p) > gate)));
}

/** Loudness of the strongest tenth of a second of a single sound. */
export function loudestMoment(x: Sound): number {
  const padded = new Float32Array(x.length + Math.round(GLANCE_S * SAMPLE_RATE));
  padded.set(x);
  return toLufs(Math.max(...blocks([padded], GLANCE_S, GLANCE_S / 10)));
}

/** Peaks between the samples: what a player really puts out. Three points in every gap, windowed sinc over 12 samples. */
const REACH = 6;
const BETWEEN = [0.25, 0.5, 0.75].map((shift) =>
  Array.from({ length: REACH * 2 }, (_, i) => {
    const d = i - REACH + 1 - shift;
    return (Math.sin(Math.PI * d) / (Math.PI * d)) * (0.5 + 0.5 * Math.cos((Math.PI * d) / REACH));
  }),
);

export function truePeaks(x: Float32Array): Float32Array {
  const out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i += 1) {
    let top = Math.abs(x[i] ?? 0);
    for (const kernel of BETWEEN) {
      let v = 0;
      for (let j = 0; j < kernel.length; j += 1) v += (kernel[j] ?? 0) * (x[i + j - REACH + 1] ?? 0);
      top = Math.max(top, Math.abs(v));
    }
    out[i] = top;
  }
  return out;
}

const LOOKAHEAD_S = 0.003;
const RELEASE_S = 0.09;

/** Turns the peaks down before they arrive; never lets anything above `ceiling` through. Returns a new bus. */
export function limit(bus: Bus, ceiling: number): Bus {
  const [pl, pr] = [truePeaks(bus.left), truePeaks(bus.right)];
  const n = pl.length;
  const ahead = Math.round(LOOKAHEAD_S * SAMPLE_RATE);
  const allowed = Float32Array.from(pl, (v, i) => Math.min(1, ceiling / Math.max(v, pr[i] ?? 0, 1e-9)));
  // the lowest gain needed within the next few milliseconds, held and then slowly released
  const held = new Float32Array(n);
  const back = 1 - Math.exp(-1 / (RELEASE_S * SAMPLE_RATE));
  let gain = 1;
  for (let i = 0; i < n; i += 1) {
    let need = 1;
    for (let j = i; j <= i + ahead && j < n; j += 1) need = Math.min(need, allowed[j] ?? 1);
    gain = Math.min(need, gain + (1 - gain) * back);
    held[i] = gain;
  }
  // a moving average of the held gain reaches the lowest value exactly when the peak arrives
  const out = new Bus(n / SAMPLE_RATE);
  let sum = ahead + 1;
  for (let i = 0; i < n; i += 1) {
    sum += (held[i] ?? 1) - (i > ahead ? (held[i - ahead - 1] ?? 1) : 1);
    const g = Math.min(sum / (ahead + 1), allowed[i] ?? 1);
    out.left[i] = (bus.left[i] ?? 0) * g;
    out.right[i] = (bus.right[i] ?? 0) * g;
  }
  return out;
}
