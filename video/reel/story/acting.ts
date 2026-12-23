import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { deg, type Face, type Pose } from '../cat/rig';
import { glide, go, inOutCubic, outBack, outCubic, ring, sway, track } from '../engine/motion';
import type { Vec3 } from '../engine/sdf';
import { END, FLIGHT, LESSON, PHONE, SINK, VET, WHALE } from './cues';
import { alive, blink, EARS, FACES, mixBones, mixFace, nudge, squash, STANCE, type Bones } from './poses';

/** What the cat does, moment by moment. */
type Step<T> = readonly [from: number, to: number, value: T];

/** Walks through a list of states; each one is reached between its two moments. */
const bonesAt = (t: number, first: Bones, steps: readonly Step<Bones>[]): Bones => steps.reduce((now, [a, b, next]) => mixBones(now, next, go(t, a, b)), first);
const faceAt = (t: number, first: Face, steps: readonly Step<Face>[]): Face => steps.reduce((now, [a, b, next]) => mixFace(now, next, go(t, a, b)), first);

const AT_HOME: Vec3 = [0, 0, 0];
const drips = (t: number, times: readonly number[]): number => times.reduce((s, at) => s + sway(t - at, 5, 0.12), 0);

function sinkFalls(t: number): Pose {
  const { notice, hit, stare } = SINK;
  const waving = nudge(STANCE.wave, { foreL: deg(0, 0, 20 * Math.sin(t * 11)) });
  const looking: Bones = nudge(STANCE.stand, { head: deg(-15), ...EARS.up });
  const braced: Bones = nudge(STANCE.stand, { head: deg(-19), armL: deg(0, 0, 22), armR: deg(0, 0, -22), ...EARS.afraid });
  const struck: Bones = { ...STANCE.stand, armL: deg(0, 0, 18), armR: deg(0, 0, -18), foreL: deg(0, 0, 24), foreR: deg(0, 0, -24), head: deg(9), ...EARS.pressed };
  const after: Bones = { ...STANCE.hang, head: deg(2, 0, 2), ...EARS.pressed };
  const bones = bonesAt(t, waving, [
    [notice - 0.12, notice + 0.14, STANCE.stand],
    [notice + 0.1, notice + 0.34, looking],
    [notice + 0.42, notice + 0.66, braced],
    [hit, hit + 0.035, struck],
    [hit + 0.1, hit + 0.42, after],
  ]);
  const drip = drips(t, SINK.drips);
  const face = faceAt(t, FACES.happy, [
    [notice - 0.04, notice + 0.1, FACES.huh],
    [notice + 0.4, notice + 0.62, FACES.worried],
    [hit - 0.03, hit, FACES.squeezed],
    [stare - 0.06, stare + 0.14, FACES.deadpan],
  ]);
  return {
    at: AT_HOME,
    turn: [0, 0.02 * sway(t - hit, 4, 0.3), 0],
    stretch: squash(t - hit, 0.45) * (1 - 0.05 * go(t, notice + 0.4, hit)),
    bones: nudge(alive(bones, t, t < hit ? 1 : 0.35), { head: deg(3 * drip, 0, 9 * sway(t - hit, 3.4, 0.28)) }),
    face: blink(face, t, [0.28, SINK.drips[0], SINK.drips[1]]),
  };
}

function vetComes(t: number): Pose {
  const { from, slip, panic, hit, stare, what } = VET;
  const bored: Bones = { ...STANCE.hang, head: deg(2, 0, 3), ...EARS.pressed };
  const heard: Bones = nudge(bored, { head: deg(-3, 0, -5) });
  const scream: Bones = { ...STANCE.scream, ...EARS.pressed };
  const caught: Bones = { ...bored, armL: deg(0, 0, 8), armR: deg(0, 0, -8), head: deg(8) };
  const bones = bonesAt(t, bored, [
    [slip + 0.02, slip + 0.16, heard],
    [panic, panic + 0.09, scream],
    [hit, hit + 0.04, caught],
    [hit + 0.12, hit + 0.42, bored],
    [what + 0.12, what + 0.32, nudge(bored, { head: deg(0, 0, 7) })],
  ]);
  const dart = track(t, [[panic + 0.12, 0], [panic + 0.2, -1, outCubic], [panic + 0.36, -1], [panic + 0.44, 1, outCubic], [panic + 0.6, 1], [panic + 0.68, 0, outCubic]]);
  const shiver = t > panic && t < hit ? Math.sin(t * 150) * 0.012 : 0;
  const face = faceAt(t, FACES.deadpan, [
    [slip + 0.03, slip + 0.12, { ...FACES.deadpan, lids: [0.85, 0.85], iris: 0.9 }],
    [panic, panic + 0.07, { ...FACES.horror, look: [0.05 * dart, 0] }],
    [hit - 0.02, hit + 0.01, FACES.squeezed],
    [stare - 0.05, stare + 0.16, FACES.deadpan],
    [what + 0.14, what + 0.28, { ...FACES.deadpan, brows: [0.05, 0, -0.03, 0], lids: [0.62, 0.46] }],
  ]);
  return {
    at: [shiver, 0, 0],
    turn: [0, 0, 0],
    stretch: squash(t - hit, 0.24, 3.6, 0.16) * (1 + 0.05 * go(t, panic, panic + 0.08, outBack) * (t < hit ? 1 : 0)),
    bones: nudge(alive(bones, t, 0.3), { head: deg(0, 15 * dart, 5 * sway(t - hit, 3.4, 0.22)) }),
    face: blink(face, t, [from + 0.32, what + 0.34, VET.drips[0]]),
  };
}

/** Where the cat lies after the whale: his face looks out from under its chin. */
const UNDER: Vec3 = [0, 0.03, 1.75];

function whaleLands(t: number): Pose {
  const { from, slip, shadow, lookUp, umbrella, hit, grin, spout, flag } = WHALE;
  if (t >= hit) {
    const out = go(t, hit + 0.42, hit + 0.62, outBack);
    const lifted = go(t, flag, flag + 0.28, outBack);
    const waving = Math.sin((t - flag) * 9) * go(t, flag + 0.25, flag + 0.4);
    const bones = mixBones(STANCE.flat, { ...STANCE.flat, armR: deg(-8, 0, 6 + 5 * waving), foreR: deg(0, 0, 12 + 6 * waving) }, lifted);
    const face = faceAt(t, FACES.squeezed, [[grin + 0.1, grin + 0.32, FACES.deadpan]]);
    return {
      at: [UNDER[0], UNDER[1], UNDER[2] - 0.95 * (1 - out)],
      turn: [Math.PI / 2, 0, 0],
      stretch: 1,
      bones: nudge(bones, { ...EARS.afraid, head: deg(0, 1.5 * Math.sin(t * 2), 0) }),
      face: blink(face, t, [spout + 0.42, flag + 0.5]),
    };
  }
  const bored: Bones = { ...STANCE.hang, head: deg(2, 0, 3), ...EARS.pressed };
  const up: Bones = nudge(bored, { head: deg(-19, 0, -3) });
  const ready: Bones = { ...STANCE.shield, head: deg(1, 0, -2), ...EARS.pressed };
  const bones = bonesAt(t, bored, [
    [lookUp, lookUp + 0.42, up],
    [umbrella - 0.24, umbrella - 0.02, ready],
  ]);
  const face = faceAt(t, FACES.deadpan, [
    [slip + 0.05, slip + 0.2, { ...FACES.deadpan, lids: [0.75, 0.75], look: [0, 0.03] }],
    [shadow + 0.12, shadow + 0.26, { ...FACES.deadpan, lids: [0.9, 0.9], look: [-0.045, -0.03] }],
    [shadow + 0.3, shadow + 0.42, { ...FACES.deadpan, lids: [0.95, 0.95], look: [0.045, -0.02] }],
    [lookUp + 0.05, lookUp + 0.4, { ...FACES.worried, iris: 0.6 }],
    [umbrella - 0.22, umbrella - 0.06, FACES.deadpan],
  ]);
  return { at: AT_HOME, turn: [0, 0, 0], stretch: 1 - 0.03 * sway(t - lookUp - 0.3, 3, 0.15), bones: alive(bones, t, 0.3), face: blink(face, t, [from + 0.2, slip + 0.12, umbrella + 0.42]) };
}

function lesson(t: number): Pose {
  const { from, show, hiss, say, gold } = LESSON;
  const teach = nudge(STANCE.teach, { ...EARS.up, foreL: deg(0, 0, 5 * Math.sin(t * 9)) });
  const listen: Bones = { ...STANCE.stand, head: deg(0, 8, 9), ...EARS.up };
  const cheer: Bones = nudge(STANCE.cheer, { armL: deg(0, 0, 7 * Math.sin(t * 17)), armR: deg(0, 0, -7 * Math.sin(t * 17)) });
  const bones = bonesAt(t, STANCE.stand, [
    [from + 0.05, show, teach],
    [hiss[1], hiss[1] + 0.2, listen],
    [gold, gold + 0.16, cheer],
  ]);
  const face = faceAt(t, FACES.happy, [
    [show, show + 0.12, FACES.tongue],
    [hiss[1], hiss[1] + 0.12, { ...FACES.happy, brows: [0.03, 0, 0.03, 0], look: [0.03, 0.01] }],
    [gold, gold + 0.1, FACES.beaming],
  ]);
  const hop = t < gold ? 0 : Math.abs(Math.sin((t - gold) * 8.2)) * 0.16 * Math.exp(-(t - gold) / 0.55);
  return { at: [0, hop, 0], turn: [0, 0, 0], stretch: 1 + 0.35 * hop - 0.05 * ring(t - gold, 3.5, 0.18), bones: alive(bones, t), face: blink(face, t, [from + 0.12, say - 0.1]) };
}

/** Turns his head so that the face looks along `to` in the world, whatever the body does. */
function headTo(turn: Vec3, to: Vec3, up: Vec3): Vec3 {
  const body = new Quaternion().setFromEuler(new Euler(turn[0], turn[1], turn[2], 'YXZ'));
  const z = new Vector3(...to).normalize();
  const x = new Vector3(...up).cross(z).normalize();
  const want = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, z.clone().cross(x), z));
  const e = new Euler().setFromQuaternion(body.invert().multiply(want), 'ZYX');
  return [e.x, e.y, e.z];
}

/** Half of him: the path of a leap is the path of his middle. */
const MIDDLE = 0.95;

/** The leap over the washbasin, from left to right as in the game: quick off the ground, slow at the top. */
export function flightAt(t: number): Vec3 {
  const { from, leap, top, land } = FLIGHT;
  const x = glide(t, [[from - 0.2, -5.2], [from, -3.9], [leap, -2.35], [leap + 0.4, -0.95], [top, 0.02], [top + 0.55, 0.85], [land - 0.1, 2.35], [land + 0.15, 3.9]]);
  const y = glide(t, [[from, 0.98], [leap - 0.06, 0.9], [leap + 0.05, 1.12], [leap + 0.42, 2.12], [top, 2.46], [top + 0.55, 2.24], [land - 0.1, 1.2], [land, 0.95], [land + 0.15, 0.95]]);
  return [x, y, 0];
}

/** Gathers himself for a leap: lowest at `low`, then springs out of it. */
const crouch = (t: number, low: number): number => (t < low ? go(t, low - 0.12, low) : ring(t - low, 3, 0.09));

function flight(t: number): Pose {
  const { from, leap, top, land } = FLIGHT;
  const stride = Math.sin((t - from) * 26);
  const run: Bones = { ...STANCE.stand, armL: deg(0, -42 * stride, -46), armR: deg(0, -42 * stride, 46), legL: deg(44 * stride), legR: deg(-44 * stride), ...EARS.up };
  const flap = Math.sin(t * 6.5);
  const air: Bones = nudge(STANCE.fly, { armL: deg(0, 0, 5 * flap), armR: deg(0, 0, 4 * flap), legL: deg(9 * flap), legR: deg(-9 * flap), earL: deg(-20, 0, 6 * flap), earR: deg(-20, 0, 6 * flap), tail2: deg(0, 14 * Math.sin(t * 5)), tail3: deg(0, 18 * Math.sin(t * 5 - 0.6)), tail4: deg(0, 20 * Math.sin(t * 5 - 1.2)) });
  const off = go(t, leap - 0.04, leap + 0.16, outCubic) * (1 - go(t, land - 0.22, land - 0.02));
  const pitch = glide(t, [[from, 12], [leap - 0.05, 20], [leap + 0.3, 58], [top, 82], [top + 0.6, 97], [land - 0.18, 66], [land, 10], [land + 0.15, 8]]);
  const turn: Vec3 = [(pitch * Math.PI) / 180, 1.12, 0.12 * Math.sin((t - leap) * 2.1) * off];
  const bones = mixBones(run, air, off);
  const up = new Vector3(0, 1, 0).applyEuler(new Euler(turn[0], turn[1], turn[2], 'YXZ')).multiplyScalar(MIDDLE);
  const middle = flightAt(t);
  const gaze: Vec3 = [0.55, 0.06 + 0.1 * go(t, top - 0.3, top + 0.2), 1];
  const bliss = go(t, top - 0.12, top + 0.02) * (1 - go(t, top + 0.62, top + 0.76));
  return {
    at: [middle[0] - up.x, Math.max(0, middle[1] - up.y), middle[2] - up.z],
    turn,
    stretch: 1 - 0.2 * crouch(t, leap - 0.07) + 0.05 * off - 0.22 * ring(t - land, 3.2, 0.14) * (t >= land ? 1 : 0),
    bones: { ...bones, head: headTo(turn, gaze, [0.16, 1, 0]) },
    face: mixFace(FACES.joy, FACES.beaming, bliss),
  };
}

/** Behind the phone, chin over its upper edge. */
function onPhone(t: number, edge: number): Pose {
  const { from } = PHONE;
  const up = go(t, from + 0.3, from + 0.62, outBack);
  const sees = go(t, from + 1.0, from + 1.15);
  const face = mixFace({ ...FACES.happy, look: [0, -0.04], lids: [0.9, 0.9] }, { ...FACES.joy, look: [0, -0.034] }, sees);
  const lookOut = go(t, from + 1.75, from + 1.95);
  return {
    at: [0, edge - 1.12 - 1.35 * (1 - up), -0.42 - 0.65 * (1 - Math.min(1, up))],
    turn: [0, 0, 0],
    stretch: 1,
    bones: nudge(alive(STANCE.peek, t, 0.7), { head: deg(6 * (1 - lookOut) + 3 * sway(t - from - 1.05, 3, 0.3), 0, 5 * Math.sin(t * 2.6)) }),
    face: blink(mixFace(face, FACES.beaming, lookOut), t, [from + 0.75]),
  };
}

function ending(t: number): Pose {
  const { from, whistle, notice } = END;
  const beg = nudge(STANCE.beg, { foreL: deg(0, 0, 3 * Math.sin(t * 7)), foreR: deg(0, 0, -3 * Math.sin(t * 7)) });
  const up: Bones = nudge(beg, { head: deg(-17), ...EARS.afraid });
  const bones = bonesAt(t, beg, [[notice, notice + 0.22, up]]);
  const face = faceAt(t, FACES.begging, [[whistle + 0.08, whistle + 0.2, { ...FACES.begging, look: [0, 0.04] }], [notice, notice + 0.2, FACES.worried]]);
  return { at: AT_HOME, turn: [0, 0, 0], stretch: 1 - 0.05 * go(t, notice, notice + 0.5, inOutCubic), bones: alive(bones, t, 0.8), face: blink(face, t, [from + 0.35, from + 1.05], 0.24) };
}

export function actAt(t: number, phoneTop: number): Pose {
  if (t < VET.from) return sinkFalls(t);
  if (t < WHALE.from) return vetComes(t);
  if (t < LESSON.from) return whaleLands(t);
  if (t < FLIGHT.from) return lesson(t);
  if (t < PHONE.from) return flight(t);
  if (t < END.from) return onPhone(t, phoneTop);
  return ending(t);
}
