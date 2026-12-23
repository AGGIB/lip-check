import { CanvasTexture, Color, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, Shape, ShapeGeometry, SRGBColorSpace, Vector3, type BufferAttribute, type BufferGeometry, type Material, type Texture } from 'three';
import { clay, geometryOf, paint } from '../engine/clay';
import { ball, brick, limb, melt, solid, type Sdf, type Vec3 } from '../engine/sdf';
import { TAKE } from '../engine/studio';

/** A white flag with a request on it. */
export class Flag {
  readonly group = new Group();
  private readonly cloth: Mesh;
  private readonly rest: Float32Array;
  constructor(lines: readonly string[]) {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [1024, 640];
    const c = canvas.getContext('2d')!;
    c.fillStyle = '#fffdf6';
    c.fillRect(0, 0, 1024, 640);
    c.fillStyle = '#e3174f';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '800 158px "Unbounded Variable", sans-serif';
    const widest = Math.max(...lines.map((l) => c.measureText(l).width));
    c.font = `800 ${Math.min(210, (158 * 900) / widest)}px "Unbounded Variable", sans-serif`;
    lines.forEach((line, i) => c.fillText(line, 512, 320 + (i - (lines.length - 1) / 2) * 200));
    const map = new CanvasTexture(canvas);
    [map.colorSpace, map.anisotropy] = [SRGBColorSpace, 8];
    const geometry = new PlaneGeometry(1.6, 1, 40, 24);
    geometry.translate(0.8, 0, 0);
    this.cloth = new Mesh(geometry, new MeshStandardMaterial({ map, roughness: 0.85, side: 2, emissive: '#e6efff', emissiveMap: map, emissiveIntensity: 0.36 }));
    [this.cloth.castShadow, this.cloth.receiveShadow, this.cloth.frustumCulled] = [true, true, false];
    this.cloth.position.set(0.02, 1.62, 0);
    this.rest = Float32Array.from((geometry.getAttribute('position') as BufferAttribute).array);
    this.group.add(this.cloth, clay(melt(0, limb([0, -0.25, 0], [0, 2.19, 0], 0.03, 0.026), ball([0, 2.21, 0], 0.05)), [-0.08, -0.32, -0.08], [0.08, 2.29, 0.08], 0.015, paint('#9a5a2c', 0.5)));
  }
  wave(t: number, wind: number): void {
    const positions = this.cloth.geometry.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < positions.count; i += 1) {
      const [x, y] = [this.rest[3 * i]!, this.rest[3 * i + 1]!];
      const free = Math.min(1, x / 0.5);
      positions.setXYZ(i, x * (1 - 0.03 * wind), y - 0.05 * x * x + 0.025 * free * Math.sin(5 * x - 8 * t), free * wind * 0.13 * Math.sin(4.2 * x - 7 * t + y * 0.8));
    }
    positions.needsUpdate = true;
    this.cloth.geometry.computeVertexNormals();
  }
}

export const PHONE = { width: 2.0, height: 4.16, round: 0.3, thick: 0.13, frame: 0.075 } as const;

/** A phone with the real game on its glass. It stands on its lower edge. */
export function phone(screen: Texture): Group {
  const { width, height, round, thick, frame } = PHONE;
  const slab = (w: number, h: number, r: number, d: number, soft: number): Sdf => (x, y, z) => {
    const [qx, qy] = [Math.abs(x) - w / 2 + r, Math.abs(y - height / 2) - h / 2 + r];
    const flatDistance = Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
    const [a, b] = [flatDistance + soft, Math.abs(z) - d + soft];
    return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - soft;
  };
  const group = new Group();
  const box: readonly [Vec3, Vec3] = [[-width / 2 - 0.1, -0.1, -0.25], [width / 2 + 0.1, height + 0.1, 0.25]];
  group.add(clay(slab(width, height, round, thick, 0.06), ...box, 0.026, paint('#2b2340', 0.32, { metalness: 0.55, clearcoat: 0.5 })));
  const [w, h, r] = [width - 2 * frame, height - 2 * frame, round - frame];
  const outline = new Shape();
  outline.moveTo(-w / 2 + r, -h / 2);
  outline.lineTo(w / 2 - r, -h / 2).quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  outline.lineTo(w / 2, h / 2 - r).quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  outline.lineTo(-w / 2 + r, h / 2).quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  outline.lineTo(-w / 2, -h / 2 + r).quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const glass = new ShapeGeometry(outline, 24);
  const uv = glass.getAttribute('uv') as BufferAttribute;
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) / w + 0.5, uv.getY(i) / h + 0.5);
  screen.colorSpace = SRGBColorSpace;
  const face = new Mesh(glass, new MeshBasicMaterial({ map: screen, toneMapped: false, fog: false }));
  face.position.set(0, height / 2, thick + 0.004);
  face.frustumCulled = false;
  const ear = clay(brick([0, height - 0.23, thick + 0.004], [0.21, 0.05, 0.012], 0.011), [-0.25, height - 0.3, thick - 0.03], [0.25, height - 0.16, thick + 0.03], 0.012, paint('#120d1e', 0.2));
  group.add(face, ear);
  return group;
}

export interface Speck {
  readonly at: Vec3;
  readonly size: number;
  readonly turn?: Vec3;
  readonly color?: string;
  /** How dense it is, for smoke: 1 is what the material has. */
  readonly dense?: number;
}

/** Many small things of one kind that live for a moment: dust, petals, drops, stars. */
export class Specks {
  readonly mesh: InstancedMesh;
  private readonly matrix = new Matrix4();
  private readonly dense: InstancedBufferAttribute;
  constructor(geometry: BufferGeometry, material: Material, private readonly most: number) {
    this.dense = new InstancedBufferAttribute(new Float32Array(most).fill(1), 1);
    geometry.setAttribute('dense', this.dense);
    this.mesh = new InstancedMesh(geometry, material, most);
    [this.mesh.castShadow, this.mesh.receiveShadow, this.mesh.frustumCulled] = [true, true, false];
    for (let i = 0; i < most; i += 1) this.mesh.setColorAt(i, new Color('#ffffff'));
  }
  show(specks: readonly Speck[]): void {
    const some = specks.filter((s) => s.size > 0.001).slice(0, this.most);
    const [turn, size, axis] = [new Quaternion(), new Vector3(), new Vector3()];
    some.forEach(({ at, size: s, turn: [x, y, z] = [0, 0, 0], color, dense = 1 }, i) => {
      axis.set(x, y, z);
      const angle = axis.length();
      turn.setFromAxisAngle(angle > 0 ? axis.multiplyScalar(1 / angle) : axis.set(0, 1, 0), angle);
      this.mesh.setMatrixAt(i, this.matrix.compose(new Vector3(...at), turn, size.setScalar(s)));
      if (color) this.mesh.setColorAt(i, new Color(color));
      this.dense.setX(i, dense);
    });
    this.mesh.count = some.length;
    this.mesh.visible = some.length > 0;
    [this.mesh.instanceMatrix.needsUpdate, this.dense.needsUpdate] = [true, true];
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

/** Smoke: thin where it is looked at along its skin, and as dense as the speck says. */
function smoke(color: string): Material {
  const material = paint(color, 1, { wrap: 0.85 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms['take'] = TAKE;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float dense; varying float vDense;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDense = dense;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float take; varying float vDense;')
      .replace(
        '#include <opaque_fragment>',
        'float thick = abs( dot( normalize( vViewPosition ), normal ) );\nfloat grain = fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy ), vec2( 0.06711056, 0.00583715 ) ) ) + take );\nif ( vDense * smoothstep( 0.05, 0.95, thick ) <= grain ) discard;\n#include <opaque_fragment>',
      );
  };
  return material;
}

/** A puff of road dust, one unit across. */
export const puffs = (most: number): Specks => {
  const specks = new Specks(geometryOf(solid(melt(0.2, ball([0, 0, 0], 0.36), ball([0.24, 0.08, 0.1], 0.24), ball([-0.22, 0.1, -0.05], 0.26), ball([0.02, 0.24, 0.08], 0.24), ball([0.05, -0.1, 0.24], 0.22)), [-0.6, -0.5, -0.5], [0.6, 0.6, 0.6], 0.045)), smoke('#fff1da'), most);
  specks.mesh.castShadow = false;
  return specks;
};

/** Petals of a tulip: narrow at the stalk, hollow like a spoon. */
export const petals = (most: number): Specks => {
  const petal: Sdf = (x, y, z) => {
    const k = Math.max(0, Math.min(1, (z + 0.1) / 0.2));
    const half = 0.062 * Math.sin(Math.PI * k ** 0.72) ** 0.75;
    const bend = y - 3.2 * x * x - 1.6 * (z + 0.02) * (z + 0.02);
    const [a, b] = [Math.max(Math.abs(x) - half, Math.abs(z) - 0.1) * 0.7, Math.abs(bend) * 0.85 - 0.0065];
    return Math.max(a, b);
  };
  const specks = new Specks(geometryOf(solid(petal, [-0.075, -0.02, -0.115], [0.075, 0.045, 0.115], 0.0058)), paint('#ffffff', 0.5, { wrap: 0.5 }), most);
  // Their shadows on a face look like dirt.
  specks.mesh.castShadow = false;
  return specks;
};

/** Four-pointed sparkles, facing the camera. */
export const stars = (most: number): Specks => {
  const star: Sdf = (x, y, z) => (Math.abs(x) ** 0.6 + Math.abs(y) ** 0.6 - 0.58 + 16 * z * z) * 0.2;
  return new Specks(geometryOf(solid(star, [-0.42, -0.42, -0.2], [0.42, 0.42, 0.2], 0.02)), paint('#ffd23f', 0.3, { emissive: '#ffc21a', emissiveIntensity: 1 }), most);
};
