import { Bus, clap, hat, kick, rng } from '../../audio/synth';
import { BEAT, END, FLIGHT, LESSON, PHONE, SINK, VET, WHALE } from '../story/cues';
import { fade, layers, ramp, shape } from './dsp';
import { brass, cymbal, glock, pizzicato, shaker, snap, snare, strings, timpani, tuba, uprightBass } from './instruments';
import { Stage } from './stage';

/**
 * The music: a cat on tiptoe. One small figure (1, 3, raised 4, 5) sneaks in G minor and gets half a tone higher after
 * every accident: G, A flat, A. The lesson resolves the climb into B flat major, where the same figure turns bright and
 * the cat flies. At the end it sneaks off again and is cut before its last note.
 */
const rand = rng(20261223);

const hz = (key: number): number => 440 * 2 ** ((key - 69) / 12);
const [G4, Bb4] = [67, 70] as const;
/** Second eighths come late: that is the swing. */
const LATE = 0.6;
const swung = (beats: number): number => {
  const whole = Math.floor(beats + 1e-6);
  const rest = beats - whole;
  return (whole + (rest <= 0.5 ? rest * 2 * LATE : LATE + (rest - 0.5) * 2 * (1 - LATE))) * BEAT;
};

/** Where the music plays, and how fast it stops. In between there is none at all. */
const PLAYS = [
  { from: SINK.from, to: SINK.hit, stop: 0.008 },
  { from: VET.from, to: VET.panic, stop: 0.012 },
  { from: WHALE.from, to: WHALE.shadow, stop: 0.12 },
  { from: LESSON.from, to: END.whistle, stop: 0.01 },
] as const;

const PLUCK = { loud: -19, room: -13 } as const;
const BASS = { loud: -19, room: -24 } as const;

function pluck(stage: Stage, at: number, key: number, louder = 0, pan = 0.12): void {
  stage.put(at, pizzicato(hz(key), rand), { ...PLUCK, loud: PLUCK.loud + louder, pan });
}

function low(stage: Stage, at: number, key: number, seconds = 0.3, louder = 0): void {
  stage.put(at, uprightBass(hz(key), seconds + 0.12, rand), { ...BASS, loud: BASS.loud + louder, pan: -0.08 });
  stage.put(at, tuba(hz(key), seconds), { ...BASS, loud: BASS.loud - 2 + louder, pan: -0.2 });
}

const click = (stage: Stage, at: number, louder = 0, pan = 0.3): void => stage.put(at, snap(rand), { loud: -25 + louder, pan, room: -9 });

/** The tiptoe figure: three quick steps up, then the long one. */
function tiptoe(stage: Stage, from: number, root: number): void {
  [0, 3, 6].forEach((step, i) => pluck(stage, from + (i * BEAT) / 3, root + step, i - 1));
  pluck(stage, from + BEAT, root + 7, 2);
}

/** Bass on the beat, a finger snap on every second one, a small chord in between. */
function vamp(stage: Stage, from: number, root: number, beats: number, firstBeat = 0): void {
  for (let b = firstBeat; b < beats; b += 1) {
    const at = from + b * BEAT;
    low(stage, at, root - (b % 2 === 0 ? 24 : 17), 0.24, b % 2 === 0 ? 0 : -1);
    if (b % 2 === 1) click(stage, at);
    [3, 7].forEach((step, i) => pluck(stage, from + swung(b + 0.5) + i * 0.004, root - 12 + step, -7, -0.35));
  }
}

function sneaking(stage: Stage): void {
  tiptoe(stage, SINK.from, G4);
  vamp(stage, SINK.from, G4, 4);
  // he answers himself on the way down, until the basin comes
  ([[2, 6], [2.5, 7], [3, 3], [3.5, 0]] as const).forEach(([b, step]) => pluck(stage, SINK.from + swung(b), G4 + step, -1));
  tiptoe(stage, VET.from, G4 + 1);
  vamp(stage, VET.from, G4 + 1, 2);
  tiptoe(stage, WHALE.from, G4 + 2);
  vamp(stage, WHALE.from, G4 + 2, 2);
  low(stage, WHALE.from + 2 * BEAT, G4 + 2 - 24, 0.2);
}

/** Quiet broken chords under the lesson, nothing at all under the "th", then a run up into the flight. */
function lesson(stage: Stage): void {
  const at = (beats: number): number => LESSON.from + swung(beats);
  const bed: readonly (readonly [t: number, key: number])[] = [
    [at(0), 63], [at(0), 70], [at(0.5), 74], [at(1), 79], [at(1.5), 74],
    [at(2), 65], [at(2), 69], [at(2.5), 75],
    [LESSON.gold, 70], [LESSON.gold, 74], [LESSON.gold, 77],
  ];
  bed.forEach(([t, key], i) => {
    pluck(stage, t, key, -4, i % 2 === 0 ? -0.3 : 0.3);
    if (key > 70) stage.put(t, glock(hz(key + 12), 0.9), { loud: -31, pan: 0.4, room: -6 });
  });
  low(stage, at(0), 51, 0.5, -5);
  low(stage, at(2), 41, 0.3, -5);
  low(stage, LESSON.gold, 46, 0.35, -5);
  const run = [65, 67, 69, 70, 72, 74, 75, 76];
  const start = at(4);
  run.forEach((key, i) => {
    const t = start + (i * (FLIGHT.from - start)) / run.length;
    pluck(stage, t, key, -5 + i * 0.5, -0.4 + i * 0.1);
    stage.put(t, glock(hz(key + 12), 0.5), { loud: -30 + i * 0.6, pan: 0.4 - i * 0.05, room: -8 });
    stage.put(t, timpani(hz(41), rand), { loud: -32 + i * 1.5, room: -14 });
  });
  // a breath of cymbal that opens into the downbeat
  const swell = cymbal(rand, 0.6).toReversed();
  stage.put(FLIGHT.from - 0.6, fade(shape(swell, (t) => ramp(t, 0, 0.6)), 0.01, 0.01), { loud: -24, room: -12 });
}

const CHORDS = {
  Bb: [58, 65, 70, 74],
  Eb: [58, 67, 70, 75],
  F: [57, 65, 69, 72],
  Gm: [58, 65, 67, 74],
} as const;

function bow(stage: Stage, at: number, chord: readonly number[], seconds: number, loud: number): void {
  for (const [pan, shift] of [[-0.55, 0], [0.55, 0.011]] as const) {
    stage.put(at + shift, strings(chord.map(hz), seconds + 0.1, 0.09, 2600), { loud: loud - 3, pan, room: -11 });
  }
}

/** The melody of the flight: strings and bells in octaves. */
function sing(stage: Stage, at: number, key: number, seconds: number): void {
  stage.put(at, strings([hz(key), hz(key - 12)], seconds + 0.12, 0.05, 3400), { loud: -18.5, pan: 0.1, room: -9 });
  stage.put(at, glock(hz(key + 12)), { loud: -25, pan: -0.25, room: -7 });
}

function flying(stage: Stage): void {
  const at = (beats: number): number => FLIGHT.from + beats * BEAT;
  bow(stage, at(0), CHORDS.Bb, 2 * BEAT, -21);
  bow(stage, at(2), CHORDS.Eb, 2 * BEAT, -21);
  bow(stage, at(4), CHORDS.F, BEAT, -20);
  ([[at(0), 77, 0.22], [FLIGHT.leap, 82, 0.75], [at(2), 84, 0.18], [FLIGHT.top, 86, 0.75], [at(4), 84, 0.22], [at(4.5), 81, 0.22]] as const).forEach(([t, key, s]) => sing(stage, t, key, s));
  const horn = (t: number, chord: readonly number[], seconds: number, loud: number): void => stage.put(t, brass(chord.map(hz), seconds), { loud, pan: -0.15, room: -10 });
  horn(at(0), [58, 65, 70], 0.2, -20);
  horn(FLIGHT.leap, [58, 65, 70, 74], 0.7, -20);
  horn(at(4), [57, 60, 65, 69], 0.34, -21);
  for (const t of [at(0), FLIGHT.leap]) {
    stage.put(t, kick(), { loud: -19 });
    stage.put(t, timpani(hz(46), rand), { loud: -21, room: -12 });
    low(stage, t, 46, 0.24, -3);
  }
  stage.put(FLIGHT.leap, cymbal(rand, 1.6), { loud: -24, pan: 0.2, room: -12 });
  low(stage, at(2), 51, 0.7, -6);
  low(stage, at(4), 41, 0.24, -4);
  // the drums hold their breath while he hangs in the air, then roll into the phone
  const roll = 4;
  for (let i = 0; i < roll; i += 1) {
    const t = at(4) + ((PHONE.from - at(4)) * i) / roll;
    stage.put(t, snare(rand), { loud: -27 + i * 1.6, pan: 0.15, room: -14 });
    stage.put(t, timpani(hz(41), rand), { loud: -27 + i * 1.6, pan: -0.15, room: -14 });
  }
}

/** The figure again, in major, with a real beat under it. */
function playing(stage: Stage): void {
  const at = (beats: number): number => PHONE.from + swung(beats);
  const beats = Math.round((END.from - PHONE.from) / BEAT);
  const plan = [
    { chord: CHORDS.Bb, bass: 46, from: 0, to: 2 },
    { chord: CHORDS.Gm, bass: 43, from: 2, to: 3 },
    { chord: CHORDS.Eb, bass: 51, from: 3, to: 4 },
    { chord: CHORDS.F, bass: 41, from: 4, to: beats },
  ];
  for (const { chord, bass, from, to } of plan) {
    bow(stage, at(from), chord, (to - from) * BEAT, -23);
    for (let b = from; b < to; b += 1) {
      low(stage, at(b), bass, 0.22, -2);
      stage.put(at(b + 0.5), uprightBass(hz(bass + 12), 0.2, rand), { loud: -22, pan: -0.08 });
      stage.put(at(b + 0.5), brass(chord.slice(1).map(hz), 0.13), { loud: -24, pan: -0.3, room: -12 });
    }
  }
  for (let b = 0; b < beats; b += 1) {
    stage.put(at(b), kick(), { loud: -18 });
    // one clap is missing: the fingertip on the glass is heard in its place
    if (b % 2 === 1 && Math.abs(at(b) - PHONE.tap) > BEAT / 4) {
      stage.put(at(b), clap(rand), { loud: -22, pan: 0.08, room: -12 });
      click(stage, at(b), 1, -0.3);
    }
    stage.put(at(b), shaker(rand), { loud: -32, pan: 0.45 });
    stage.put(at(b + 0.5), layers([[0, shaker(rand)], [0, hat(rand, false), 0.3]]), { loud: -29, pan: 0.45 });
  }
  ([[0, 0], [0.5, 4], [1, 6], [1.5, 7], [2.5, 6], [3, 4], [3.5, 0], [4, 2], [4.5, 7]] as const).forEach(([b, step]) => {
    pluck(stage, at(b), Bb4 + step, 2, 0.15);
    stage.put(at(b), glock(hz(Bb4 + step + 24), 0.6), { loud: -30, pan: -0.35, room: -8 });
  });
}

function ending(stage: Stage): void {
  const harp = [58, 62, 65, 70, 74, 77];
  harp.forEach((key, i) => pluck(stage, END.from + ((END.title - END.from) * i) / harp.length, key, -3 + i * 0.5, -0.4 + i * 0.16));
  const tutti = [58, 62, 65, 70, 74, 79];
  bow(stage, END.title, tutti, 0.95, -19);
  stage.put(END.title, brass([58, 65, 70, 74].map(hz), 0.75), { loud: -18, pan: -0.1, room: -9 });
  ([[82, -0.3], [86, 0.3], [94, 0]] as const).forEach(([key, pan]) => stage.put(END.title, glock(hz(key), 1.2), { loud: -23, pan, room: -7 }));
  stage.put(END.title, kick(), { loud: -17 });
  stage.put(END.title, timpani(hz(46), rand), { loud: -18, room: -11 });
  stage.put(END.title, cymbal(rand, 1.4), { loud: -23, pan: 0.15, room: -12 });
  low(stage, END.title, 46, 0.5, -2);
  // and off he goes again
  vamp(stage, END.from, G4, 3, 1);
  tiptoe(stage, END.from + 2 * BEAT, G4);
}

export function music(): Bus {
  const stage = new Stage();
  sneaking(stage);
  lesson(stage);
  flying(stage);
  playing(stage);
  ending(stage);
  const bus = stage.sum();
  bus.shape((t) => Math.max(...PLAYS.map(({ from, to, stop }) => (t < from ? 0 : 1 - ramp(t, to - 0.002, to - 0.002 + stop)))));
  return bus;
}
