/**
 * A tiny deterministic synthesizer for the launch soundtrack: drums, bass, chords, risers and hits from oscillators
 * and seeded noise. No samples, no generative AI. Buffers are mutated in place inside this module for speed; nothing
 * outside it sees a half-written buffer.
 */
export const SAMPLE_RATE = 44100;
const TAU = Math.PI * 2;

/** mulberry32: a seeded PRNG, so every render of the soundtrack is identical. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const len = (seconds: number): number => Math.max(1, Math.round(seconds * SAMPLE_RATE));

/** One-pole low-pass; `cutoff` may vary per sample. */
export function lowpass(x: Float32Array, cutoff: number | ((i: number) => number)): Float32Array {
  const out = new Float32Array(x.length);
  let y = 0;
  for (let i = 0; i < x.length; i += 1) {
    const fc = typeof cutoff === 'number' ? cutoff : cutoff(i);
    const a = 1 - Math.exp((-TAU * fc) / SAMPLE_RATE);
    y += a * ((x[i] ?? 0) - y);
    out[i] = y;
  }
  return out;
}

export function highpass(x: Float32Array, cutoff: number): Float32Array {
  const low = lowpass(x, cutoff);
  return x.map((v, i) => v - (low[i] ?? 0));
}

function noise(seconds: number, rand: () => number): Float32Array {
  return Float32Array.from({ length: len(seconds) }, () => rand() * 2 - 1);
}

const decay = (i: number, seconds: number): number => Math.exp(-i / (seconds * SAMPLE_RATE));

/** Band-limited-ish saw (polyBLEP), the base of bass, stabs and pads. */
export function saw(freq: number | ((i: number) => number), seconds: number): Float32Array {
  const out = new Float32Array(len(seconds));
  let phase = 0;
  for (let i = 0; i < out.length; i += 1) {
    const f = typeof freq === 'number' ? freq : freq(i);
    const dt = f / SAMPLE_RATE;
    phase = (phase + dt) % 1;
    let v = 2 * phase - 1;
    if (phase < dt) v -= (phase / dt - 1) ** 2;
    else if (phase > 1 - dt) v += ((phase - 1) / dt + 1) ** 2;
    out[i] = v;
  }
  return out;
}

function sine(freq: number | ((i: number) => number), seconds: number): Float32Array {
  const out = new Float32Array(len(seconds));
  let phase = 0;
  for (let i = 0; i < out.length; i += 1) {
    phase += (typeof freq === 'number' ? freq : freq(i)) / SAMPLE_RATE;
    out[i] = Math.sin(TAU * phase);
  }
  return out;
}

export function kick(): Float32Array {
  const body = sine((i) => 45 + 110 * decay(i, 0.035), 0.45);
  return body.map((v, i) => v * decay(i, 0.16) + (i < 90 ? (1 - i / 90) * 0.4 : 0));
}

export function clap(rand: () => number): Float32Array {
  const n = highpass(noise(0.3, rand), 900);
  // three quick bursts, like hands that never clap at exactly the same time
  return n.map((v, i) => {
    const t = i / SAMPLE_RATE;
    const burst = t < 0.03 ? Math.exp(-((t % 0.01) * 300)) : decay(i - 0.03 * SAMPLE_RATE, 0.09);
    return v * burst;
  });
}

export function hat(rand: () => number, open: boolean): Float32Array {
  return highpass(noise(open ? 0.25 : 0.06, rand), 7000).map((v, i) => v * decay(i, open ? 0.08 : 0.018));
}

export function bass(freq: number, seconds: number): Float32Array {
  const raw = saw(freq, seconds);
  const filtered = lowpass(raw, (i) => 180 + 900 * decay(i, 0.05));
  const sub = sine(freq, seconds);
  return filtered.map((v, i) => (0.7 * v + 0.6 * (sub[i] ?? 0)) * Math.min(1, i / 60) * decay(i, seconds * 0.9));
}

/** Detuned saw chord through an opening filter: the stabs and the final chord. */
export function chord(freqs: readonly number[], seconds: number, brightness: number, release: number): Float32Array {
  const out = new Float32Array(len(seconds));
  for (const f of freqs) {
    for (const detune of [-0.006, 0, 0.0055]) {
      const s = saw(f * (1 + detune), seconds);
      for (let i = 0; i < out.length; i += 1) out[i] = (out[i] ?? 0) + (s[i] ?? 0) / (freqs.length * 3);
    }
  }
  const filtered = lowpass(out, (i) => 300 + brightness * decay(i, 0.12));
  return filtered.map((v, i) => v * Math.min(1, i / 120) * decay(i, release));
}

/** Soft sine/triangle pad with a slow attack, for the intro and the breakdown. */
export function pad(freqs: readonly number[], seconds: number): Float32Array {
  const out = new Float32Array(len(seconds));
  for (const f of freqs) {
    const a = sine(f, seconds);
    const b = sine(f * 2.002, seconds);
    for (let i = 0; i < out.length; i += 1) out[i] = (out[i] ?? 0) + ((a[i] ?? 0) + 0.3 * (b[i] ?? 0)) / freqs.length;
  }
  const attack = 0.6 * SAMPLE_RATE;
  const releaseStart = out.length - 0.8 * SAMPLE_RATE;
  return out.map((v, i) => v * Math.min(1, i / attack) * (i > releaseStart ? Math.max(0, (out.length - i) / (out.length - releaseStart)) : 1));
}

/** Noise sweep that rises into a hit. */
export function riser(seconds: number, rand: () => number): Float32Array {
  const n = noise(seconds, rand);
  const total = n.length;
  const swept = lowpass(n, (i) => 300 + 9000 * (i / total) ** 2);
  const tone = saw((i) => 110 * 2 ** ((2 * i) / total), seconds);
  return swept.map((v, i) => ((v * 0.8 + (tone[i] ?? 0) * 0.15) * (i / total) ** 1.6));
}

/** Big hit: a falling sub, a noise burst and a long dark tail. */
export function impact(rand: () => number): Float32Array {
  const seconds = 2.5;
  const sub = sine((i) => 32 + 70 * decay(i, 0.08), seconds);
  const burst = lowpass(noise(seconds, rand), (i) => 200 + 6000 * decay(i, 0.05));
  return sub.map((v, i) => v * decay(i, 0.7) * 0.9 + (burst[i] ?? 0) * decay(i, 0.4) * 0.8);
}

export function whoosh(seconds: number, rand: () => number): Float32Array {
  const n = noise(seconds, rand);
  const total = n.length;
  const shape = (i: number): number => Math.sin(Math.PI * (i / total)) ** 2;
  return lowpass(n, (i) => 500 + 5000 * shape(i)).map((v, i) => v * shape(i));
}

/** A stereo mix bus. `add` places a mono sound at a time, with gain and pan. */
export class Bus {
  readonly left: Float32Array;
  readonly right: Float32Array;

  constructor(seconds: number) {
    this.left = new Float32Array(len(seconds));
    this.right = new Float32Array(len(seconds));
  }

  add(atSeconds: number, sound: Float32Array, gain = 1, pan = 0): void {
    const start = Math.round(atSeconds * SAMPLE_RATE);
    const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4);
    const gr = gain * Math.sin(((pan + 1) * Math.PI) / 4);
    for (let i = 0; i < sound.length; i += 1) {
      const j = start + i;
      if (j < 0 || j >= this.left.length) continue;
      const v = sound[i] ?? 0;
      this.left[j] = (this.left[j] ?? 0) + v * gl;
      this.right[j] = (this.right[j] ?? 0) + v * gr;
    }
  }

  /** Multiplies the bus by a gain curve (sidechain ducking, filters in time). */
  shape(gain: (seconds: number) => number): void {
    for (let i = 0; i < this.left.length; i += 1) {
      const g = gain(i / SAMPLE_RATE);
      this.left[i] = (this.left[i] ?? 0) * g;
      this.right[i] = (this.right[i] ?? 0) * g;
    }
  }

  mixInto(target: Bus, gain = 1): void {
    for (let i = 0; i < Math.min(this.left.length, target.left.length); i += 1) {
      target.left[i] = (target.left[i] ?? 0) + (this.left[i] ?? 0) * gain;
      target.right[i] = (target.right[i] ?? 0) + (this.right[i] ?? 0) * gain;
    }
  }
}

/** Schroeder reverb (parallel combs + series allpasses), returned as a new wet bus. */
export function reverb(dry: Bus, seconds: number): Bus {
  const wet = new Bus(seconds);
  const combs = [1557, 1617, 1491, 1422, 1277, 1356];
  const allpasses = [225, 556, 441];
  const run = (input: Float32Array, spread: number): Float32Array => {
    const out = new Float32Array(input.length);
    for (const d of combs.map((c) => c + spread)) {
      const buf = new Float32Array(d);
      let idx = 0;
      let lp = 0;
      for (let i = 0; i < input.length; i += 1) {
        const y = buf[idx] ?? 0;
        lp = y * 0.6 + lp * 0.4;
        buf[idx] = (input[i] ?? 0) + lp * 0.82;
        idx = (idx + 1) % d;
        out[i] = (out[i] ?? 0) + y / combs.length;
      }
    }
    let x = out;
    for (const d of allpasses.map((a) => a + spread)) {
      const buf = new Float32Array(d);
      const y = new Float32Array(x.length);
      let idx = 0;
      for (let i = 0; i < x.length; i += 1) {
        const b = buf[idx] ?? 0;
        const v = x[i] ?? 0;
        y[i] = -v + b;
        buf[idx] = v + b * 0.5;
        idx = (idx + 1) % d;
      }
      x = y;
    }
    return x;
  };
  wet.left.set(run(dry.left, 0));
  wet.right.set(run(dry.right, 23));
  return wet;
}

/** Soft clip, then normalise the peak to `peak` (−1 dBFS by default). */
export function master(bus: Bus, peak = 0.89): void {
  let max = 0;
  for (const ch of [bus.left, bus.right]) {
    for (let i = 0; i < ch.length; i += 1) {
      ch[i] = Math.tanh((ch[i] ?? 0) * 1.2);
      max = Math.max(max, Math.abs(ch[i] ?? 0));
    }
  }
  const k = max > 0 ? peak / max : 1;
  for (const ch of [bus.left, bus.right]) for (let i = 0; i < ch.length; i += 1) ch[i] = (ch[i] ?? 0) * k;
}
