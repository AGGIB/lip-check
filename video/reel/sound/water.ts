import { decay, fade, glide, high, layers, low, noise, ramp, shape, struck, tone, type Rand, type Sound } from './dsp';

/** Drops, and the fountain of a whale. */

/** A drop is heard twice: a tick when it lands, then the bubble it pulled under sings upwards. */
export function drip(hz: number, rand: Rand): Sound {
  const tick = shape(high(noise(0.01, rand), 2500), (t) => decay(t, 0.0012));
  const bubble = fade(shape(tone(0.2, (t) => glide(hz, hz * 1.75, t / 0.075), [1, 0.06]), (t) => ramp(t, 0, 0.004) * decay(t, 0.03)), 0.001, 0.05);
  return layers([[0, tick, 0.25], [0.008, bubble, 1]]);
}

/** The same drop on hollow plastic. */
export function dripOnPlastic(rand: Rand): Sound {
  const sheet = struck(0.16, [[610, 1, 0.03], [1240, 0.6, 0.02], [1875, 0.4, 0.012], [2760, 0.2, 0.007]]);
  const tick = shape(high(noise(0.01, rand), 1800), (t) => decay(t, 0.0016));
  return fade(layers([[0, sheet, 0.9], [0, tick, 0.4], [0.012, drip(1250, rand), 0.25]]), 0.0004, 0.04);
}

/** "Pssshhh" */
export function spout(seconds: number, rand: Rand): Sound {
  const jet = low(high(noise(seconds, rand), (t) => 700 + 900 * ramp(t, 0, 0.08)), 8500);
  const sputter = low(noise(seconds, rand), 16);
  const push = (t: number): number => ramp(t, 0, 0.012) * (0.55 * decay(t, 0.09) + 0.45) * (1 - ramp(t, seconds * 0.35, seconds));
  return fade(shape(jet, push).map((v, i) => v * (1 + 7 * (sputter[i] ?? 0))), 0.004, 0.1);
}
