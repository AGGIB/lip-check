import { band, decay, drive, fade, glide, high, layers, low, noise, ramp, shape, struck, tone, type Rand, type Sound } from './dsp';

/** Small things: pops, a record, an umbrella, a flag, air. */

const TAU = Math.PI * 2;

/** A word jumps onto the screen. */
export function pop(hz: number): Sound {
  return fade(shape(tone(0.12, (t) => glide(hz, hz * 2.3, t / 0.035), [1, 0.3, 0.1]), (t) => ramp(t, 0, 0.002) * decay(t, 0.017)), 0.001, 0.02);
}

/** The breath just before that pop. */
export function swell(hz: number, seconds: number): Sound {
  return fade(shape(tone(seconds, (t) => glide(hz * 0.55, hz, t / seconds), [1, 0.2]), (t) => (t / seconds) ** 1.5), 0.004, 0.006);
}

/** The letter flips over to the wrong one: two short notes, down. */
export function blip(): Sound {
  const note = (hz: number, seconds: number): Sound => fade(tone(seconds, (t) => hz * (1 + 0.12 * decay(t, 0.006)), [1, 0, 0.3]), 0.002, 0.012);
  return layers([[0, note(1245, 0.034), 0.8], [0.042, note(830, 0.055), 1]]);
}

/** When the hand moves the record, in seconds: once forward, once back. */
const [FORTH, BACK] = [[0, 0.085], [0.16, 0.265]] as const;

/** A record stopped by hand. The speed of the hand moves the pitch of all that is in the groove. */
export function scratch(rand: Rand): Sound {
  const seconds = BACK[1] + 0.02;
  const stroke = (t: number, [from, to]: readonly [number, number]): number => (t > from && t < to ? Math.sin((Math.PI * (t - from)) / (to - from)) : 0);
  const speed = (t: number): number => 5 * stroke(t, FORTH) + 6.5 * stroke(t, BACK);
  const groove = layers([233, 294, 349].map((hz) => [0, tone(seconds, (t) => hz * Math.max(0.05, speed(t)), [1, 0.7, 0.5, 0.4, 0.3, 0.2])] as const));
  const dust = band(noise(seconds, rand), (t) => 350 + 620 * speed(t), 1.3);
  return fade(low(shape(layers([[0, groove, 0.3], [0, dust, 1]]), (t) => (speed(t) / 6.5) ** 0.8), 7000), 0.002, 0.012);
}

/** A cocktail umbrella against a whale: pop, fwip, click. */
export function tinyUmbrella(rand: Rand): Sound {
  const cork = shape(tone(0.07, (t) => glide(430, 1150, t / 0.03), [1, 0.25]), (t) => ramp(t, 0, 0.002) * decay(t, 0.013));
  const cloth = shape(band(noise(0.15, rand), (t) => glide(1000, 4300, t / 0.1), 1.1), (t) => Math.sin(Math.PI * Math.min(1, t / 0.13)) * (0.75 + 0.25 * Math.sin(TAU * 48 * t)));
  const latch = struck(0.05, [[3150, 1, 0.008], [4700, 0.5, 0.005]]);
  return fade(layers([[0, cork, 1], [0.045, cloth, 0.55], [0.175, latch, 0.3]]), 0.001, 0.01);
}

/** A dry pulley, one pull. */
export function squeak(pull: number): Sound {
  const hz = 1450 * 1.09 ** pull;
  const rub = (t: number): number => 0.7 + 0.3 * Math.sin(TAU * 76 * t);
  return fade(shape(tone(0.085, (t) => hz * (1 + 0.24 * Math.sin((Math.PI * t) / 0.085)), [1, 0.3, 0.22, 0.08]), rub), 0.008, 0.02);
}

/** One note of a trombone with a plunger over the bell. `sad` lets the note sink at the end. */
export function wah(hz: number, seconds: number, sad: number): Sound {
  const open = (t: number): number => Math.sin(Math.PI * Math.min(1, t / seconds) ** 0.7);
  const pitch = (t: number): number => hz * (1 - 0.025 * decay(t, 0.02)) * 2 ** ((-sad * ramp(t, seconds * 0.4, seconds)) / 12) * (1 + 0.012 * sad * Math.sin(TAU * 5.6 * t));
  const lips = tone(seconds, pitch, Array.from({ length: 18 }, (_, n) => 1 / (n + 1) ** 0.7));
  const horn = layers([[0, band(lips, (t) => 430 + 900 * open(t), 3)], [0, low(lips, 420), 0.35]]);
  return fade(shape(horn, (t) => 0.55 + 0.45 * open(t)), 0.02, Math.min(0.09, seconds * 0.4));
}

/** A fingertip on glass. */
export function tap(): Sound {
  return fade(struck(0.12, [[410, 0.9, 0.02], [1230, 1, 0.012], [2580, 0.4, 0.006]]), 0.0008, 0.03);
}

/** B flat and F: the flight that follows is in B flat major. */
const [GOLD, FIFTH] = [1864.66, 2793.83] as const;

/** Grains of light: tiny bells of the same scale, one after another, dying away. */
function glitter(count: number, every: number, rand: Rand): Sound {
  return layers(
    Array.from({ length: count }, (_, k) => {
      const step = [0, 2, 4, 7, 9][Math.floor(rand() * 5)] ?? 0;
      return [every * (k + 0.4 * rand()), struck(0.3, [[GOLD * 2 ** (step / 12 + (k % 2)), 1, 0.07]]), 0.87 ** k] as const;
    }),
  );
}

/** Said right. */
export function ding(rand: Rand): Sound {
  const bell = (hz: number, ring: number): Sound => struck(1.3, [[hz, 1, ring], [hz * 1.004, 0.4, ring], [hz * 2.756, 0.22, ring / 3], [hz * 5.4, 0.07, ring / 8]]);
  return fade(layers([[0, bell(GOLD, 0.4), 0.8], [0.018, bell(FIFTH, 0.32), 0.5], [0.07, glitter(9, 0.045, rand), 0.2]]), 0.0008, 0.3);
}

/** A gold coin, taken in flight: the two notes of the game itself, the second a fifth above the first, and a pinch of glitter. */
export function coin(rand: Rand): Sound {
  const note = (hz: number, seconds: number): Sound => fade(shape(tone(seconds, hz, [1, 0, 0.14, 0, 0.05]), (t) => decay(t, seconds / 3)), 0.002, 0.03);
  return layers([[0, note(GOLD, 0.16), 0.9], [0.085, note(FIFTH, 0.42), 1], [0.16, glitter(6, 0.04, rand), 0.28]]);
}

/** The title lands: a soft drum and a puff of air. */
export function titleHit(rand: Rand): Sound {
  const drum = drive(shape(tone(0.9, (t) => 58 + 110 * decay(t, 0.025)), (t) => ramp(t, 0, 0.002) * decay(t, 0.1)), 2.2);
  const air = shape(band(noise(0.5, rand), 1500, 0.6), (t) => ramp(t, 0, 0.003) * decay(t, 0.05));
  return fade(layers([[0, drum, 0.7], [0, air, 1]]), 0.0008, 0.15);
}

/** Up and away. */
export function leap(rand: Rand): Sound {
  const seconds = 0.8;
  const air = noise(seconds, rand);
  const up = (t: number): number => glide(620, 3600, t / 0.2) * (1 - 0.45 * ramp(t, 0.2, seconds));
  const push = (t: number): number => ramp(t, 0, 0.018) * (1 - ramp(t, 0.16, seconds));
  return fade(shape(layers([[0, band(air, up, 1)], [0, low(air, 300), 0.5]]), push), 0.004, 0.1);
}

/** Slow motion: thin air and little bells that never quite start. */
export function shimmer(seconds: number, rand: Rand): Sound {
  const keys = [94, 98, 101, 103, 106, 108];
  const bells = Array.from({ length: Math.round(seconds * 17) }, () => {
    const hz = 440 * 2 ** (((keys[Math.floor(rand() * keys.length)] ?? 94) - 69) / 12);
    const length = 0.22 + 0.2 * rand();
    return [rand() * (seconds - length), shape(tone(length, hz), (t) => Math.sin((Math.PI * t) / length) ** 2), 0.1 + 0.14 * rand()] as const;
  });
  const air = shape(low(high(noise(seconds, rand), 4500), 10000), (t) => 0.16 * (1 + 0.3 * Math.sin(TAU * 3.3 * t)));
  return fade(layers([[0, air], ...bells]), seconds * 0.35, seconds * 0.4);
}

/** Wind over an empty meadow. */
export function wind(seconds: number, rand: Rand): Sound {
  const gust = (t: number): number => 0.6 + 0.25 * Math.sin(TAU * 0.6 * t - 0.8) + 0.15 * Math.sin(TAU * 1.37 * t);
  const air = noise(seconds, rand);
  const body = band(air, (t) => 330 + 230 * gust(t), 0.9);
  const reeds = band(air, (t) => 900 + 420 * gust(t), 7);
  return fade(shape(layers([[0, body], [0, reeds, 0.8]]), gust), seconds * 0.2, seconds * 0.25);
}
