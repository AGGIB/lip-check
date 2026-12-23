import { band, decay, drive, fade, glide, high, layers, low, noise, ramp, shape, struck, tone, type Rand, type Sound } from './dsp';

/** Everything that is alive: the cat, his heart, a cricket, the whale and the tip of a tongue. */

const harmonics = (count: number, tilt: number): readonly number[] => Array.from({ length: count }, (_, n) => 1 / (n + 1) ** tilt);

/** Points of a curve, [moment, value]; smooth in between. */
const through = (points: readonly (readonly [number, number])[]) => (t: number): number => {
  const next = points.findIndex(([at]) => at > t);
  if (next === 0) return points[0]?.[1] ?? 0;
  const [a, b] = [points.at(next < 0 ? -1 : next - 1), points.at(next)];
  if (!a || !b || next < 0) return a?.[1] ?? 0;
  return a[1] + (b[1] - a[1]) * ramp(t, a[0], b[0]);
};

/** A very small "mew". `end` above 1 turns it into a question. */
export function mew(seconds: number, top: number, end: number, rand: Rand): Sound {
  const at = (part: number): number => part * seconds;
  const melody = through([[0, top * 0.72], [at(0.35), top], [at(0.6), top * 0.94], [seconds, top * 0.72 * end]]);
  const throat = tone(seconds, (t) => melody(t) * (1 + 0.012 * Math.sin(2 * Math.PI * 7 * t) + 0.004 * (rand() - 0.5)), harmonics(16, 0.9));
  // m, ee, a, oo: the mouth opens and closes
  const first = through([[0, 330], [at(0.2), 520], [at(0.5), 980], [seconds, 480]]);
  const second = through([[0, 1100], [at(0.22), 2650], [at(0.55), 1850], [seconds, 1000]]);
  const mouth = layers([
    [0, band(throat, first, 4)],
    [0, band(throat, second, 5), 0.9],
    [0, band(throat, 3700, 5), 0.3],
    [0, low(throat, 900), 0.25],
  ]);
  return fade(shape(mouth, (t) => 0.35 + 0.65 * ramp(t, at(0.08), at(0.3))), 0.02, seconds * 0.35);
}

/** A throat that has gone dry. */
export function gulp(rand: Rand): Sound {
  const shut = shape(low(noise(0.03, rand), 1100), (t) => decay(t, 0.006));
  const down = fade(tone(0.075, (t) => glide(430, 195, t / 0.07), [1, 0.7, 0.45, 0.25]), 0.004, 0.02);
  const up = fade(tone(0.11, (t) => glide(215, 700, (t / 0.09) ** 1.4), [1, 0.6, 0.4, 0.2]), 0.006, 0.035);
  return layers([[0, shut, 0.7], [0, down, 0.8], [0.1, up, 1]]);
}

/** One beat of a very small, very frightened heart: two soft knocks. */
export function heartbeat(rand: Rand): Sound {
  const knock = (hz: number): Sound => {
    const muscle = tone(0.12, (t) => hz * (1 + 0.9 * decay(t, 0.012)), [1, 0.8, 0.6, 0.4, 0.2]);
    const both = layers([[0, muscle], [0, low(noise(0.12, rand), 900), 0.7]]);
    return fade(drive(shape(both, (t) => ramp(t, 0, 0.002) * decay(t, 0.02)), 2.6), 0.001, 0.03);
  };
  return layers([[0, knock(138), 1], [0.068, knock(168), 0.75]]);
}

/** Teeth. */
export function chatter(seconds: number, rand: Rand): Sound {
  const ticks = Math.floor(seconds * 15);
  return layers(
    Array.from({ length: ticks }, (_, k) => {
      const hz = 1900 + 500 * rand();
      return [(k + 0.25 * rand()) / 15, struck(0.03, [[hz, 1, 0.005], [hz * 1.62, 0.5, 0.003]]), 0.6 + 0.4 * rand()] as const;
    }),
  );
}

/** One cricket, one call. */
export function cricket(): Sound {
  const call = (t: number): number => {
    const beat = t % 0.029;
    return t < 0.029 * 4 ? Math.sin(Math.PI * Math.min(1, beat / 0.017)) ** 2 : 0;
  };
  return fade(shape(tone(0.13, (t) => 4350 + 120 * Math.sin(2 * Math.PI * 34 * t), [1, 0.08]), call), 0.002, 0.004);
}

/** "Mwooo": a whale who is very pleased with himself. */
export function whaleSong(seconds: number, rand: Rand): Sound {
  const at = (part: number): number => part * seconds;
  const melody = through([[0, 104], [at(0.4), 156], [at(0.62), 160], [seconds, 124]]);
  const chest = [0.996, 1.005].map((detune) => [0, tone(seconds, (t) => melody(t) * detune * (1 + 0.012 * Math.sin(2 * Math.PI * 5.5 * t)), harmonics(24, 0.75)), 0.5] as const);
  const lips = through([[0, 280], [at(0.18), 420], [at(0.45), 900], [seconds, 460]]);
  const breath = shape(band(noise(seconds, rand), 600, 1), (t) => 0.05 * ramp(t, 0, at(0.3)));
  const voice = low(low(layers(chest), lips, 2.2), 2400);
  return fade(layers([[0, voice], [0, breath]]), 0.022, seconds * 0.3);
}

/**
 * "Thhhh": air between the tongue and the teeth. Flat and weak from 1.4 to 8 kHz. An "s" would have a loud peak at
 * 5–8 kHz, and that is just what must not be heard here.
 */
export function tongue(seconds: number, rand: Rand): Sound {
  const air = low(low(high(high(noise(seconds, rand), 1400), 1100), 8000), 9500);
  const breath = low(noise(seconds, rand), 7);
  return fade(shape(air, (t) => ramp(t, 0, 0.05) * (1 + 0.04 * Math.sin(2 * Math.PI * 3.1 * t))).map((v, i) => v * (1 + 2.5 * (breath[i] ?? 0))), 0.012, Math.min(0.09, seconds / 3));
}
