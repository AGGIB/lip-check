import { SAMPLE_RATE } from '../../audio/synth';

/**
 * Small building blocks for the reel's sounds. Every function returns a new buffer; time is in seconds from the start
 * of the sound.
 */
export type Sound = Float32Array;
/** A number, or a number that changes with time. */
export type Curve = number | ((t: number) => number);
export type Rand = () => number;

const TAU = Math.PI * 2;
/** Nothing is generated above this, so nothing folds back into the audible range. */
const TOP_HZ = 17000;
/** Moving filters are set again this often, in samples. */
const FILTER_STEP = 16;

const valueAt = (c: Curve, t: number): number => (typeof c === 'number' ? c : c(t));

export const db = (v: number): number => 10 ** (v / 20);
const samplesIn = (seconds: number): number => Math.max(1, Math.round(seconds * SAMPLE_RATE));
/** Dies away; `seconds` is the time to fall to 37 %. */
export const decay = (t: number, seconds: number): number => (t < 0 ? 0 : Math.exp(-t / seconds));

/** 0 until `from`, 1 after `to`, smooth in between. */
export function ramp(t: number, from: number, to: number): number {
  const u = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return u * u * (3 - 2 * u);
}

/** Glides from `a` to `b` as the ear hears it (equal steps are equal intervals); u runs from 0 to 1. */
export const glide = (a: number, b: number, u: number): number => a * (b / a) ** Math.min(1, Math.max(0, u));

export function make(seconds: number, f: (t: number) => number): Sound {
  const out = new Float32Array(samplesIn(seconds));
  for (let i = 0; i < out.length; i += 1) out[i] = f(i / SAMPLE_RATE);
  return out;
}

export function noise(seconds: number, rand: Rand): Sound {
  return make(seconds, () => rand() * 2 - 1);
}

/** A tone whose pitch may glide. `partials[n]` is the strength of harmonic n + 1. */
export function tone(seconds: number, hz: Curve, partials: readonly number[] = [1]): Sound {
  let phase = 0;
  return make(seconds, (t) => {
    const f = valueAt(hz, t);
    phase = (phase + f / SAMPLE_RATE) % 1;
    let v = 0;
    for (let n = 0; n < partials.length && f * (n + 1) < TOP_HZ; n += 1) v += (partials[n] ?? 0) * Math.sin(TAU * phase * (n + 1));
    return v;
  });
}

/** What a struck thing sounds like: a set of [pitch, strength, seconds to die away]. */
export type Mode = readonly [hz: number, strength: number, ring: number];

export function struck(seconds: number, modes: readonly Mode[]): Sound {
  const heard = modes.filter(([hz]) => hz < TOP_HZ);
  return make(seconds, (t) => {
    let v = 0;
    for (const [hz, strength, ring] of heard) v += strength * Math.sin(TAU * hz * t) * Math.exp(-t / ring);
    return v;
  });
}

export function shape(x: Sound, gain: (t: number) => number): Sound {
  return x.map((v, i) => v * gain(i / SAMPLE_RATE));
}

/** Soft edges, so that nothing starts or stops with a click. */
export function fade(x: Sound, fadeIn: number, fadeOut: number): Sound {
  const seconds = x.length / SAMPLE_RATE;
  return shape(x, (t) => ramp(t, 0, fadeIn) * (1 - ramp(t, seconds - fadeOut, seconds)));
}

export type Layer = readonly [at: number, sound: Sound, gain?: number];

/** Several sounds in one. */
export function layers(items: readonly Layer[]): Sound {
  const starts = items.map(([at]) => Math.round(at * SAMPLE_RATE));
  const out = new Float32Array(Math.max(1, ...items.map(([, x], k) => (starts[k] ?? 0) + x.length)));
  items.forEach(([, x, gain = 1], k) => {
    const start = starts[k] ?? 0;
    for (let i = 0; i < x.length; i += 1) out[start + i] = (out[start + i] ?? 0) + (x[i] ?? 0) * gain;
  });
  return out;
}

/** Rounds off the peaks and adds overtones: this is what makes a very low sound audible on a phone. */
export function drive(x: Sound, amount: number): Sound {
  const k = 1 / Math.tanh(amount);
  return x.map((v) => Math.tanh(v * amount) * k);
}

type Weights = readonly [direct: number, band: number, low: number];

/** State-variable filter (Zavalishin / Simper): stays calm while its frequency moves. */
function run(x: Sound, hz: Curve, k: number, tune: number, [m0, m1, m2]: Weights): Sound {
  const out = new Float32Array(x.length);
  let [s1, s2, a1, a2, a3] = [0, 0, 0, 0, 0];
  for (let i = 0; i < x.length; i += 1) {
    if (i === 0 || (typeof hz !== 'number' && i % FILTER_STEP === 0)) {
      const f = Math.min(SAMPLE_RATE * 0.45, Math.max(10, valueAt(hz, i / SAMPLE_RATE)));
      const g = Math.tan((Math.PI * f) / SAMPLE_RATE) * tune;
      a1 = 1 / (1 + g * (g + k));
      a2 = g * a1;
      a3 = g * a2;
    }
    const v0 = x[i] ?? 0;
    const v3 = v0 - s2;
    const v1 = a1 * s1 + a2 * v3;
    const v2 = s2 + a2 * s1 + a3 * v3;
    s1 = 2 * v1 - s1;
    s2 = 2 * v2 - s2;
    out[i] = m0 * v0 + m1 * v1 + m2 * v2;
  }
  return out;
}

export const low = (x: Sound, hz: Curve, q = Math.SQRT1_2): Sound => run(x, hz, 1 / q, 1, [0, 0, 1]);
export const high = (x: Sound, hz: Curve, q = Math.SQRT1_2): Sound => run(x, hz, 1 / q, 1, [1, -1 / q, -1]);
/** Lets one region through; its middle keeps its level. */
export const band = (x: Sound, hz: Curve, q: number): Sound => run(x, hz, 1 / q, 1, [0, 1 / q, 0]);

/** Raises or lowers a region by `gain` dB. */
export function bell(x: Sound, hz: number, gain: number, q: number): Sound {
  const a = 10 ** (gain / 40);
  const k = 1 / (q * a);
  return run(x, hz, k, 1, [1, k * (a * a - 1), 0]);
}

/** Raises or lowers everything above `hz` by `gain` dB. */
export function shelf(x: Sound, hz: number, gain: number): Sound {
  const a = 10 ** (gain / 40);
  return run(x, hz, Math.SQRT2, Math.sqrt(a), [a * a, Math.SQRT2 * (1 - a) * a, 1 - a * a]);
}
