import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, LatheGeometry, Mesh, MeshStandardMaterial, Vector2 } from 'three';
import { clay, paint, solidMesh } from '../engine/clay';
import { brick, limb, melt, placed, ring, type Sdf } from '../engine/sdf';
import { tube } from './sink';

/** The cone every cat remembers: milky plastic, blue tape around the edge, a red collar. It stands on its collar. */
const CONE = { neck: 0.45, rim: 1.12, height: 0.78 } as const;

export function cone(): Group {
  const group = new Group();
  const { neck, rim, height } = CONE;
  const wall = Array.from({ length: 25 }, (_, i) => {
    const k = i / 24;
    return new Vector2(neck + (rim - neck) * k ** 1.12, height * k);
  });
  const plastic = paint('#eef8ff', 0.22, { transparent: true, opacity: 0.4, side: DoubleSide, clearcoat: 0.6, depthWrite: false });
  // Plastic is clear where you look through it and milky where you look along it.
  plastic.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', 'float along = 1.0 - abs( dot( normalize( vViewPosition ), normal ) );\ndiffuseColor.a = clamp( diffuseColor.a + 0.55 * along * along, 0.0, 1.0 );\n#include <opaque_fragment>');
  };
  const sheet = new Mesh(new LatheGeometry(wall, 96), plastic);
  [sheet.receiveShadow, sheet.frustumCulled, sheet.renderOrder] = [true, false, 5];
  const tape = clay(ring([0, height, 0], rim, 0.034), [-1.2, height - 0.06, -1.2], [1.2, height + 0.06, 1.2], 0.022, paint('#2c8ee8', 0.5));
  const collar = clay(ring([0, 0.015, 0], neck + 0.015, 0.052), [-0.6, -0.06, -0.6], [0.6, 0.09, 0.6], 0.02, paint('#e8322f', 0.55));
  // The seam with its press studs.
  const seam = new Group();
  for (const k of [0.25, 0.5, 0.75]) {
    const r = neck + (rim - neck) * k ** 1.12;
    const stud = clay(brick([0, 0, 0], [0.032, 0.032, 0.016], 0.015), [-0.05, -0.05, -0.03], [0.05, 0.05, 0.03], 0.008, paint('#2c8ee8', 0.4));
    stud.position.set(r * Math.sin(0.75), height * k, r * Math.cos(0.75));
    stud.rotation.set(-0.7, 0.75, 0, 'YXZ');
    seam.add(stud);
  }
  group.add(sheet, tape, collar, seam);
  return group;
}

/** A sticking plaster; two of them make a cross. */
export function plaster(): Group {
  const group = new Group();
  const strip = (turn: number, lift: number): Sdf => placed(brick([0, 0, lift], [0.115, 0.036, 0.011], 0.01), [0, 0, 0], [0, 0, turn]);
  group.add(clay(strip(0.75, 0), [-0.13, -0.13, -0.02], [0.13, 0.13, 0.02], 0.0075, paint('#ffd9b0', 0.8)));
  group.add(clay(strip(-0.75, 0.012), [-0.13, -0.13, -0.01], [0.13, 0.13, 0.035], 0.0075, paint('#ffe4c4', 0.8)));
  group.add(clay(placed(brick([0, 0, 0.022], [0.034, 0.03, 0.006], 0.005), [0, 0, 0], [0, 0, -0.75]), [-0.06, -0.06, 0.01], [0.06, 0.06, 0.035], 0.006, paint('#fff6ea', 0.9)));
  return group;
}

const RIBS = 8;
/** An umbrella far too small for what is coming, on a stick `reach` long. Its handle is at the origin. */
export function umbrella(reach = 1.42): { readonly group: Group; readonly roof: Mesh } {
  const [around, down, r, h, top] = [RIBS * 10, 14, 0.5, 0.27, reach - 0.06];
  const [positions, colors, index] = [[] as number[], [] as number[], [] as number[]];
  const [red, cream] = [new Color('#e8322f'), new Color('#fff3df')];
  for (let i = 0; i <= around; i += 1) {
    const a = (i / around) * 2 * Math.PI;
    const between = Math.abs(Math.sin((a * RIBS) / 2));
    for (let j = 0; j <= down; j += 1) {
      const k = j / down;
      const reach = r * Math.sin(k * 1.45) * (1 - 0.09 * between * k * k);
      positions.push(reach * Math.cos(a), top - h * (1 - Math.cos(k * 1.45)) + 0.045 * between * k * k, reach * Math.sin(a));
      (Math.floor((i / around) * RIBS - 1e-6) % 2 === 0 ? red : cream).toArray(colors, colors.length);
      if (i < around && j < down) {
        const o = i * (down + 1) + j;
        index.push(o, o + down + 1, o + 1, o + 1, o + down + 1, o + down + 2);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const silk = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: DoubleSide });
  // Its one scene is played in deep shade: a little light of its own keeps the stripes readable.
  silk.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * 0.42;');
  };
  const roof = solidMesh(geometry, silk);
  const hook = tube([[0, -0.02, 0], [0.012, -0.09, 0], [0.05, -0.12, 0], [0.09, -0.1, 0], [0.1, -0.05, 0]], 0.021);
  const stick = clay(melt(0, limb([0, 0, 0], [0, reach, 0], 0.017, 0.014), hook), [-0.05, -0.16, -0.05], [0.14, reach + 0.04, 0.05], 0.0095, paint('#8a4b22', 0.45));
  const group = new Group();
  group.add(roof, stick);
  return { group, roof };
}
