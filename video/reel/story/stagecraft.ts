import { Euler, Quaternion, Vector3, type Matrix4, type Object3D, type PerspectiveCamera } from 'three';
import { clamp, lerp, outCubic } from '../engine/motion';
import { dice } from '../engine/noise';
import type { Vec3 } from '../engine/sdf';
import type { Speck } from '../props/things';

/** Small physics written as functions of time, and ways to put things where the camera or a joint is. */
export const FRAME = { width: 1080, height: 1920 } as const;

export interface Spot {
  readonly at: Vector3;
  readonly turn: Quaternion;
  readonly pixelsPerUnit: number;
}

/** A point of the picture, in pixels of the frame, at a distance in front of the camera. */
export function spotAt(camera: PerspectiveCamera, px: number, py: number, depth: number): Spot {
  const half = depth * Math.tan((camera.fov * Math.PI) / 360);
  const [x, y] = [((2 * px) / FRAME.width - 1) * half * (FRAME.width / FRAME.height), (1 - (2 * py) / FRAME.height) * half];
  return { at: new Vector3(x, y, -depth).applyQuaternion(camera.quaternion).add(camera.position), turn: camera.quaternion.clone(), pixelsPerUnit: FRAME.height / 2 / half };
}

/** Puts a stiff thing on a joint: it follows the joint, but is not squashed with it. */
export function mount(thing: Object3D, joint: Matrix4, offset: Vec3, tilt: Vec3, size: number): void {
  const [at, turn, scale] = [new Vector3(), new Quaternion(), new Vector3()];
  joint.decompose(at, turn, scale);
  thing.position.set(...offset).applyMatrix4(joint);
  thing.quaternion.copy(turn).multiply(new Quaternion().setFromEuler(new Euler(tilt[0], tilt[1], tilt[2], 'YXZ')));
  thing.scale.setScalar(size);
}

const GRAVITY = 15;

/** Thrown at age 0, falls back to `floor` and stays there, lying the way `rest` says. */
export function thrown(thing: Object3D, age: number, from: Vector3, speed: Vec3, floor: number, start: Quaternion, rest: Vec3, spins: number): void {
  const [vx, vy, vz] = speed;
  const drop = Math.max(0, from.y - floor);
  const lands = (vy + Math.sqrt(vy * vy + 2 * GRAVITY * drop)) / GRAVITY;
  const a = clamp(age, 0, lands);
  // One little hop after landing.
  const hop = age > lands ? Math.max(0, 0.9 * (age - lands) - 4.5 * (age - lands) ** 2) : 0;
  thing.position.set(from.x + vx * a, from.y + vy * a - (GRAVITY / 2) * a * a + hop, from.z + vz * a);
  const k = a / lands;
  const end = new Quaternion().setFromEuler(new Euler(rest[0], rest[1], rest[2], 'YXZ'));
  const spin = new Quaternion().setFromAxisAngle(new Vector3(0.8, 0.2, 0.55).normalize(), (1 - k) * spins * 2 * Math.PI);
  thing.quaternion.copy(start).slerp(end, k).multiply(spin.slerp(new Quaternion(), k * k));
}

/** A ring of dust running out from a blow. */
export function dustRing(age: number, at: Vec3, reach: number, size: number, seed: number, count = 18): readonly Speck[] {
  if (age < 0 || age > 1.05) return [];
  const chance = dice(seed);
  return Array.from({ length: count }, (_, i): Speck => {
    const [r1, r2, r3] = [chance(), chance(), chance()];
    const a = ((i + r1 * 0.7) / count) * 2 * Math.PI;
    const life = lerp(0.55, 1, r2);
    const k = age / life;
    const far = reach * lerp(0.75, 1.2, r3) * outCubic(clamp(k));
    // It swells and thins out, as smoke does.
    const grown = lerp(0.35, 1.25, outCubic(clamp(k)));
    return { at: [at[0] + Math.cos(a) * far, at[1] + size * (0.2 + 0.7 * r1 * outCubic(clamp(k))), at[2] + Math.sin(a) * far * 0.8], size: k >= 1 ? 0 : size * lerp(0.8, 1.3, r2) * grown, turn: [r1 * 3, r2 * 6, k * 1.5], dense: 0.95 * (1 - clamp(k)) ** 1.3 };
  });
}

/** Petals (or anything light) thrown up by a blow, tumbling down. */
export function flurry(age: number, at: Vec3, reach: number, up: number, colors: readonly string[], seed: number, count: number): readonly Speck[] {
  if (age < 0 || age > 3) return [];
  const chance = dice(seed);
  return Array.from({ length: count }, (): Speck => {
    const [r1, r2, r3, r4] = [chance(), chance(), chance(), chance()];
    const a = r1 * 2 * Math.PI;
    const out = reach * lerp(0.5, 1.3, r2);
    const slow = 1 - Math.exp(-age * 2.6);
    const y = at[1] + up * lerp(0.6, 1.25, r3) * slow - 0.9 * age * age * lerp(0.6, 1.2, r4);
    const [sx, sz] = [0.18 * Math.sin(age * 5 + r1 * 9), 0.18 * Math.cos(age * 4 + r3 * 9)];
    return {
      at: [at[0] + Math.cos(a) * out * slow + sx, Math.max(0.03, y), at[2] + Math.sin(a) * out * slow * 0.7 + sz],
      size: y < 0.02 && age > 1.6 ? 0 : lerp(0.8, 1.7, r4),
      turn: [age * 5 * r1 + r3 * 6, age * 4 * r2, age * 6 * r4],
      color: colors[Math.floor(r2 * colors.length)]!,
    };
  });
}

/** A fountain between two moments. */
export function fountain(t: number, from: number, until: number, at: Vector3, power: number, count: number): readonly Speck[] {
  const chance = dice(77);
  return Array.from({ length: count }, (_, i): Speck => {
    const [r1, r2, r3] = [chance(), chance(), chance()];
    const age = t - lerp(from, until, i / count);
    if (age < 0) return { at: [0, 0, 0], size: 0 };
    const a = r1 * 2 * Math.PI;
    const out = lerp(0.35, 1.5, Math.sqrt(r2)) * power * 0.22;
    const y = at.y + power * lerp(0.75, 1.1, r3) * age - 6.2 * age * age;
    return { at: [at.x + Math.cos(a) * out * age, y, at.z + Math.sin(a) * out * age], size: y < 0 ? 0 : lerp(1.2, 3.1, r3), turn: [0, 0, age * 1.4 * (r1 - 0.5)] };
  });
}

/** Lets a drop form on an edge and fall; it arrives at `lands`. */
export function dripping(t: number, lands: number, from: Vector3, floor: number): readonly Speck[] {
  const falls = Math.sqrt((2 * Math.max(0.05, from.y - floor)) / GRAVITY);
  const age = t - (lands - falls);
  if (age < -0.3 || t > lands + 0.32) return [];
  if (t <= lands) {
    const y = from.y - (GRAVITY / 2) * Math.max(0, age) ** 2;
    return [{ at: [from.x, y, from.z], size: 0.95 * clamp((age + 0.3) / 0.25) }];
  }
  const since = t - lands;
  return [-1, 0.2, 1].map((s): Speck => ({ at: [from.x + s * 0.75 * since, floor + 1.7 * since - (GRAVITY / 2) * since * since, from.z + (0.5 + 0.2 * s) * since], size: 0.5 * (1 - since / 0.32) }));
}
