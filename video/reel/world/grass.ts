import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshDepthMaterial, MeshStandardMaterial, Vector4, type WebGLProgramParametersWithUniforms } from 'three';
import { clamp, lerp } from '../engine/motion';
import { dice, hills, noise2 } from '../engine/noise';
import { groundAt, offRoad } from './land';

/** A meadow of single blades: each one a bent strip of seven points with its own place, height, lean and green. */
interface Patch {
  readonly blades: number;
  readonly place: (u: number, v: number) => readonly [number, number];
  readonly size: number;
}

const PATCHES: readonly Patch[] = [
  { blades: 190_000, place: (u, v) => [lerp(-6.5, 6.5, u), lerp(9.5, -9, v)], size: 1 },
  { blades: 60_000, place: (u, v) => [lerp(-10, 10, u), lerp(-8, -24, v)], size: 1.5 },
  { blades: 34_000, place: (u, v) => [lerp(-20, 20, u), lerp(-23, -52, v)], size: 2.6 },
];

const ROOTS = [new Color('#3c7a26'), new Color('#4b8a24')] as const;
const TIPS = [new Color('#a6d84c'), new Color('#cfe86a'), new Color('#7fc23c')] as const;
const POINTS = 7;

/** Wind for everything that grows. A blast is x, z, its age in seconds and its force. */
export const WIND = { time: { value: 0 }, blast: { value: new Vector4() } };
const BEND = /* glsl */ `
float gust = sin( windTime * 1.7 + position.x * 0.8 + position.z * 0.5 ) + 0.5 * sin( windTime * 3.1 + position.x * 2.3 - position.z * 1.4 );
transformed.x += sway * sway * 0.55 * gust * 0.16;
transformed.z += sway * sway * 0.55 * cos( windTime * 1.3 + position.x * 1.1 ) * 0.06;
if ( windBlast.w > 0.0 ) {
  // A ring of pressed grass runs outwards from the blow.
  vec2 away = position.xz - windBlast.xy; float far = length( away );
  float front = windBlast.z * 14.0;
  float push = windBlast.w * exp( - pow( ( far - front ) / 1.6, 2.0 ) ) / ( 0.6 + 0.35 * far );
  transformed.xz += normalize( away + 0.001 ) * push * sway * sway * 0.55;
  transformed.y -= push * sway * sway * 0.12;
}
`;
const blowing = (shader: WebGLProgramParametersWithUniforms): void => {
  shader.uniforms['windTime'] = WIND.time;
  shader.uniforms['windBlast'] = WIND.blast;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float windTime; uniform vec4 windBlast; attribute float sway;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${BEND}`);
};

function blades(): BufferGeometry {
  const all = PATCHES.reduce((s, p) => s + p.blades, 0);
  const [positions, normals, colors, sway] = [new Float32Array(all * POINTS * 3), new Float32Array(all * POINTS * 3), new Float32Array(all * POINTS * 3), new Float32Array(all * POINTS)];
  const index = new Uint32Array(all * 15);
  const chance = dice(11);
  const [root, tip, tone] = [new Color(), new Color(), new Color()];
  let b = 0;
  for (const { blades: count, place, size } of PATCHES) {
    for (let i = 0; i < count; i += 1) {
      const [x, z] = place(chance(), chance());
      const off = offRoad(x, z);
      const [r1, r2, r3, r4] = [chance(), chance(), chance(), chance()];
      if (off < 0.02 + 0.1 * r1 && !(off > -0.12 && r2 < 0.12)) continue;
      const tuft = hills(x * 0.8 + 3, z * 0.8, 2);
      const tall = size * (0.1 + 0.17 * r1 + 0.22 * clamp((tuft - 0.45) * 2.6) * r2) * lerp(0.55, 1, clamp(off / 0.35));
      const wide = size * lerp(0.009, 0.015, r3);
      const turn = r4 * Math.PI * 2;
      const [cx, cz] = [Math.cos(turn), Math.sin(turn)];
      const lean = tall * lerp(0.15, 0.75, r2 * r3 + 0.2 * r1);
      const y = groundAt(x, z) - 0.01;
      root.copy(ROOTS[0]).lerp(ROOTS[1], r1);
      tip.copy(TIPS[0]).lerp(TIPS[r2 > 0.5 ? 1 : 2]!, 0.8 * noise2(x * 0.7, z * 0.7 + 5) * r3 + 0.15);
      for (let p = 0; p < POINTS; p += 1) {
        const level = p === 6 ? 1 : (p >> 1) / 3;
        const side = p === 6 ? 0 : p & 1 ? 1 : -1;
        const w = wide * (1 - level ** 2 * 0.75) * side;
        const forward = lean * level * level;
        const v = b * POINTS + p;
        positions.set([x + cx * w - cz * forward, y + tall * (level - 0.12 * level * level), z + cz * w + cx * forward], 3 * v);
        // Mostly the light of the ground it stands on, a little of its own: a meadow is not a heap of knives.
        const [nx, nz] = [-cz * 0.35 + cx * side * 0.35, cx * 0.35 + cz * side * 0.35];
        const l = Math.hypot(nx, 0.9, nz);
        normals.set([nx / l, 0.9 / l, nz / l], 3 * v);
        tone.copy(root).lerp(tip, level ** 0.9).toArray(colors, 3 * v);
        sway[v] = level * Math.min(tall, 0.6) * 2.4;
      }
      const o = b * POINTS;
      index.set([o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4, o + 3, o + 5, o + 4, o + 4, o + 5, o + 6], b * 15);
      b += 1;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions.subarray(0, b * POINTS * 3), 3));
  geometry.setAttribute('normal', new BufferAttribute(normals.subarray(0, b * POINTS * 3), 3));
  geometry.setAttribute('color', new BufferAttribute(colors.subarray(0, b * POINTS * 3), 3));
  geometry.setAttribute('sway', new BufferAttribute(sway.subarray(0, b * POINTS), 1));
  geometry.setIndex(new BufferAttribute(index.subarray(0, b * 15), 1));
  return geometry;
}

export function meadow(): Mesh {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: DoubleSide });
  material.defines = { ...material.defines, WRAP: '0.500' };
  material.onBeforeCompile = (shader) => {
    blowing(shader);
    // A blade is lit the same from both sides.
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;');
  };
  const mesh = new Mesh(blades(), material);
  const depth = new MeshDepthMaterial({ side: DoubleSide });
  depth.onBeforeCompile = blowing;
  mesh.customDepthMaterial = depth;
  [mesh.castShadow, mesh.receiveShadow, mesh.frustumCulled] = [true, true, false];
  return mesh;
}
