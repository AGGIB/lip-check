import { Group, type BufferGeometry, type MeshPhysicalMaterial } from 'three';
import { clay, geometryOf, paint } from '../engine/clay';
import { ball, brick, carve, drum, egg, limb, melt, placed, ring, solid, type Sdf, type Vec3 } from '../engine/sdf';

/** A pipe through the given points. */
export const tube = (points: readonly Vec3[], r: number): Sdf => melt(0, ...points.slice(1).map((p, i) => limb(points[i]!, p, r, r * 0.9999)));

export const chrome = (): MeshPhysicalMaterial => paint('#dfe6ee', 0.09, { metalness: 1, envMapIntensity: 1.25 });
export const porcelain = (): MeshPhysicalMaterial => paint('#fdfcf8', 0.16, { clearcoat: 0.8, clearcoatRoughness: 0.08 });
/** Small drops need rough water: on a gloss as fine as theirs the sun leaves white grains. */
export const water = (roughness = 0.06): MeshPhysicalMaterial => paint('#58c4ee', roughness, { clearcoat: 1, clearcoatRoughness: roughness, emissive: '#1a86c4', emissiveIntensity: 0.12 });

/** A washbasin with its tap. The point it stands on is the middle of its bottom. */
export function sink(): Group {
  const group = new Group();
  const outer = melt(0.12, brick([0, 0.4, 0], [0.74, 0.085, 0.54], 0.075), egg([0, 0.34, 0.02], [0.56, 0.36, 0.42]));
  const bowl = carve(0.05, outer, egg([0, 0.5, 0.075], [0.58, 0.33, 0.36]));
  const shelf = melt(0.06, bowl, brick([0, 0.49, -0.45], [0.7, 0.09, 0.09], 0.07));
  group.add(clay(shelf, [-0.8, -0.1, -0.62], [0.8, 0.65, 0.62], 0.0165, porcelain()));

  const arc = Array.from({ length: 13 }, (_, i): Vec3 => {
    const a = Math.PI * (1 - i / 12);
    return [0, 0.93 + 0.17 * Math.sin(a), -0.24 + 0.17 * Math.cos(a) + 0.02];
  });
  const neck = melt(0.02, tube([[0, 0.5, -0.39], ...arc, [0, 0.86, -0.05]], 0.052), drum([0, 0.6, -0.39], 0.1, 0.04, 0.02), ring([0, 0.865, -0.05], 0.045, 0.022));
  const knob = (x: number): Sdf => {
    const cross = [0, 1].map((i) => placed(limb([-0.115, 0, 0], [0.115, 0, 0], 0.03, 0.0299), [x, 0.71, -0.4], [0, i * (Math.PI / 2) + 0.5, 0]));
    return melt(0.02, drum([x, 0.63, -0.4], 0.05, 0.07, 0.02), ...cross);
  };
  group.add(clay(melt(0, neck, knob(-0.36), knob(0.36)), [-0.55, 0.46, -0.6], [0.55, 1.22, 0.1], 0.0125, chrome()));
  for (const [x, color] of [[-0.36, '#f04438'], [0.36, '#2f8ff0']] as const) group.add(clay(ball([x, 0.735, -0.4], 0.034), [x - 0.05, 0.69, -0.45], [x + 0.05, 0.78, -0.35], 0.009, paint(color, 0.25)));
  group.add(clay(melt(0.01, ring([0, 0.195, 0.075], 0.06, 0.014), drum([0, 0.19, 0.075], 0.05, 0.01, 0.005)), [-0.1, 0.16, -0.03], [0.1, 0.23, 0.18], 0.009, chrome()));
  return group;
}

/** A falling drop, its tail up. */
export const dropGeometry = (): BufferGeometry =>
  geometryOf(solid(melt(0.03, ball([0, 0, 0], 0.045), limb([0, 0.01, 0], [0, 0.1, 0], 0.032, 0.004)), [-0.07, -0.07, -0.07], [0.07, 0.13, 0.07], 0.012));
