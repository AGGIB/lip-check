import { band, decay, drive, fade, glide, high, layers, low, noise, ramp, shape, struck, tone, type Rand, type Sound } from './dsp';

/** Things that fall on the cat, and the sounds that announce them. */

/**
 * Slide whistle. `fall` is how long the whole way down takes, `heard` how much of it is played: the one at the end of
 * the reel is cut off in mid-air.
 */
export function slideWhistle(fall: number, heard: number, rand: Rand): Sound {
  const down = (t: number): number => Math.min(1, Math.max(0, (t - 0.06) / (fall - 0.06)));
  const pitch = (t: number): number => glide(1700, 2350, ramp(t, 0, 0.06)) * 0.22 ** (down(t) ** 1.3) * (1 + 0.011 * ramp(t, 0.1, 0.25) * Math.sin(2 * Math.PI * 6.4 * t));
  // a stopped pipe has almost only odd overtones
  const pipe = tone(heard, pitch, [1, 0.05, 0.17, 0.02, 0.05]);
  const breath = band(noise(heard, rand), (t) => pitch(t) * 1.02, 2.5);
  const spit = high(noise(heard, rand), 3500);
  // it comes nearer: quiet at first, so that the end of a word before it can still be heard
  const loud = (t: number): number => ramp(t, 0, 0.018) * (0.3 + 0.42 * ramp(t, 0.08, 0.32) + 0.28 * down(t));
  return fade(shape(layers([[0, pipe], [0, breath, 0.32], [0, spit, 0.018]]), loud), 0.002, 0.003);
}

/** An enamel basin on a hard little head: a clack, a bonk in the skull, the ringing bowl and a thump underneath. */
export function basin(rand: Rand): Sound {
  const clack = shape(high(noise(0.03, rand), 1800), (t) => decay(t, 0.003));
  const skull = shape(tone(0.4, (t) => 300 + 190 * decay(t, 0.02), [1, 0.6, 0.35, 0.15]), (t) => ramp(t, 0, 0.0015) * decay(t, 0.045));
  const porcelain = struck(0.5, [[1480, 0.9, 0.06], [2310, 0.75, 0.05], [3480, 0.45, 0.035], [5120, 0.22, 0.02]]);
  // pairs of close pitches beat against each other: that is the shimmer of a dented bowl
  const bowl = struck(1.3, [[512, 1, 0.3], [517, 0.8, 0.34], [1178, 1, 0.26], [1190, 0.8, 0.28], [1921, 0.8, 0.2], [1946, 0.65, 0.21], [2790, 0.5, 0.14], [2822, 0.35, 0.15], [3716, 0.28, 0.1], [4890, 0.14, 0.06]]);
  const rocking = shape(bowl, (t) => 1 - 0.55 * ramp(t, 0.08, 0.16) * (0.5 - 0.5 * Math.cos(2 * Math.PI * (7.5 * t + 3 * t * t))));
  const thump = drive(shape(tone(0.8, (t) => 58 + 130 * decay(t, 0.028)), (t) => ramp(t, 0, 0.002) * decay(t, 0.08)), 2.4);
  return fade(drive(layers([[0, clack, 0.5], [0, skull, 0.9], [0, porcelain, 0.45], [0, rocking, 0.42], [0, thump, 0.7]]), 1.5), 0.0004, 0.25);
}

/** "Boi-oi-oing": one low string, and a mouth that opens and closes around it. */
export function boing(): Sound {
  const seconds = 0.8;
  const sway = (t: number): number => Math.cos(2 * Math.PI * (8.6 * t)) * decay(t, 0.3);
  const reed = tone(seconds, (t) => 122 * (1 + 0.11 * sway(t)), Array.from({ length: 26 }, (_, n) => 1 / (n + 1) ** 0.55));
  const mouth = layers([
    [0, band(reed, (t) => 900 + 560 * sway(t), 5)],
    [0, band(reed, (t) => 2050 + 640 * sway(t), 6), 0.5],
    [0, low(reed, 260), 0.35],
  ]);
  return fade(shape(mouth, (t) => decay(t, 0.27)), 0.008, 0.2);
}

/** The air that something light pushes ahead of itself: the last moment before it lands. */
export function swish(seconds: number, rand: Rand): Sound {
  return fade(shape(band(noise(seconds, rand), (t) => glide(700, 2600, t / seconds), 1.2), (t) => (t / seconds) ** 1.8), 0.01, 0.012);
}

/** A plastic cone closes around a furry neck. */
export function cone(rand: Rand): Sound {
  const air = shape(low(noise(0.55, rand), (t) => 300 + 3200 * decay(t, 0.035)), (t) => ramp(t, 0, 0.004) * decay(t, 0.06));
  const thump = drive(shape(tone(0.6, (t) => 84 + 130 * decay(t, 0.03)), (t) => ramp(t, 0, 0.002) * decay(t, 0.07)), 3);
  const sheet = struck(0.5, [[430, 0.8, 0.055], [790, 1, 0.046], [1265, 0.9, 0.037], [1930, 0.7, 0.024], [2900, 0.4, 0.014]]);
  const click = shape(band(noise(0.09, rand), 1900, 1.1), (t) => decay(t, 0.009));
  return fade(drive(layers([[0, air, 1.1], [0, thump, 0.6], [0, sheet, 0.75], [0, click, 0.9]]), 1.6), 0.0006, 0.08);
}

/** A thin sheet that cannot stop shaking: with every swing it pops over to the other side. */
export function plasticWobble(rand: Rand): Sound {
  const swings = 10;
  const pops = Array.from({ length: swings }, (_, k) => {
    const at = 0.082 * k - 0.0024 * k * k;
    const hz = k % 2 === 0 ? 560 : 425;
    const sheet = struck(0.09, [[hz, 1, 0.024], [hz * 2.13, 0.55, 0.014], [hz * 3.4, 0.3, 0.008]]);
    const crackle = shape(band(noise(0.02, rand), 2300, 1.4), (t) => decay(t, 0.003));
    return [at, layers([[0, fade(sheet, 0.002, 0.02)], [0, crackle, 0.35]]), 0.8 ** k] as const;
  });
  return layers(pops);
}

/** The far, low whistle of something enormous. It grows all the way. */
export function bombWhistle(seconds: number): Sound {
  const way = (t: number): number => t / seconds;
  const pitch = (t: number): number => glide(880, 165, way(t) ** 1.2) * (1 + 0.012 * Math.sin(2 * Math.PI * 4.6 * t));
  const pure = shape(tone(seconds, pitch, [1, 0.3, 0.14, 0.06]), (t) => 1 - 0.6 * way(t));
  // the lower it gets, the more it growls: a phone plays the overtones even where it cannot play the note itself
  const growl = shape(tone(seconds, pitch, [0.4, 0.8, 1, 0.9, 0.7, 0.5, 0.35, 0.2]), (t) => 0.5 * way(t) ** 1.5);
  return fade(shape(layers([[0, pure], [0, growl]]), (t) => 0.02 + 0.98 * way(t) ** 2), 0.12, 0.02);
}

/** The air and the ground start to tremble. */
export function rumble(seconds: number, rand: Rand): Sound {
  const near = (t: number): number => (t / seconds) ** 2.6;
  const ground = low(low(noise(seconds, rand), (t) => 100 + 750 * near(t)), 900);
  const hum = tone(seconds, (t) => 46 + 16 * near(t), [1, 0.7, 0.5, 0.35, 0.25, 0.18, 0.12]);
  const shake = (t: number): number => 1 + 0.35 * Math.sin(2 * Math.PI * (9 * t + 2 * near(t)));
  return fade(drive(shape(layers([[0, ground, 2.4], [0, hum, 0.35]]), (t) => near(t) * shake(t)), 1.6), 0.05, 0.02);
}

/** A whale, from the sky, onto a meadow. Soft and enormous. */
export function whaleBoom(rand: Rand): Sound {
  const sub = drive(shape(tone(2.2, (t) => 34 + 96 * decay(t, 0.09)), (t) => ramp(t, 0, 0.003) * decay(t, 0.4)), 3.4);
  const earth = shape(low(noise(2.2, rand), (t) => 330 + 3600 * decay(t, 0.13)), (t) => ramp(t, 0, 0.002) * (0.9 * decay(t, 0.12) + 0.3 * decay(t, 0.45)));
  const slap = shape(band(noise(0.7, rand), 820, 0.8), (t) => decay(t, 0.075));
  // a lot of wet skin arrives a moment after the first of it
  const splat = shape(band(noise(0.6, rand), 1650, 0.9), (t) => ramp(t, 0, 0.006) * decay(t, 0.06));
  // blubber: it goes on wobbling after the ground has stopped
  const wobble = (t: number): number => 0.5 - 0.5 * Math.cos(2 * Math.PI * 8.2 * (t - 0.18 * Math.min(t, 1.2) ** 2));
  const blubber = shape(tone(2.1, (t) => 176 * (1 + 0.16 * (wobble(t) - 0.5) * decay(t, 0.5)), [1, 0.9, 0.8, 0.6, 0.4, 0.25, 0.12]), (t) => ramp(t, 0.05, 0.12) * wobble(t) * decay(t, 0.3));
  return fade(drive(layers([[0, sub, 0.5], [0, earth, 1.7], [0, slap, 1.9], [0.022, splat, 1.3], [0, blubber, 0.62]]), 1.8), 0.0005, 0.7);
}

/** Clods of earth coming down again. */
export function clod(rand: Rand): Sound {
  const dull = 350 + 1500 * rand();
  return fade(shape(low(noise(0.09, rand), dull), (t) => decay(t, 0.008 + 0.014 * rand())), 0.001, 0.02);
}

/** Four paws in the grass. */
export function softLanding(rand: Rand): Sound {
  const paws = drive(shape(tone(0.5, (t) => 72 + 90 * decay(t, 0.022)), (t) => ramp(t, 0, 0.003) * decay(t, 0.055)), 2.2);
  const grass = shape(band(noise(0.6, rand), 2700, 0.8), (t) => ramp(t, 0, 0.012) * (decay(t, 0.03) + 0.25 * decay(t, 0.09)));
  return fade(layers([[0, paws, 0.7], [0.004, grass, 1]]), 0.001, 0.08);
}
