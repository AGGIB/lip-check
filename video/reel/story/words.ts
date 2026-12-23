import { Color, Quaternion, Vector3 } from 'three';
import { clamp, go, lerp, outBack, outElastic, ramp, smooth, sway } from '../engine/motion';
import { dice } from '../engine/noise';
import { INK, WRONG, type Letter, type Word } from '../props/letters';
import { thrown, type Spot } from './stagecraft';

export interface WordTimes {
  /** When it pops up; before the film starts for the word of the first frame. */
  readonly from: number;
  /** When the wrong sound pushes the right one out. */
  readonly slip: number;
  /** When the thing lands and blows the letters away. */
  readonly hit: number;
}

const [ink, wrong] = [new Color(INK), new Color(WRONG)];

/** Lives through one mistake: hangs in the air, loses its first letters, turns red, is blown away. */
export function playWord(word: Word, t: number, { from, slip, hit }: WordTimes, spot: Spot, pixels: number, seed: number): void {
  const { group, before, after, rest } = word;
  group.visible = t >= from;
  if (!group.visible) return;
  const k = go(t, slip - 0.03, slip + 0.13);
  word.place(k);
  word.tint(ink.clone().lerp(wrong, go(t, slip, slip + 0.16)));
  const all = [...before, ...after, ...rest];
  // Both the word as meant and the word as said have to fit.
  const long = (letters: readonly Letter[]): number => letters.reduce((s, l) => s + l.width, 0);
  const width = Math.max(long(before), long(after)) + long(rest);
  const size = pixels / spot.pixelsPerUnit / width;
  group.position.set(0, 0, 0);
  group.quaternion.identity();
  group.scale.setScalar(1);
  const chance = dice(seed);
  const [side, up, front] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)].map((v) => v.applyQuaternion(spot.turn)) as [Vector3, Vector3, Vector3];

  all.forEach((l, i) => {
    const [r1, r2, r3, r4] = [chance(), chance(), chance(), chance()];
    const local = l.mesh.position.x;
    const old = i < before.length;
    const fresh = !old && i < before.length + after.length;
    const appear = go(t, from + 0.035 * i, from + 0.035 * i + 0.28, outBack);
    const leaving = go(t, slip - 0.05, slip + 0.1, smooth);
    const arriving = go(t, slip, slip + 0.45, outElastic);
    const grow = old ? appear * (1 - leaving) : fresh ? arriving : appear;
    l.mesh.visible = grow > 0.01;
    const bob = 0.035 * Math.sin(t * 2.4 + i * 0.9) * (fresh ? 1.6 : 1);
    const lift = old ? 1.1 * leaving : 0;
    const at = spot.at.clone().addScaledVector(side, local * size).addScaledVector(up, (bob + lift) * size).addScaledVector(front, fresh ? 0.12 * size : 0);
    const lean = 0.05 * Math.sin(t * 1.9 + i * 1.3) + (old ? leaving * (i % 2 ? -1 : 1) * 1.4 : 0) + (fresh ? 0.25 * sway(t - slip, 3.2, 0.25) : 0);
    const turn = spot.turn.clone().multiply(new Quaternion().setFromAxisAngle(front.set(0, 0, 1), lean));
    front.set(0, 0, 1).applyQuaternion(spot.turn);
    const age = t - hit;
    if (age > 0) {
      const out = Math.sign(local || r1 - 0.5);
      thrown(l.mesh, age, at, [out * lerp(1.2, 3.2, r1) + local * 0.9, lerp(3.2, 6, r2), lerp(-3.4, -0.6, r3)], 0.1 * size, turn, [-Math.PI / 2 + 0.08 * (r2 - 0.5), 0, (r4 - 0.5) * 1.8], 1);
      l.mesh.scale.setScalar(size * grow * lerp(1, 0.82, ramp(age, 0, 0.4)));
      return;
    }
    l.mesh.position.copy(at);
    l.mesh.quaternion.copy(turn);
    l.mesh.scale.setScalar(size * grow);
  });
}

/** The word said right: golden letters jumping up one after another. */
export function playGold(letters: readonly Letter[], middles: readonly number[], t: number, at: number, spot: Spot, pixels: number): void {
  const width = letters.reduce((s, l) => s + l.width, 0);
  const size = pixels / spot.pixelsPerUnit / width;
  const [side, up] = [new Vector3(1, 0, 0).applyQuaternion(spot.turn), new Vector3(0, 1, 0).applyQuaternion(spot.turn)];
  letters.forEach((l, i) => {
    const age = t - at - 0.05 * i;
    const grow = outElastic(clamp(age / 0.7));
    l.mesh.visible = age > 0;
    const jump = 0.32 * Math.max(0, Math.sin(clamp(age / 0.32) * Math.PI)) + 0.04 * Math.sin(t * 5 + i);
    l.mesh.position.copy(spot.at).addScaledVector(side, middles[i]! * size).addScaledVector(up, jump * size);
    l.mesh.quaternion.copy(spot.turn).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.5 * sway(age, 1.6, 0.35)));
    l.mesh.scale.setScalar(size * grow);
  });
}
