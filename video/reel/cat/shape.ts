import { ball, carve, egg, flat, limb, melt, placed, solid, type Sdf, type Solid, type Vec3 } from '../engine/sdf';

/**
 * The Oki cat as clay, measured on the pictures of okilang.app: two units from the feet to the top of the head, the head
 * almost half of that, no neck, stubby legs. He stands with his arms out; the poses are in story/poses.ts.
 */
export const BONES = {
  hips: { at: [0, 0.46, 0], of: null },
  chest: { at: [0, 0.8, 0], of: 'hips' },
  head: { at: [0, 1.1, 0], of: 'chest' },
  earL: { at: [0.36, 1.8, -0.02], of: 'head' },
  earR: { at: [-0.36, 1.8, -0.02], of: 'head' },
  armL: { at: [0.27, 0.96, 0.02], of: 'chest' },
  foreL: { at: [0.46, 0.94, 0.02], of: 'armL' },
  handL: { at: [0.64, 0.925, 0.02], of: 'foreL' },
  armR: { at: [-0.27, 0.96, 0.02], of: 'chest' },
  foreR: { at: [-0.46, 0.94, 0.02], of: 'armR' },
  handR: { at: [-0.64, 0.925, 0.02], of: 'foreR' },
  legL: { at: [0.215, 0.44, 0], of: 'hips' },
  footL: { at: [0.225, 0.14, 0], of: 'legL' },
  legR: { at: [-0.215, 0.44, 0], of: 'hips' },
  footR: { at: [-0.225, 0.14, 0], of: 'legR' },
  tail1: { at: [0, 0.36, -0.3], of: 'hips' },
  tail2: { at: [0, 0.34, -0.5], of: 'tail1' },
  tail3: { at: [0, 0.34, -0.7], of: 'tail2' },
  tail4: { at: [0, 0.34, -0.9], of: 'tail3' },
  tail5: { at: [0, 0.34, -1.1], of: 'tail4' },
} as const satisfies Record<string, { readonly at: Vec3; readonly of: string | null }>;

export type Bone = keyof typeof BONES;
export const BONE_NAMES = Object.keys(BONES) as readonly Bone[];

interface Lump {
  readonly bone: Bone;
  readonly shape: Sdf;
}

const mirror = (shape: Sdf): Sdf => (x, y, z) => shape(-x, y, z);
const sides = (make: (side: 'L' | 'R') => readonly Lump[]): readonly Lump[] => [...make('L'), ...make('R').map(({ bone, shape }) => ({ bone, shape: mirror(shape) }))];

const TORSO: readonly Lump[] = [
  { bone: 'hips', shape: egg([0, 0.665, 0.01], [0.43, 0.375, 0.365]) },
  { bone: 'chest', shape: egg([0, 0.93, 0], [0.335, 0.32, 0.285]) },
];

const ARMS = sides((s) => [
  { bone: `arm${s}`, shape: limb([0.24, 0.965, 0.02], [0.46, 0.94, 0.02], 0.14, 0.138) },
  { bone: `fore${s}`, shape: limb([0.46, 0.94, 0.02], [0.64, 0.925, 0.02], 0.138, 0.13) },
  { bone: `hand${s}`, shape: melt(0.045, egg([0.715, 0.92, 0.03], [0.155, 0.138, 0.145]), ball([0.818, 0.968, 0.075], 0.06), ball([0.845, 0.915, 0.06], 0.064), ball([0.818, 0.86, 0.04], 0.06), ball([0.715, 0.95, 0.155], 0.055)) },
]);

const LEGS = sides((s) => [
  { bone: `leg${s}`, shape: limb([0.2, 0.46, 0], [0.222, 0.16, 0], 0.195, 0.168) },
  { bone: `foot${s}`, shape: melt(0.045, egg([0.226, 0.092, 0.07], [0.168, 0.095, 0.215]), ball([0.142, 0.072, 0.24], 0.064), ball([0.23, 0.076, 0.268], 0.068), ball([0.318, 0.072, 0.235], 0.064)) },
]);

const TAIL: readonly Lump[] = [
  { bone: 'tail1', shape: limb([0, 0.37, -0.2], [0, 0.34, -0.5], 0.135, 0.115) },
  { bone: 'tail2', shape: limb([0, 0.34, -0.5], [0, 0.34, -0.7], 0.115, 0.112) },
  { bone: 'tail3', shape: limb([0, 0.34, -0.7], [0, 0.34, -0.9], 0.112, 0.114) },
  { bone: 'tail4', shape: limb([0, 0.34, -0.9], [0, 0.34, -1.1], 0.114, 0.12) },
  { bone: 'tail5', shape: limb([0, 0.34, -1.1], [0, 0.34, -1.26], 0.12, 0.118) },
];

const trunk = melt(0.22, ...TORSO.map((l) => l.shape));
const chainOf = (lumps: readonly Lump[], names: readonly string[]): Sdf => melt(0.04, ...lumps.filter((l) => names.includes(l.bone)).map((l) => l.shape));
const BODY_SHAPE = melt(
  0.1,
  melt(0.085, trunk, chainOf(LEGS, ['legL', 'footL']), chainOf(LEGS, ['legR', 'footR'])),
  chainOf(ARMS, ['armL', 'foreL', 'handL']),
  chainOf(ARMS, ['armR', 'foreR', 'handR']),
  chainOf(TAIL, ['tail1', 'tail2', 'tail3', 'tail4', 'tail5']),
);

/** The head: a dome over wide cheeks, flat enough in front for the face to be painted on. */
export const HEAD_AT: Vec3 = [0, 1.545, 0.02];
const [HX, HY, HZ] = HEAD_AT;
const SKULL: Sdf = melt(
  0.18,
  egg([HX, HY - 0.085, HZ + 0.005], [0.6, 0.385, 0.475]),
  egg([HX, HY + 0.105, HZ - 0.01], [0.485, 0.35, 0.43]),
  // Full cheeks and a broad chin.
  egg([HX, HY - 0.19, HZ + 0.01], [0.53, 0.285, 0.43]),
  // A hint of a muzzle, so that the nose has something to sit on.
  egg([HX, HY - 0.25, HZ + 0.3], [0.21, 0.13, 0.19]),
);

const EAR_FLAT = 0.52;
const ear = (r1: number, r2: number, tip: number): Sdf => flat(limb([0, 0, 0], [0.105, tip, 0], r1, r2), EAR_FLAT);
const EAR_AT: Vec3 = [0.372, 1.79, -0.01];
const EAR: Sdf = placed(carve(0.035, ear(0.212, 0.058, 0.33), placed(ear(0.142, 0.026, 0.25), [0.004, 0.01, 0.088])), EAR_AT, [-0.06, 0.18, -0.12]);

const HEAD_LUMPS: readonly Lump[] = [{ bone: 'head', shape: SKULL }, ...sides((s) => [{ bone: `ear${s}`, shape: EAR }])];
const HEAD_SHAPE = melt(0.07, SKULL, EAR, mirror(EAR));

export interface Skin extends Solid {
  /** Four bones per point, by their place in BONE_NAMES, and how much each of them pulls. */
  readonly bones: Uint16Array;
  readonly pulls: Float32Array;
}

/** Every point follows the lumps it is near to; `soft` is how far a joint reaches. */
function weigh({ positions }: Pick<Solid, 'positions'>, lumps: readonly Lump[], soft: number): Pick<Skin, 'bones' | 'pulls'> {
  const n = positions.length / 3;
  const bones = new Uint16Array(4 * n);
  const pulls = new Float32Array(4 * n);
  for (let v = 0; v < n; v += 1) {
    const [x, y, z] = [positions[3 * v]!, positions[3 * v + 1]!, positions[3 * v + 2]!];
    const near = lumps.map(({ bone, shape }) => ({ bone: BONE_NAMES.indexOf(bone), d: shape(x, y, z) })).sort((a, b) => a.d - b.d).slice(0, 4);
    const raw = near.map(({ d }) => Math.exp((near[0]!.d - d) / soft));
    const sum = raw.reduce((a, b) => a + b, 0);
    near.forEach(({ bone }, i) => {
      bones[4 * v + i] = bone;
      pulls[4 * v + i] = raw[i]! / sum;
    });
  }
  return { bones, pulls };
}

const skin = (shape: Sdf, lo: Vec3, hi: Vec3, cell: number, lumps: readonly Lump[], soft: number): Skin => {
  const mesh = solid(shape, lo, hi, cell);
  return { ...mesh, ...weigh(mesh, lumps, soft) };
};

const BODY_LUMPS: readonly Lump[] = [...TORSO, ...ARMS, ...LEGS, ...TAIL];
export const bodySkin = (cell: number): Skin => skin(BODY_SHAPE, [-1.1, -0.03, -1.42], [1.1, 1.33, 0.46], cell, BODY_LUMPS, 0.05);
export const headSkin = (cell: number): Skin => skin(HEAD_SHAPE, [-0.75, 1.0, -0.55], [0.75, 2.42, 0.62], cell, HEAD_LUMPS, 0.045);

/** Where a point of the face lies on the skull, seen from the front. */
export function onFace(x: number, y: number): Vec3 {
  let z = 0.9;
  for (let i = 0; i < 60; i += 1) z -= Math.max(SKULL(x, y, z), 0.0002) * 0.9;
  return [x, y, z];
}
