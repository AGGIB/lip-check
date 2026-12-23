import { Group, type Mesh } from 'three';
import { geometryOf, glslColor, paint, painted, solidMesh } from '../engine/clay';
import { go } from '../engine/motion';
import { ball, egg, flat, limb, melt, placed, solid, type Sdf, type Vec3 } from '../engine/sdf';

/** A very large, very content whale. It lies on the ground at y = 0 and looks along z; the tail stands up behind it. */
const body = melt(
  0.9,
  egg([0, 1.95, 0.2], [2.25, 1.95, 2.9]),
  egg([0, 1.72, 1.15], [2.2, 1.68, 2.15]),
  melt(0.5, limb([0, 1.95, -1.5], [0, 2.35, -3.1], 1.35, 0.78), limb([0, 2.35, -3.1], [0, 3.55, -3.95], 0.78, 0.46), limb([0, 3.55, -3.95], [0, 4.75, -3.9], 0.46, 0.27)),
);
const fluke = (side: number): Sdf => placed(flat(egg([side * 0.86, 0.06, 0], [1.02, 0.46, 0.46]), 0.3), [0, 4.95, -3.85], [0.12, 0, side * 0.42]);
const fin = (side: number): Sdf => placed(flat(egg([side * 0.95, 0, 0], [1.2, 0.5, 0.5]), 0.34), [side * 1.75, 0.95, 0.7], [-1.2, side * 0.35, -side * 0.42]);

/** Height of the smile over the ground. */
const lipAt = (x: number): number => 1.32 + 0.46 * (Math.abs(x) / 1.7) ** 2.2;
const LIP_END = 1.62;
const whole = melt(0.28, body, fluke(1), fluke(-1), fin(1), fin(-1));
const SHAPE = ((): Sdf => {
  const pleated: Sdf = (x, y, z) => {
    const low = go(y, lipAt(x) - 0.14, lipAt(x) - 0.46) * go(z, -1.2, 0.4) * go(Math.abs(x), 1.95, 1.75);
    return whole(x, y, z) + 0.034 * low * (0.5 + 0.5 * Math.cos(x * 15.5));
  };
  return pleated;
})();

/** The point of the skin seen from the front at a height and a side. */
function onFront(x: number, y: number): number {
  let z = 4.5;
  for (let i = 0; i < 80; i += 1) z -= Math.max(whole(x, y, z), 0.0005) * 0.8;
  return z;
}

export const BLOW: Vec3 = [0, 3.84, 0.1];

const HELPERS = `float lipAt( float x ) { return 1.32 + 0.46 * pow( abs( x ) / 1.7, 2.2 ); }`;
const SKIN = `
color = mix( ${glslColor('#5aa9ea')}, ${glslColor('#2a6dbb')}, smoothstep( 1.7, 3.3, p.y ) );
float lip = lipAt( p.x );
float torso = smoothstep( 2.32, 2.22, abs( p.x ) ) * smoothstep( - 2.9, - 2.7, p.z );
color = mix( color, ${glslColor('#fff3e0')}, smoothstep( 0.012, - 0.012, p.y - lip - 0.02 ) * torso );
// The smile: a line that grows thinner to its ends and curls up there.
if ( p.z > 0.8 ) {
  float x = min( abs( p.x ), ${LIP_END.toFixed(2)} );
  float up = 0.1 * smoothstep( ${LIP_END.toFixed(2)} - 0.22, ${LIP_END.toFixed(2)}, x );
  float far = length( vec2( abs( p.x ) - x, p.y - lipAt( x ) - up ) );
  float thick = mix( 0.047, 0.03, smoothstep( 0.6, ${LIP_END.toFixed(2)}, x ) );
  color = mix( color, ${glslColor('#14264f')}, smoothstep( thick + 0.008, thick - 0.008, far ) );
}
if ( p.z > 0.6 ) color = mix( color, ${glslColor('#ff8fa3')}, 0.8 * smoothstep( 1.0, 0.75, length( ( vec2( abs( p.x ), p.y ) - vec2( 1.62, 2.02 ) ) / vec2( 0.27, 0.15 ) ) ) );
`;

export interface Whale {
  readonly group: Group;
  /** Squeeze them to 0 along y to open the eyes. */
  readonly lids: readonly Mesh[];
}

export function whale(): Whale {
  const group = new Group();
  const skin = painted(paint('#ffffff', 0.36, { wrap: 0.25, clearcoat: 0.3, clearcoatRoughness: 0.35 }), 'whale', HELPERS, SKIN);
  group.add(solidMesh(geometryOf(solid(SHAPE, [-3.9, -0.15, -5.2], [3.9, 6.0, 3.6], 0.056)), skin));

  const [black, white, lidSkin] = [paint('#1a1030', 0.12, { clearcoat: 1 }), paint('#ffffff', 0.3, { emissive: '#ffffff', emissiveIntensity: 0.5 }), paint('#438fd6', 0.4)];
  const [eyeball, glint, lidShape] = [
    geometryOf(solid(egg([0, 0, 0], [0.21, 0.27, 0.12]), [-0.25, -0.32, -0.16], [0.25, 0.32, 0.16], 0.018)),
    geometryOf(solid(ball([0, 0, 0], 0.07), [-0.09, -0.09, -0.09], [0.09, 0.09, 0.09], 0.013)),
    geometryOf(solid(egg([0, 0, 0], [0.25, 0.31, 0.16]), [-0.3, -0.36, -0.2], [0.3, 0.36, 0.2], 0.02)),
  ];
  const lids = [1, -1].map((s) => {
    const eye = new Group();
    const big = solidMesh(glint, white);
    big.position.set(-0.065, 0.1, 0.095);
    const small = solidMesh(glint, white);
    small.position.set(0.075, -0.09, 0.095);
    small.scale.setScalar(0.5);
    const lid = solidMesh(lidShape, lidSkin);
    eye.add(solidMesh(eyeball, black), big, small, lid);
    const [x, y] = [s * 1.28, 2.42];
    eye.position.set(x, y, onFront(x, y) - 0.03);
    eye.rotation.set(-0.3, s * 0.62, 0, 'YXZ');
    group.add(eye);
    return lid;
  });
  return { group, lids };
}
