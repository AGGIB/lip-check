import { CALM, deg, STAND, type Face } from '../cat/rig';
import { BONE_NAMES, type Bone } from '../cat/shape';
import { lerp, ramp } from '../engine/motion';
import type { Vec3 } from '../engine/sdf';

/** The cat's repertoire: how he stands and what his face can say. */
export type Bones = Readonly<Partial<Record<Bone, Vec3>>>;

const list = (a: readonly number[], b: readonly number[], k: number): readonly number[] => a.map((v, i) => lerp(v, b[i]!, k));

export function mixFace(a: Face, b: Face, k: number): Face {
  if (k <= 0) return a;
  if (k >= 1) return b;
  return {
    lids: list(a.lids, b.lids, k) as unknown as Face['lids'],
    low: list(a.low, b.low, k) as unknown as Face['low'],
    look: list(a.look, b.look, k) as unknown as Face['look'],
    iris: lerp(a.iris, b.iris, k),
    wide: lerp(a.wide, b.wide, k),
    brows: list(a.brows, b.brows, k) as unknown as Face['brows'],
    smile: lerp(a.smile, b.smile, k),
    frown: lerp(a.frown, b.frown, k),
    straight: lerp(a.straight, b.straight, k),
    jaw: list(a.jaw, b.jaw, k) as unknown as Face['jaw'],
    inside: list(a.inside, b.inside, k) as unknown as Face['inside'],
    blush: lerp(a.blush, b.blush, k),
    grin: lerp(a.grin, b.grin, k),
    wince: lerp(a.wince, b.wince, k),
  };
}

const ZERO: Vec3 = [0, 0, 0];
export function mixBones(a: Bones, b: Bones, k: number): Bones {
  if (k <= 0) return a;
  if (k === 1) return b;
  return Object.fromEntries(BONE_NAMES.filter((n) => a[n] || b[n]).map((n) => [n, list(a[n] ?? ZERO, b[n] ?? ZERO, k)])) as Bones;
}
/** Turns some joints a little further than the pose has them. */
export const nudge = (bones: Bones, more: Bones): Bones =>
  Object.fromEntries(BONE_NAMES.filter((n) => bones[n] || more[n]).map((n) => [n, [0, 1, 2].map((i) => (bones[n]?.[i] ?? 0) + (more[n]?.[i] ?? 0))])) as Bones;

/** Lids go down and up again at the given moments. */
export function blink(face: Face, t: number, times: readonly number[], length = 0.17): Face {
  const shut = Math.max(0, ...times.map((at) => 1 - Math.abs(2 * ramp(t, at, at + length) - 1)));
  if (shut <= 0) return face;
  const open = 1 - Math.min(1, shut * 1.5);
  return { ...face, lids: [face.lids[0] * open, face.lids[1] * open] };
}

export const FACES = {
  happy: CALM,
  /** Laughing with his eyes shut. */
  beaming: { ...CALM, lids: [0, 0], low: [1, 1], brows: [0.055, 0, 0.055, 0], smile: 1, jaw: [0.112, 0.05, 0, 0], inside: [0.5, 0, 1, 0], blush: 0.9, grin: 1 },
  joy: { ...CALM, iris: 1.12, wide: 1.06, low: [0.16, 0.16], brows: [0.05, 0, 0.05, 0], smile: 1, jaw: [0.108, 0.048, 0, 0], inside: [0.5, 0, 1, 0], blush: 0.8, grin: 1 },
  huh: { ...CALM, smile: 0, straight: 0.4, brows: [0.045, 0, 0.02, 0], look: [0, 0.03] },
  worried: { ...CALM, wide: 1.14, iris: 0.8, brows: [0.05, 0.3, 0.05, 0.3], smile: 0, frown: 0.8, look: [0, 0.045] },
  /** What did I do to deserve this. */
  deadpan: { ...CALM, lids: [0.5, 0.5], smile: 0, straight: 0.55, frown: 0.25, brows: [-0.028, 0, -0.028, 0] },
  squeezed: { ...CALM, lids: [0, 0], low: [0.25, 0.25], smile: 0, frown: 1, brows: [-0.035, -0.4, -0.035, -0.4], wince: 1 },
  horror: { ...CALM, wide: 1.3, iris: 0.46, brows: [0.075, 0.42, 0.075, 0.42], smile: 0, jaw: [0.082, 0.066, 0.25, 0], inside: [0.8, 0.6, 1, 0] },
  tongue: { ...CALM, lids: [0.92, 0.92], brows: [0.035, 0, 0.035, 0], jaw: [0.1, 0.04, 0.55, 0], inside: [1, 1, 0, 1], smile: 0 },
  /** Save me. */
  begging: { ...CALM, iris: 1.2, wide: 1.1, brows: [0.04, 0.42, 0.04, 0.42], smile: 0, frown: 0.55, blush: 0.5, look: [0, 0.012] },
} as const satisfies Readonly<Record<string, Face>>;

const EARS_FLAT: Bones = { earL: deg(6, 0, -58), earR: deg(6, 0, 58) };
export const EARS = {
  /** Under the washbasin they have nowhere to go but sideways. */
  pressed: { earL: deg(10, 0, -66), earR: deg(10, 0, 66) },
  afraid: EARS_FLAT,
  up: { earL: deg(4, 0, 6), earR: deg(4, 0, -6) },
} as const satisfies Readonly<Record<string, Bones>>;

export const STANCE = {
  stand: STAND.bones,
  hang: { ...STAND.bones, armL: deg(4, 0, -70), armR: deg(4, 0, 70), foreL: deg(0, -8, -6), foreR: deg(0, 8, 6) },
  wave: { ...STAND.bones, armL: deg(0, -20, 4), foreL: deg(0, -6, 62), head: deg(0, 0, -7) },
  /** Both paws on the cheeks. */
  scream: { ...STAND.bones, armL: deg(0, -52, 38), armR: deg(0, 52, -38), foreL: deg(0, -8, 14), foreR: deg(0, 8, -14), head: deg(-4) },
  shield: { ...STAND.bones, armL: deg(4, 0, -66), armR: deg(0, 14, 2), foreR: deg(0, 4, -58), handR: deg(0, 0, 0) },
  cheer: { ...STAND.bones, armL: deg(0, -12, 48), armR: deg(0, 12, -48), foreL: deg(0, 0, 22), foreR: deg(0, 0, -22), head: deg(-6) },
  /** One paw up: listen carefully. */
  teach: { ...STAND.bones, armL: deg(0, -40, 26), foreL: deg(0, -10, 44), armR: deg(6, 0, 62) },
  beg: { ...STAND.bones, armL: deg(0, -72, -2), foreL: deg(0, -48, 16), armR: deg(0, 72, 2), foreR: deg(0, 48, -16), head: deg(-3) },
  /** Arms first, like in the game. */
  fly: {
    armL: deg(0, -18, 72),
    armR: deg(0, 18, -72),
    foreL: deg(0, 0, 8),
    foreR: deg(0, 0, -8),
    legL: deg(18, 0, 5),
    legR: deg(30, 0, -5),
    footL: deg(38),
    footR: deg(38),
    head: deg(-54),
    tail1: deg(-16, 10),
    tail2: deg(12, 8),
    tail3: deg(16, 0),
    tail4: deg(14, -6),
    tail5: deg(10, -6),
  },
  /** Hanging on an edge by the paws. */
  peek: { ...STAND.bones, armL: deg(0, -44, 34), armR: deg(0, 44, -34), foreL: deg(0, -30, -20), foreR: deg(0, 30, 20), handL: deg(0, -20, -40), handR: deg(0, 20, 40), head: deg(9) },
  /** Flat on the belly, chin on the road. */
  flat: { head: deg(-84), armL: deg(0, 0, 30), foreL: deg(0, 0, 30), armR: deg(0, 0, -40), foreR: deg(0, 0, -30), legL: deg(4, 0, 14), legR: deg(4, 0, -14), tail1: deg(-78), tail2: deg(0), tail3: deg(0), tail4: deg(0), tail5: deg(0) },
} as const satisfies Readonly<Record<string, Bones>>;

/** He breathes, his tail thinks for itself. */
export function alive(bones: Bones, t: number, much = 1): Bones {
  const s = (speed: number, shift: number): number => Math.sin(t * speed + shift) * much;
  return nudge(bones, {
    chest: deg(0.8 * s(2.6, 0), 0, 0),
    head: deg(1.1 * s(2.6, 0.7), 1.6 * s(1.3, 0.4), 1.2 * s(1.7, 1.9)),
    earL: deg(0, 0, 1.5 * s(2.1, 0.3)),
    earR: deg(0, 0, -1.5 * s(2.4, 1.3)),
    tail1: deg(0, 7 * s(3.1, 0), 0),
    tail2: deg(0, 9 * s(3.1, -0.6), 0),
    tail3: deg(0, 11 * s(3.1, -1.2), 0),
    tail4: deg(0, 12 * s(3.1, -1.8), 0),
    tail5: deg(0, 12 * s(3.1, -2.4), 0),
  });
}

/** Squashed by a blow, then springing back: 1 is himself. */
export const squash = (age: number, depth: number, perSecond = 3.1, fade = 0.19): number => (age < 0 ? 1 : 1 - depth * Math.exp(-age / fade) * Math.cos(age * perSecond * 2 * Math.PI));
