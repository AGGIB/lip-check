import { Color, Group, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3, type BufferGeometry, type Material } from 'three';
import { geometryOf, paint } from '../engine/clay';
import { lerp } from '../engine/motion';
import { dice, noise2 } from '../engine/noise';
import { ball, carve, egg, flat, limb, melt, placed, solid, type Sdf, type Vec3 } from '../engine/sdf';
import { groundAt, offRoad, roadAt } from './land';

/** Tulips, daisies, spruces and pebbles, sown by the same dice every time. */
interface Seed {
  readonly at: Vec3;
  readonly turn: number;
  readonly lean: number;
  readonly size: number;
  readonly color?: Color;
}

function sow(geometry: BufferGeometry, material: Material, seeds: readonly Seed[]): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, seeds.length);
  const [matrix, up, axis, turn, lean, size] = [new Matrix4(), new Vector3(0, 1, 0), new Vector3(1, 0, 0), new Quaternion(), new Quaternion(), new Vector3()];
  seeds.forEach((seed, i) => {
    turn.setFromAxisAngle(up, seed.turn).multiply(lean.setFromAxisAngle(axis, seed.lean));
    mesh.setMatrixAt(i, matrix.compose(new Vector3(...seed.at), turn, size.setScalar(seed.size)));
    if (seed.color) mesh.setColorAt(i, seed.color);
  });
  [mesh.castShadow, mesh.receiveShadow, mesh.frustumCulled] = [true, true, false];
  return mesh;
}

/** Tries places until enough of them are good. */
function places(count: number, seed: number, pick: (chance: () => number) => readonly [number, number], good: (x: number, z: number, chance: () => number) => boolean): readonly (readonly [number, number])[] {
  const chance = dice(seed);
  const found: (readonly [number, number])[] = [];
  for (let i = 0; i < count * 40 && found.length < count; i += 1) {
    const [x, z] = pick(chance);
    if (good(x, z, chance)) found.push([x, z]);
  }
  return found;
}

const PETAL_COLORS = ['#e8322f', '#f0503a', '#ff8a2b', '#ffc93a', '#f27ba0', '#e8322f'].map((c) => new Color(c));

/** Between the road's edge and a camera that stands low in front of the meadow. */
const inTheWay = ({ at: [x, , z] }: Seed): boolean => z > 0.9 && Math.abs(x) < 6;

function tulips(): { readonly meshes: readonly InstancedMesh[]; readonly behind: number } {
  const petal = (turn: number): Sdf => placed(flat(egg([0, 0.095, 0], [0.062, 0.115, 0.036]), 1), [0, 0.42, 0], [0.22, turn, 0]);
  const outer = [0, 1, 2].map((i) => {
    const a = (i / 3) * 2 * Math.PI;
    return placed(petal(0), [Math.sin(a) * 0.036, 0, Math.cos(a) * 0.036], [0, a, 0]);
  });
  const inner = [0, 1, 2].map((i) => {
    const a = ((i + 0.5) / 3) * 2 * Math.PI;
    return placed(petal(0), [Math.sin(a) * 0.024, 0.006, Math.cos(a) * 0.024], [0, a, 0]);
  });
  const cup = melt(0.012, egg([0, 0.475, 0], [0.066, 0.075, 0.066]), ...outer, ...inner);
  const leaf = (side: number): Sdf => placed(flat(limb([0, 0, 0], [0.02, 0.3, 0], 0.035, 0.006), 0.22), [side * 0.02, 0.01, 0], [0.12, side * 1.2, -side * 0.34]);
  const green = melt(0.015, limb([0, 0, 0], [0, 0.44, 0], 0.013, 0.011), leaf(1), leaf(-1));
  const cupGeometry = geometryOf(solid(cup, [-0.16, 0.36, -0.16], [0.16, 0.68, 0.16], 0.0105));
  const greenGeometry = geometryOf(solid(green, [-0.2, -0.02, -0.2], [0.2, 0.47, 0.2], 0.0105));
  const chance = dice(5);
  const spots = places(230, 21, (c) => {
    const z = lerp(7.5, -20, c() ** 1.25);
    return [roadAt(z) + (c() < 0.5 ? -1 : 1) * lerp(1.15, 5.5, c() ** 1.7), z];
  }, (x, z, c) => offRoad(x, z) > 0.12 && noise2(x * 0.7 + 9, z * 0.7) > 0.36 + 0.3 * c());
  const sown = spots.map(([x, z]): Seed => ({ at: [x, groundAt(x, z) - 0.02, z], turn: chance() * 6.28, lean: 0.16 * chance(), size: lerp(0.75, 1.15, chance()), color: PETAL_COLORS[Math.floor(chance() * PETAL_COLORS.length)]! }));
  // Those that can stand in the way come last, so that they can be left out.
  const seeds = [...sown.filter((s) => !inTheWay(s)), ...sown.filter(inTheWay)];
  const meshes = [sow(cupGeometry, paint('#ffffff', 0.42, { wrap: 0.45 }), seeds), sow(greenGeometry, paint('#5c9c33', 0.6, { wrap: 0.4 }), seeds.map(({ color: _color, ...rest }) => rest))];
  return { meshes, behind: seeds.filter((s) => !inTheWay(s)).length };
}

function daisies(): readonly InstancedMesh[] {
  const petals = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * 2 * Math.PI;
    return placed(egg([0.034, 0, 0], [0.026, 0.006, 0.0125]), [0, 0.2, 0], [0, a, 0.16]);
  });
  const white = geometryOf(solid(melt(0.004, ...petals), [-0.07, 0.17, -0.07], [0.07, 0.23, 0.07], 0.0062));
  const heart = geometryOf(solid(egg([0, 0.203, 0], [0.017, 0.012, 0.017]), [-0.03, 0.18, -0.03], [0.03, 0.225, 0.03], 0.0065));
  const chance = dice(8);
  const spots = places(420, 33, (c) => [lerp(-6, 6, c()), lerp(8, -13, c())], (x, z, c) => offRoad(x, z) > 0.1 && noise2(x * 0.9 + 30, z * 0.9 + 4) > 0.45 + 0.2 * c());
  const seeds = spots.map(([x, z]): Seed => ({ at: [x, groundAt(x, z), z], turn: chance() * 6.28, lean: 0.35 * chance(), size: lerp(0.8, 1.35, chance()) }));
  return [sow(white, paint('#fffdf5', 0.6, { wrap: 0.5 }), seeds), sow(heart, paint('#ffc021', 0.6, { wrap: 0.3 }), seeds)];
}

function spruces(): readonly InstancedMesh[] {
  // Skirts of branches, each one wider than the one above, hollow from below.
  const skirt = (y: number, r: number, h: number): Sdf => carve(0.05, limb([0, y + r * 0.35, 0], [0, y + h, 0], r, 0.05), ball([0, y - r * 0.55, 0], r * 1.02));
  const crown = melt(0.05, skirt(0.55, 0.95, 1.55), skirt(1.25, 0.78, 1.35), skirt(1.9, 0.6, 1.2), skirt(2.5, 0.4, 1.05));
  const ragged: Sdf = (x, y, z) => crown(x, y, z) + 0.035 * Math.sin(Math.atan2(z, x) * 13 + y * 5) + 0.018 * Math.sin(Math.atan2(z, x) * 29 - y * 11);
  const needles = geometryOf(solid(ragged, [-1.2, 0.1, -1.2], [1.2, 3.75, 1.2], 0.075));
  const trunk = geometryOf(solid(limb([0, -0.2, 0], [0, 0.9, 0], 0.15, 0.11), [-0.25, -0.4, -0.25], [0.25, 1.1, 0.25], 0.07));
  const chance = dice(3);
  const spots = places(95, 13, (c) => {
    const z = lerp(-11, -58, c() ** 0.8);
    return [(c() < 0.5 ? -1 : 1) * lerp(3.4, 9 + 0.55 * -z, c()), z];
  }, (x, z) => offRoad(x, z) > 1.6 && Math.hypot(x + 3.6, z + 9.5) > 3.2 && Math.hypot(x - 5.2, z + 17) > 3.4);
  const seeds = spots.map(([x, z]): Seed => ({ at: [x, groundAt(x, z) - 0.05, z], turn: chance() * 6.28, lean: 0.03 * chance(), size: lerp(0.85, 1.5, chance()), color: new Color('#3f7f63').lerp(new Color('#5fa06c'), chance()) }));
  return [sow(needles, paint('#ffffff', 0.85, { wrap: 0.3 }), seeds), sow(trunk, paint('#8a5a34', 0.9), seeds.map(({ color: _color, ...rest }) => rest))];
}

function pebbles(): InstancedMesh {
  const stone = geometryOf(solid(egg([0, 0.01, 0], [0.05, 0.026, 0.038]), [-0.07, -0.03, -0.06], [0.07, 0.05, 0.06], 0.012));
  const chance = dice(17);
  const spots = places(150, 41, (c) => {
    const z = lerp(8, -14, c());
    return [roadAt(z) + lerp(-1.15, 1.15, c()), z];
  }, (x, z) => offRoad(x, z) < 0.05 && Math.hypot(x, z) > 0.55);
  return sow(stone, paint('#ffffff', 0.85), spots.map(([x, z]): Seed => ({ at: [x, groundAt(x, z), z], turn: chance() * 6.28, lean: 0, size: lerp(0.35, 1.15, chance() ** 2), color: new Color('#e8cfa6').lerp(new Color('#b89f86'), chance()) })));
}

/** Fat morning clouds, far behind the mountains' feet. */
function clouds(): Group {
  const white = paint('#eef3ff', 1, { wrap: 0.8, emissive: '#e9f1ff', emissiveIntensity: 0.42, fog: false });
  const puff = (seed: number): Sdf => {
    const chance = dice(seed);
    // A flat row of big balls, smaller ones heaped on them.
    const row = Array.from({ length: 7 }, (_, i): Sdf => {
      const x = lerp(-3.3, 3.3, i / 6);
      const r = lerp(0.72, 1.35, (1 - (x / 3.6) ** 2) * lerp(0.75, 1, chance()));
      return ball([x, r * 0.62, lerp(-0.4, 0.4, chance())], r);
    });
    const heap = Array.from({ length: 12 }, (): Sdf => {
      const x = lerp(-2.4, 2.4, chance());
      const r = lerp(0.42, 0.85, chance());
      return ball([x, lerp(1.0, 2.25, chance()) * (1 - (x / 3.6) ** 2), lerp(-0.2, 0.9, chance())], r);
    });
    return melt(0.16, ...row, ...heap);
  };
  const shapes = [2, 5, 9].map((seed) => geometryOf(solid(puff(seed), [-5.2, -1.2, -2.4], [5.2, 3.6, 2.6], 0.12)));
  const group = new Group();
  for (const [shape, x, y, z, size, turn] of [[0, -15, 25, -74, 2.3, 0.2], [1, 17, 32, -80, 2.7, -0.3], [2, 4, 44, -86, 2.4, 0.1], [1, -30, 38, -84, 2.2, 0.4], [0, 38, 21, -78, 2.2, 0.1]] as const) {
    const cloud = new Mesh(shapes[shape]!, white);
    cloud.position.set(x, y, z);
    cloud.scale.setScalar(size);
    cloud.rotation.y = turn;
    cloud.frustumCulled = false;
    group.add(cloud);
  }
  return group;
}

export interface Growth {
  readonly group: Group;
  readonly clouds: Group;
  /** Leaves out the tulips in front of a low camera. */
  readonly part: (open: boolean) => void;
}

export function growth(): Growth {
  const group = new Group();
  const { meshes, behind } = tulips();
  const all = meshes[0]!.count;
  group.add(...meshes, ...daisies(), ...spruces(), pebbles());
  return { group, clouds: clouds(), part: (open) => meshes.forEach((mesh) => (mesh.count = open ? behind : all)) };
}
