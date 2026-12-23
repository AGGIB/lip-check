import { SAMPLE_RATE, saw } from '../../audio/synth';
import { band, bell, decay, drive, fade, high, layers, low, make, noise, ramp, shape, struck, tone, type Rand, type Sound } from './dsp';

/** The band: plucked strings, upright bass, tuba, finger snaps, and for the happy part strings, brass and bells. */

/** Harmonics of a string plucked at `place` of its length (0–0.5). Higher ones are weaker and die sooner. */
function string(hz: number, seconds: number, place: number, ring: number, tilt: number, count: number): Sound {
  const partials = Array.from({ length: count }, (_, i) => i + 1).filter((n) => hz * n < 9000);
  // a hard pluck stretches the string: it starts a shade sharp
  let phase = 0;
  return make(seconds, (t) => {
    phase += (hz * (1 + 0.006 * decay(t, 0.018))) / SAMPLE_RATE;
    let v = 0;
    for (const n of partials) v += (Math.sin(Math.PI * n * place) / n ** tilt) * Math.sin(2 * Math.PI * n * phase) * Math.exp((-t * (1 + 0.38 * (n - 1))) / ring);
    return v;
  });
}

/** Violins and violas plucked with the finger: three players, never quite together. */
export function pizzicato(hz: number, rand: Rand): Sound {
  const ring = 0.085 + 18 / hz;
  const players = [0, 1, 2].map((n) => {
    const late = n === 0 ? 0 : 0.002 + rand() * 0.007;
    return [late, string(hz * (1 + (n - 1) * 0.0022), 0.7, 0.2 + 0.06 * n, ring, 0.75, 14), n === 0 ? 0.6 : 0.4] as const;
  });
  const finger = shape(band(noise(0.05, rand), 1500, 1.2), (t) => ramp(t, 0, 0.0008) * decay(t, 0.006));
  const dry = layers([...players, [0, finger, 0.5]]);
  // the wooden body
  const body = bell(bell(bell(dry, 290, 4, 2), 520, 3, 2), 1250, 3, 1.4);
  return fade(high(body, 160), 0.0015, 0.1);
}

/** Upright bass: the string, the finger that lets it go, and a little growl so that a phone can play it. */
export function uprightBass(hz: number, seconds: number, rand: Rand): Sound {
  const body = drive(string(hz, seconds, 0.17, 0.26, 0.85, 22), 1.6);
  const finger = shape(low(noise(0.06, rand), 900), (t) => ramp(t, 0, 0.001) * decay(t, 0.012));
  return fade(bell(layers([[0, body, 0.8], [0, finger, 0.6]]), 700, 4, 0.9), 0.002, 0.07);
}

const TUBA = [1, 0.95, 0.8, 0.62, 0.45, 0.33, 0.22, 0.15, 0.1, 0.07, 0.05, 0.035] as const;

/** A short, round tuba note. The overtones of brass arrive after the fundamental. */
export function tuba(hz: number, seconds: number): Sound {
  const voices = TUBA.map((strength, n) =>
    shape(tone(seconds, (t) => hz * (n + 1) * (1 - 0.03 * decay(t, 0.022)), [strength]), (t) => ramp(t, 0.004 * n, 0.028 + 0.005 * n) * (0.62 + 0.38 * decay(t, 0.09)) ** (1 + 0.22 * n)),
  );
  return fade(layers(voices.map((v) => [0, v] as const)), 0.004, 0.06);
}

/** Two fingers: a faint rub, then the hit in the palm. */
export function snap(rand: Rand): Sound {
  const hit = layers([
    [0, band(noise(0.09, rand), 2350, 2.4), 1],
    [0, band(noise(0.09, rand), 1250, 2), 0.7],
  ]);
  const palm = shape(hit, (t) => ramp(t, 0, 0.0006) * (0.8 * decay(t, 0.007) + 0.2 * decay(t, 0.024)));
  return fade(palm, 0.0004, 0.02);
}

/** Egg shaker. */
export function shaker(rand: Rand, seconds = 0.07): Sound {
  return fade(shape(low(high(noise(seconds, rand), 4200), 11000), (t) => ramp(t, 0, seconds * 0.3) * decay(t - seconds * 0.3 > 0 ? t - seconds * 0.3 : 0, seconds * 0.25)), 0.002, 0.012);
}

/** Glockenspiel. */
export function glock(hz: number, seconds = 1.2): Sound {
  return fade(struck(seconds, [[hz, 1, 0.42], [hz * 2.756, 0.34, 0.16], [hz * 5.404, 0.12, 0.06], [hz * 1.003, 0.3, 0.5]]), 0.0008, 0.1);
}

/** A bowed section playing one chord. `swell` is how long it takes to arrive. */
export function strings(chord: readonly number[], seconds: number, swell: number, brightness: number): Sound {
  const parts = chord.flatMap((hz, n) =>
    [-0.005, 0, 0.006].map((detune, k) => {
      const vibrato = (t: number): number => 0.0035 * ramp(t, 0.1, 0.4) * Math.sin(2 * Math.PI * (5.1 + 0.25 * n + 0.17 * k) * t + n + k);
      return [0, saw((i) => hz * (1 + detune + vibrato(i / SAMPLE_RATE)), seconds), 1 / (chord.length * 2)] as const;
    }),
  );
  const bowed = high(low(low(layers(parts), brightness), brightness * 1.6), 170);
  return fade(shape(bowed, (t) => ramp(t, 0, swell)), 0.004, Math.min(0.16, seconds / 3));
}

/** Horns: they open up as they get louder. */
export function brass(chord: readonly number[], seconds: number): Sound {
  const parts = chord.flatMap((hz) =>
    [-0.003, 0.0035].map((detune) => [0, saw((i) => hz * (1 + detune) * (1 - 0.018 * decay(i / SAMPLE_RATE, 0.03)), seconds), 1 / (chord.length * 2)] as const),
  );
  const loud = (t: number): number => ramp(t, 0, 0.045) * (0.6 + 0.4 * decay(t, 0.16));
  return fade(shape(low(layers(parts), (t) => 350 + 2300 * loud(t), 0.9), loud), 0.003, 0.08);
}

/** Orchestral drum. */
export function timpani(hz: number, rand: Rand): Sound {
  const skin = struck(0.8, [[hz, 1, 0.24], [hz * 1.5, 0.55, 0.16], [hz * 1.98, 0.35, 0.12], [hz * 2.44, 0.2, 0.08], [hz * 3.6, 0.12, 0.05]]);
  const mallet = shape(low(noise(0.05, rand), 1400), (t) => decay(t, 0.009));
  return fade(drive(layers([[0, skin, 0.8], [0, mallet, 0.5]]), 1.5), 0.001, 0.15);
}

/** Snare drum with loose wires. */
export function snare(rand: Rand): Sound {
  const wires = shape(low(high(noise(0.22, rand), 1700), 9000), (t) => decay(t, 0.05));
  return fade(layers([[0, struck(0.2, [[196, 1, 0.045], [331, 0.6, 0.03]]), 0.55], [0, wires, 0.5]]), 0.0008, 0.05);
}

/** Cymbal: a wash of air with a soft top. */
export function cymbal(rand: Rand, seconds: number): Sound {
  const wash = low(high(noise(seconds, rand), 3200), (t) => 5500 + 5000 * decay(t, 0.15));
  return fade(shape(wash, (t) => ramp(t, 0, 0.002) * (0.55 * decay(t, 0.06) + 0.45 * decay(t, seconds / 3.2))), 0.001, seconds / 4);
}
