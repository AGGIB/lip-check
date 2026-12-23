import { rng, type Bus } from '../../audio/synth';
import { DURATION, END, FLIGHT, LESSON, PHONE, SINK, VET, WHALE } from '../story/cues';
import { chatter, cricket, gulp, heartbeat, mew, tongue, whaleSong } from './creatures';
import { bell, high, type Rand } from './dsp';
import { basin, boing, bombWhistle, clod, cone, plasticWobble, rumble, slideWhistle, softLanding, swish, whaleBoom } from './falling';
import { blip, coin, ding, leap, pop, scratch, shimmer, squeak, swell, tap, tinyUmbrella, titleHit, wah, wind } from './props';
import { Stage } from './stage';
import { drip, dripOnPlastic, spout } from './water';

/**
 * The cue sheet: every sound that is neither voice nor music, scene by scene. All moments come from the story's cues;
 * `loud` is the loudness of a sound's strongest tenth of a second, in LUFS, before the final mix.
 */
export interface Effects {
  /** The three things that land on the cat: nothing steps in front of them. */
  readonly hits: Bus;
  /** Everything else steps back while the voice speaks. */
  readonly others: Bus;
}

interface Desk {
  readonly hits: Stage;
  readonly others: Stage;
  readonly rand: Rand;
}

const SEED = 611;
const SWELL_S = 0.08;

/** A word pops up, and at `slip` its first letter turns into the wrong one. */
function word({ others }: Desk, from: number, slip: number, hz: number): void {
  if (from > SWELL_S) others.put(from - SWELL_S, swell(hz, SWELL_S), { loud: -33 });
  others.put(from, pop(hz), { loud: -22, room: -14 });
  others.put(slip, blip(), { loud: -22, pan: 0.35, room: -16 });
}

function washbasin(desk: Desk): void {
  const { hits, others, rand } = desk;
  word(desk, SINK.from, SINK.slip, 470);
  const fall = SINK.hit - SINK.whistle;
  others.put(SINK.whistle, slideWhistle(fall, fall, rand), { loud: -17, room: -15 });
  hits.put(SINK.hit, basin(rand), { loud: -5, room: -15 });
  others.put(SINK.hit + 0.05, boing(), { loud: -14, pan: 0.1, room: -18 });
  SINK.drips.forEach((at, i) => others.put(at, drip(1080 + 260 * i, rand), { loud: -18, pan: 0.25 - 0.5 * i, room: -7 }));
}

/** Beats of a small heart after the record has stopped, and how far apart they are. */
const HEART = { late: 0.3, beats: 3, every: 0.15 } as const;

function vet(desk: Desk): void {
  const { hits, others, rand } = desk;
  word(desk, VET.from, VET.slip, 525);
  // the "t" of "vet" is heard between the two strokes
  others.put(VET.panic, scratch(rand), { loud: -13, room: -20 });
  for (let i = 0; i < HEART.beats; i += 1) others.put(VET.panic + HEART.late + i * HEART.every, heartbeat(rand), { loud: -17 + i });
  others.put(VET.panic + HEART.late, chatter(VET.hit - VET.panic - HEART.late - 0.08, rand), { loud: -29, pan: -0.15, room: -14 });
  others.put(VET.hit - 0.15, swish(0.14, rand), { loud: -22, room: -14 });
  hits.put(VET.hit, cone(rand), { loud: -5.5, room: -17 });
  others.put(VET.hit + 0.1, plasticWobble(rand), { loud: -13, pan: 0.1, room: -16 });
  // a mew from the bottom of a plastic funnel
  others.put(VET.stare, bell(high(mew(0.3, 760, 0.9, rand), 520), 1180, 9, 3), { loud: -21, room: -13 });
  VET.drips.forEach((at) => others.put(at, dripOnPlastic(rand), { loud: -17, pan: -0.15, room: -11 }));
}

/** Nothing at all for a moment, so that the ground is really still when the whale arrives. */
const STILL_S = 0.045;

function shadow({ others, rand }: Desk): void {
  const { shadow: dark, lookUp, umbrella, hit } = WHALE;
  others.put(dark, wind(hit - STILL_S - dark, rand), { loud: -40 });
  for (const at of [dark + 0.14, lookUp + 0.32]) others.put(at, cricket(), { loud: -33, pan: 0.6, room: -8 });
  others.put(lookUp, gulp(rand), { loud: -20, room: -20 });
  const falling = lookUp + 0.15;
  others.put(falling, bombWhistle(hit - STILL_S - falling), { loud: -16, pan: -0.1, room: -12 });
  others.put(falling, rumble(hit - STILL_S - falling, rand), { loud: -13 });
  others.put(umbrella, tinyUmbrella(rand), { loud: -18, pan: -0.25, room: -16 });
}

function whale(desk: Desk): void {
  const { hits, others, rand } = desk;
  const { from, slip, hit, grin, spout: blow, flag } = WHALE;
  word(desk, from, slip, 590);
  shadow(desk);
  hits.put(hit, whaleBoom(rand), { loud: -4, room: -13 });
  // earth and flowers come down again, first the many small pieces
  for (let i = 0; i < 26; i += 1) {
    const late = 0.14 + 1.15 * rand() ** 1.3;
    others.put(hit + late, clod(rand), { loud: -19 - 12 * late * rand() - 4 * rand(), pan: 1.6 * (rand() - 0.5), room: -16 });
  }
  others.put(grin, whaleSong(0.5, rand), { loud: -13, room: -12 });
  others.put(blow, spout(0.5, rand), { loud: -17, room: -15 });
  for (let i = 0; i < 9; i += 1) others.put(blow + 0.2 + 0.055 * i + 0.03 * rand(), drip(1700 + 1500 * rand(), rand), { loud: -27 - 0.6 * i, pan: 1.2 * (rand() - 0.5), room: -10 });
  [0, 0.115, 0.23].forEach((late, i) => others.put(flag + late, squeak(i), { loud: -21, pan: 0.3, room: -16 }));
  // "well done", says a very small trombone
  others.put(flag + 0.42, wah(293.66, 0.17, 0), { loud: -17, pan: 0.15, room: -13 });
  others.put(flag + 0.61, wah(277.18, 0.44, 1.2), { loud: -17, pan: 0.15, room: -13 });
}

function lesson({ others, rand }: Desk): void {
  const [from, to] = LESSON.hiss;
  others.put(from, tongue(to - from, rand), { loud: -19 });
  others.put(LESSON.gold, ding(rand), { loud: -14, pan: 0.15, room: -9 });
}

function flight({ others, rand }: Desk): void {
  const { leap: up, coin: taken, land } = FLIGHT;
  others.put(up, leap(rand), { loud: -14, room: -13 });
  others.put(up + 0.35, shimmer(land - up - 0.6, rand), { loud: -25, room: -8 });
  others.put(taken, coin(rand), { loud: -15, pan: 0.2, room: -11 });
  others.put(land, softLanding(rand), { loud: -13, room: -18 });
}

function ending({ others, rand }: Desk): void {
  others.put(PHONE.tap, tap(), { loud: -15, room: -20 });
  others.put(END.title, titleHit(rand), { loud: -13, room: -14 });
  others.put(END.link, pop(620), { loud: -17, room: -14 });
  // the same whistle as at the start, only from higher up: the reel ends while it is still falling
  const heard = DURATION - END.whistle;
  others.put(END.whistle, slideWhistle(heard + 0.2, heard, rand), { loud: -15, room: -15 });
  others.put(END.notice, mew(0.2, 690, 1.5, rand), { loud: -21, pan: -0.1, room: -16 });
}

export function effects(): Effects {
  const desk: Desk = { hits: new Stage(), others: new Stage(), rand: rng(SEED) };
  for (const scene of [washbasin, vet, whale, lesson, flight, ending]) scene(desk);
  return { hits: desk.hits.sum(), others: desk.others.sum() };
}
