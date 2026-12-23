import { Bone as Joint, BufferAttribute, Euler, Group, InstancedBufferAttribute, InstancedBufferGeometry, MeshBasicMaterial, Skeleton, SkinnedMesh, BufferGeometry, Matrix4 } from 'three';
import type { Vec3 } from '../engine/sdf';
import { coatMaterial, faceUniforms } from './paint';
import { BONE_NAMES, BONES, bodySkin, headSkin, type Bone, type Skin } from './shape';

export interface Face {
  /** 1 open, 0 shut: his left, his right. */
  readonly lids: readonly [number, number];
  readonly low: readonly [number, number];
  readonly look: readonly [number, number];
  readonly iris: number;
  readonly wide: number;
  /** Height and tilt of both brows; a positive tilt lifts the inner ends: worry. */
  readonly brows: readonly [number, number, number, number];
  readonly smile: number;
  readonly frown: number;
  readonly straight: number;
  readonly jaw: readonly [number, number, number, number];
  readonly inside: readonly [number, number, number, number];
  readonly blush: number;
  /** 1 turns the open mouth into a laugh. */
  readonly grin: number;
  /** Above a half the eyes are squeezed into > and <. */
  readonly wince: number;
}

export interface Pose {
  readonly at: Vec3;
  /** Turns of the whole cat: forwards, around, sideways. */
  readonly turn: Vec3;
  /** Below 1 he is squashed, above 1 stretched; his volume stays. */
  readonly stretch: number;
  readonly bones: Readonly<Partial<Record<Bone, Vec3>>>;
  readonly face: Face;
}

export const CALM: Face = { lids: [1, 1], low: [0, 0], look: [0, 0], iris: 1, wide: 1, brows: [0, 0, 0, 0], smile: 1, frown: 0, straight: 0, jaw: [0, 0, 0, 0], inside: [0, 0, 1, 0], blush: 0, grin: 0, wince: 0 };

const D = Math.PI / 180;
/** Degrees, because poses are written by hand. */
export const deg = (x: number, y = 0, z = 0): Vec3 => [x * D, y * D, z * D];

export const STAND: Pose = {
  at: [0, 0, 0],
  turn: [0, 0, 0],
  stretch: 1,
  bones: {
    armL: deg(8, 0, -58),
    foreL: deg(0, -14, -10),
    armR: deg(8, 0, 58),
    foreR: deg(0, 14, 10),
    tail1: deg(12, 34),
    tail2: deg(30, 20),
    tail3: deg(34, 6),
    tail4: deg(24, -8),
    tail5: deg(10, -14),
  },
  face: CALM,
};

function geometryOf(skin: Skin, layers: number): BufferGeometry {
  const geometry = layers > 0 ? new InstancedBufferGeometry() : new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(skin.positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(skin.normals, 3));
  geometry.setAttribute('skinIndex', new BufferAttribute(skin.bones, 4));
  geometry.setAttribute('skinWeight', new BufferAttribute(skin.pulls, 4));
  geometry.setIndex(new BufferAttribute(skin.index, 1));
  if (geometry instanceof InstancedBufferGeometry) {
    // From the outside in: what is hidden behind the outer hairs is not painted twice.
    geometry.setAttribute('layer', new InstancedBufferAttribute(Float32Array.from({ length: layers + 1 }, (_, i) => i / layers), 1));
    geometry.instanceCount = layers + 1;
  }
  return geometry;
}

export interface CatOptions {
  readonly cell: number;
  readonly fur: number;
  readonly layers: number;
}

export class Cat {
  readonly group = new Group();
  readonly joints: Readonly<Record<Bone, Joint>>;
  readonly skeleton: Skeleton;
  private readonly face = faceUniforms();

  constructor({ cell, fur, layers }: CatOptions) {
    const joints = Object.fromEntries(BONE_NAMES.map((name) => [name, new Joint()])) as Record<Bone, Joint>;
    this.joints = joints;
    for (const name of BONE_NAMES) {
      const { at, of } = BONES[name];
      const from: Vec3 = of ? BONES[of as Bone].at : [0, 0, 0];
      joints[name].position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
      joints[name].rotation.order = 'ZYX';
      (of ? joints[of as Bone] : this.group).add(joints[name]);
    }
    this.group.updateMatrixWorld(true);
    this.skeleton = new Skeleton(BONE_NAMES.map((name) => joints[name]));

    for (const [part, skin] of [['body', bodySkin(cell)], ['head', headSkin(cell * 0.85)]] as const) {
      const coat = new SkinnedMesh(geometryOf(skin, layers), coatMaterial({ part, face: this.face, fur }));
      coat.receiveShadow = true;
      // The shadow is thrown by the skin alone, a hundred hairs deep would take as long as the picture itself.
      const caster = new SkinnedMesh(geometryOf(skin, 0), new MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
      caster.castShadow = true;
      for (const mesh of [coat, caster]) {
        mesh.frustumCulled = false;
        mesh.bind(this.skeleton, new Matrix4());
        mesh.bindMode = 'attached';
        this.group.add(mesh);
      }
    }
  }

  pose({ at, turn, stretch, bones, face }: Pose): void {
    this.group.position.set(...at);
    this.group.rotation.copy(new Euler(turn[0], turn[1], turn[2], 'YXZ'));
    const wide = 1 / Math.sqrt(stretch);
    this.group.scale.set(wide, stretch, wide);
    for (const name of BONE_NAMES) {
      const [x, y, z] = bones[name] ?? [0, 0, 0];
      this.joints[name].rotation.set(x, y, z, 'ZYX');
    }
    const f = this.face;
    f.lids.value.set(face.lids[0], face.lids[1], face.low[0], face.low[1]);
    f.gaze.value.set(face.look[0], face.look[1], face.iris, face.wide);
    f.brows.value.set(...face.brows);
    const open = Math.min(1, face.jaw[1] / 0.02);
    f.line.value.set(face.smile, face.frown, face.straight, 1 - open);
    f.jaw.value.set(...face.jaw);
    f.inside.value.set(...face.inside);
    f.blush.value = face.blush;
    f.grin.value = face.grin;
    f.wince.value = face.wince;
  }
}
