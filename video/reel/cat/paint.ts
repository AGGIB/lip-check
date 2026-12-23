import { Color, MeshPhysicalMaterial, Vector3, Vector4, type IUniform } from 'three';
import { HEAD_AT } from './shape';

/**
 * The colours of the Oki cat, painted on the clay by position: stripes, belly, the swirls on his knees, and his whole
 * face. The face is drawn, like on okilang.app, so it can make every face he makes there. Lengths are the units of shape.ts.
 */
const COAT = {
  orange: '#fb7403',
  light: '#ffc077',
  ear: '#b94a08',
  dark: '#34110a',
  white: '#fffaf2',
  iris: '#7c3a17',
  mouth: '#5a0f14',
  tongue: '#f0686c',
} as const;

const linear = (hex: string): Vector3 => {
  const c = new Color(hex);
  return new Vector3(c.r, c.g, c.b);
};

/** What the face shows. Shared by the skull and all its layers of fur. */
export function faceUniforms() {
  return {
    /** How far the lids are open: left, right; how far the lower lids are up: left, right. */
    lids: { value: new Vector4(1, 1, 0, 0) },
    /** Where he looks (x, y), size of the iris, how wide the eyes are torn open. */
    gaze: { value: new Vector4(0, 0, 1, 1) },
    /** Left and right brow: height, tilt. */
    brows: { value: new Vector4(0, 0, 0, 0) },
    /** The closed mouth: smile, frown, straight; how much of it is shown. */
    line: { value: new Vector4(1, 0, 0, 1) },
    /** The open mouth: half width, half height, how square it is, how far it hangs. */
    jaw: { value: new Vector4(0, 0, 0, 0) },
    /** Upper teeth, lower teeth, tongue inside, tongue between the teeth. */
    inside: { value: new Vector4(0, 0, 1, 0) },
    blush: { value: 0 },
    /** 1 makes the open mouth a laugh: straight above, round below, corners up. */
    grin: { value: 0 },
    /** 1 squeezes the eyes into > and <. */
    wince: { value: 0 },
  } satisfies Record<string, IUniform>;
}
export type FaceUniforms = ReturnType<typeof faceUniforms>;

const COMMON = /* glsl */ `
varying vec3 vRest; varying vec3 vRestNormal; varying float vLayer;
const vec3 HEAD_AT = vec3( ${HEAD_AT.map((n) => n.toFixed(4)).join(', ')} );
const vec2 EYE_AT = vec2( 0.242, - 0.128 );
float roundCone2( vec2 p, vec2 b, float r1, float r2 ) {
  float h = clamp( dot( p, b ) / dot( b, b ), 0.0, 1.0 );
  return length( p - b * h ) - mix( r1, r2, h );
}
`;

const VERTEX_HEAD = /* glsl */ `
attribute float layer;
uniform float furLength; uniform vec3 comb;
${COMMON}
// Short on the face and the paws, none on the eyes, the nose and in the mouth.
float furAt( vec3 p ) {
#ifdef IS_HEAD
  vec3 q = p - HEAD_AT;
  if ( q.z > 0.12 ) {
    vec2 e = vec2( abs( q.x ), q.y ) - EYE_AT;
    float eye = length( e * vec2( 1.0, 1.15 ) ) - 0.165;
    float snout = length( ( q.xy - vec2( 0.0, -0.33 ) ) * vec2( 0.8, 1.0 ) ) - 0.10;
    return 0.30 + 0.70 * smoothstep( 0.0, 0.22, min( eye, snout ) );
  }
  return 1.0;
#else
  float paw = min( length( p - vec3( 0.75 * sign( p.x ), 0.91, 0.03 ) ), length( p - vec3( 0.23 * sign( p.x ), 0.08, 0.1 ) ) );
  return mix( 0.45, 1.0, smoothstep( 0.12, 0.32, paw ) );
#endif
}
`;

const FACE = /* glsl */ `
uniform vec4 lids, gaze, brows, line, jaw, inside; uniform float blush, grin, wince;
uniform vec3 cOrange, cLight, cEar, cDark, cWhite, cIris, cMouth, cTongue;

vec3 hash3( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.xxy + p.yxx ) * p.zyx ); }
float noise( vec3 p ) {
  vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  vec4 a = vec4( hash3( i ).x, hash3( i + vec3( 1, 0, 0 ) ).x, hash3( i + vec3( 0, 1, 0 ) ).x, hash3( i + vec3( 1, 1, 0 ) ).x );
  vec4 b = vec4( hash3( i + vec3( 0, 0, 1 ) ).x, hash3( i + vec3( 1, 0, 1 ) ).x, hash3( i + vec3( 0, 1, 1 ) ).x, hash3( i + vec3( 1, 1, 1 ) ).x );
  vec4 c = mix( a, b, f.z ); vec2 d = mix( c.xy, c.zw, f.y ); return mix( d.x, d.y, f.x );
}
// Distance to the nearest hair; every hair has its own place, so no lattice shows. Its three random numbers go out in who.
float hairAt( vec3 g, vec3 n, out vec3 who ) {
  vec3 from = floor( g - 0.5 ); float best = 9.0; who = vec3( 0.5 );
  for ( int i = 0; i < 8; i ++ ) {
    vec3 id = from + vec3( float( i & 1 ), float( ( i >> 1 ) & 1 ), float( ( i >> 2 ) & 1 ) );
    vec3 h = hash3( id );
    vec3 f = g - id - 0.5 - 0.85 * ( h - 0.5 );
    float along = dot( f, n );
    float d = length( f - n * along ) + 0.18 * abs( along );
    if ( d < best ) { best = d; who = h; }
  }
  return best;
}

struct Paint { vec3 color; float rough; float bare; float glow; };
void put( inout Paint p, vec3 color, float mask, float rough ) { p.color = mix( p.color, color, mask ); p.rough = mix( p.rough, rough, mask ); p.bare = max( p.bare, mask ); }
float cover( float d ) { return 1.0 - smoothstep( -0.0015, 0.0015, d ); }
float strokeAt( vec2 p, vec2 a, vec2 b, float r ) { vec2 pa = p - a, ba = b - a; float h = clamp( dot( pa, ba ) / dot( ba, ba ), 0.0, 1.0 ); return length( pa - ba * h ) - r; }

// u runs outwards, v up; lid 1 is open, 0 is shut.
void eye( inout Paint p, vec2 q, float side, float lid, float low, float wide ) {
  vec2 e = vec2( side * q.x, q.y ) - EYE_AT;
  if ( wince > 0.5 ) {
    vec2 v = vec2( e.x, abs( e.y ) );
    put( p, cDark, cover( strokeAt( v, vec2( - 0.075, 0.0 ), vec2( 0.105, 0.078 ), 0.0165 ) ), 0.5 );
    return;
  }
  float c = cos( 0.13 ), s = sin( 0.13 );
  e = vec2( c * e.x + s * e.y, - s * e.x + c * e.y );
  float a = 0.166 * mix( 1.0, wide, 0.45 );
  float t = clamp( abs( e.x ) / a, 0.0, 1.0 );
  float arch = 1.0 - pow( t, 2.35 );
  float bottom = - 0.116 * wide * arch;
  // Joy pushes the lower lid up until the shut eye is a roof.
  bottom = mix( bottom, 0.088 * arch - 0.018, low );
  float top = mix( bottom + 0.004 - 0.006 * arch, 0.136 * wide * arch, lid );
  float inX = abs( e.x ) - a;
  float d = max( max( e.y - top, bottom - e.y ), inX );
  // The lashes line: thick above, thin below, and all that is left of a shut eye.
  float ends = length( vec2( max( abs( e.x ) - a + 0.004, 0.0 ), e.y - top ) );
  float above = max( ends - mix( 0.012, 0.0105 + 0.0075 * smoothstep( - 0.7, 0.7, e.x / a ), lid ) * mix( 0.45, 1.0, smoothstep( 1.0, 0.72, t ) ), abs( e.x ) - a - 0.006 );
  float below = max( abs( e.y - bottom ) - 0.0062, abs( e.x ) - a );
  float white = cover( d );
  if ( white > 0.0 ) {
    vec3 ball = cWhite * mix( 0.62, 1.0, smoothstep( 0.0, 0.055, top - e.y ) );
    vec2 g = q - vec2( side, 1.0 ) * EYE_AT - gaze.xy - vec2( - side * 0.012, 0.0 );
    float r = 0.108 * gaze.z;
    float l = length( g );
    vec3 iris = mix( cIris, cDark * 0.75, smoothstep( - 0.85, 0.15, g.y / r ) );
    iris = mix( iris, cDark * 0.28, 1.0 - smoothstep( 0.46, 0.54, l / r ) );
    iris = mix( iris, cDark * 0.5, smoothstep( 0.84, 0.97, l / r ) );
    ball = mix( ball, iris, cover( l - r ) );
    ball = mix( ball, vec3( 1.7 ), cover( length( g - vec2( - 0.038, 0.043 ) * gaze.z ) - 0.030 * gaze.z ) );
    ball = mix( ball, vec3( 1.2 ), cover( length( g - vec2( 0.040, - 0.036 ) * gaze.z ) - 0.0125 * gaze.z ) );
    put( p, ball, white, 0.12 );
    p.glow = max( p.glow, 0.16 * white );
  }
  put( p, cDark, max( cover( above ), cover( below ) * smoothstep( 0.02, 0.2, lid ) ), 0.45 );
}

void brow( inout Paint p, vec2 q, float side, float up, float tilt ) {
  vec2 b = vec2( side * q.x - 0.225, q.y - 0.082 - up );
  float c = cos( tilt ), s = sin( tilt );
  b = vec2( c * b.x + s * b.y, - s * b.x + c * b.y );
  b.y += 1.6 * b.x * b.x;
  put( p, cDark, cover( strokeAt( b, vec2( - 0.024, 0.0 ), vec2( 0.024, 0.0 ), 0.0365 ) ), 0.6 );
}

void face( inout Paint p, vec2 q ) {
  vec2 k = vec2( abs( q.x ), q.y );
  p.color = mix( p.color, vec3( 1.0, 0.25, 0.12 ), blush * 0.6 * exp( - 60.0 * dot( k - vec2( 0.40, - 0.27 ), k - vec2( 0.40, - 0.27 ) ) ) );
  eye( p, q, 1.0, lids.x, lids.z, gaze.w );
  eye( p, q, - 1.0, lids.y, lids.w, gaze.w );
  brow( p, q, 1.0, brows.x, brows.y );
  brow( p, q, - 1.0, brows.z, brows.w );

  // The mouth, shut: two bowls when he smiles, one roof when he does not.
  float y0 = - 0.335;
  float w = 0.074;
  float x = min( k.x / w, 1.0 );
  float curve = y0 + line.x * ( - 0.030 * sin( 3.14159 * x ) ) + line.y * ( 0.012 - 0.042 * x * x ) + line.z * ( - 0.004 * cos( 9.0 * q.x / w ) );
  float bend = ( line.x * ( - 0.030 * 3.14159 * cos( 3.14159 * x ) ) + line.y * ( - 0.084 * x ) ) / w;
  float lip = k.x < w ? abs( q.y - curve ) / sqrt( 1.0 + bend * bend ) : length( vec2( k.x - w, q.y - curve ) );
  float shut = cover( lip - 0.0088 ) * line.w;
  put( p, cDark, shut, 0.6 );
  put( p, cDark, cover( strokeAt( q, vec2( 0.0, - 0.275 ), vec2( 0.0, mix( - 0.31, y0, line.w ) ), 0.0068 ) ), 0.6 );

  // The mouth, open.
  if ( jaw.y > 0.004 ) {
    vec2 m = q - vec2( 0.0, - 0.322 - jaw.y - jaw.w );
    float n = mix( 2.0, 4.0, jaw.z );
    vec2 r = jaw.xy;
    float up = m.y > 0.0 || grin > 0.5 ? mix( 0.82, 1.0, grin ) : 1.0;
    float f = pow( pow( abs( m.x ) / r.x, n ) + pow( abs( m.y ) / ( r.y * up ), n ), 1.0 / n );
    float d = ( f - 1.0 ) * min( r.x, r.y );
    if ( grin > 0.0 ) {
      m.y -= grin * ( r.y * 0.9 + 0.42 * r.y * ( m.x * m.x ) / ( r.x * r.x ) );
      vec2 bowl = vec2( m.x / r.x, min( m.y, 0.0 ) / ( 2.05 * r.y ) );
      float cup = ( length( bowl ) - 1.0 ) * min( r.x, 1.6 * r.y );
      vec2 corner = max( vec2( cup, m.y ) + 0.014, 0.0 );
      d = mix( d, min( max( cup, m.y ) + 0.014, 0.0 ) + length( corner ) - 0.014, grin );
      m.y += grin * r.y;
      up = mix( up, 1.0, grin );
    }
    put( p, cDark, cover( d - 0.010 ), 0.5 );
    vec3 hole = mix( cMouth * 0.25, cMouth, smoothstep( 0.6, - 1.0, m.y / r.y ) );
    vec3 tongue = cTongue * mix( 0.72, 1.0, smoothstep( 0.0, 0.03, r.y * 0.1 - m.y ) );
    float hump = length( ( m - vec2( 0.0, - r.y * 0.92 ) ) / vec2( r.x * 0.72, r.y * 0.85 ) ) - 1.0;
    hole = mix( hole, tongue, cover( hump * r.y ) * inside.z );
    float gap = r.y * 0.42;
    hole = mix( hole, cWhite, cover( r.y * up - gap * inside.x - m.y ) * step( 0.01, inside.x ) );
    hole = mix( hole, cWhite, cover( m.y + r.y - gap * inside.y ) * step( 0.01, inside.y ) );
    put( p, hole, cover( d ), 0.25 );
    // "th": the tip of the tongue comes out between the teeth.
    if ( inside.w > 0.01 ) {
      vec2 tip = m - vec2( 0.0, - 0.004 );
      float t = length( vec2( tip.x / ( r.x * 0.62 ), ( tip.y + 0.030 * inside.w ) / ( 0.018 + 0.036 * inside.w ) ) ) - 1.0;
      float dt = t * 0.03;
      put( p, cDark, cover( dt - 0.007 ), 0.5 );
      vec3 flesh = cTongue * mix( 0.70, 1.08, smoothstep( 0.03, - 0.05, tip.y ) );
      flesh = mix( flesh, cTongue * 0.72, cover( abs( tip.x ) - 0.0035 ) * step( tip.y, 0.0 ) );
      put( p, flesh, cover( dt ), 0.2 );
    }
  }

  // The nose, last: nothing covers it.
  vec2 n = vec2( k.x, q.y + 0.258 );
  float tri = max( n.x * 0.80 + ( - n.y ) * 0.60 - 0.0275, n.y - 0.0205 );
  vec2 corner = max( vec2( n.x - 0.030, n.y - 0.004 ), 0.0 );
  tri = max( tri, length( corner ) - 0.0185 );
  put( p, cDark * 0.8, cover( tri ), 0.22 );
  p.color = mix( p.color, vec3( 0.55, 0.36, 0.30 ), cover( length( ( q - vec2( - 0.012, - 0.245 ) ) * vec2( 1.0, 2.0 ) ) - 0.0105 ) );
}

Paint paintHead( vec3 rest ) {
  Paint p = Paint( cOrange, 0.86, 0.0, 0.0 );
  vec3 q = rest - HEAD_AT;
  // Three stripes from the forehead over the crown.
  float s = 0.44 * atan( q.y + 0.02, q.z );
  for ( int i = - 1; i <= 1; i ++ ) {
    float x = float( i ) * ( 0.185 - 0.035 * smoothstep( 0.3, 0.9, s ) );
    float from = i == 0 ? 0.255 : 0.30;
    float half_ = 0.047 + 0.010 * smoothstep( 0.25, 0.7, s );
    p.color = mix( p.color, cLight, 1.0 - smoothstep( - 0.008, 0.008, strokeAt( vec2( q.x, s ), vec2( x, from ), vec2( x, 1.02 ), half_ ) ) );
  }
  // Inside the ears, with a little tuft at the bottom.
  vec3 e = vec3( abs( rest.x ) - 0.372, rest.y - 1.79, rest.z + 0.01 );
  e.xy = vec2( cos( 0.12 ) * e.x - sin( 0.12 ) * e.y, sin( 0.12 ) * e.x + cos( 0.12 ) * e.y );
  e.xz = vec2( cos( 0.18 ) * e.x - sin( 0.18 ) * e.z, sin( 0.18 ) * e.x + cos( 0.18 ) * e.z );
  float ear = roundCone2( e.xy - vec2( 0.002, 0.02 ), vec2( 0.095, 0.215 ), 0.125, 0.024 );
  float tuft = 0.022 * abs( sin( 34.0 * e.x ) ) + 0.052 + 0.55 * abs( e.x );
  ear = max( ear, tuft - e.y );
  if ( e.z > - 0.02 && rest.y > 1.78 ) p.color = mix( p.color, mix( cEar * 0.72, cEar, smoothstep( 0.05, 0.35, e.y ) ), 1.0 - smoothstep( - 0.012, 0.004, ear ) );
  if ( q.z > 0.02 && rest.y < 1.95 ) face( p, q.xy );
  return p;
}

Paint paintBody( vec3 r ) {
  Paint p = Paint( cOrange, 0.86, 0.0, 0.0 );
  if ( r.z > 0.02 && abs( r.x ) < 0.36 ) {
    float belly = length( ( r.xy - vec2( 0.0, 0.735 ) ) / vec2( 0.245, 0.305 ) ) - 1.0;
    p.color = mix( p.color, cLight, 1.0 - smoothstep( - 0.03, 0.03, belly ) );
    vec2 k = vec2( abs( r.x ) - 0.235, r.y - 0.285 );
    float l = length( k );
    float turn = atan( k.y, k.x ) / 6.28318;
    float arm = abs( fract( l / 0.036 - turn ) - 0.5 );
    p.color = mix( p.color, cLight, 0.85 * smoothstep( 0.30, 0.22, arm ) * smoothstep( 0.080, 0.070, l ) );
  }
  return p;
}
`;

const FUR = /* glsl */ `
#ifdef IS_HEAD
  Paint coat = paintHead( vRest );
#else
  Paint coat = paintBody( vRest );
#endif
if ( vLayer > 0.0 ) {
  if ( coat.bare > 0.4 ) discard;
  vec3 who;
  float d = hairAt( vRest / FUR_CELL, normalize( vRestNormal ), who );
  float tall = ( 0.50 + 0.50 * who.x ) * ( 0.72 + 0.28 * noise( vRest * 24.0 ) );
  if ( vLayer > tall || d > 0.60 * ( 1.0 - pow( vLayer / tall, 1.8 ) ) + 0.04 ) discard;
  coat.color *= mix( 0.88, 1.10, who.y );
}
diffuseColor.rgb = coat.color * mix( 1.0, mix( 0.70, 1.12, vLayer ), FUR_DEPTH * ( 1.0 - coat.bare ) );
`;

export interface CoatOptions {
  readonly part: 'head' | 'body';
  readonly face: FaceUniforms;
  /** Length of the fur; 0 makes him a toy of smooth vinyl. */
  readonly fur: number;
}

export function coatMaterial({ part, face, fur }: CoatOptions): MeshPhysicalMaterial {
  const material = new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0, envMapIntensity: 1, specularIntensity: 0.4 });
  material.defines = { ...material.defines, ...(part === 'head' ? { IS_HEAD: '' } : {}), FUR_CELL: '0.0092', WRAP: '0.35', FUR_DEPTH: fur > 0 ? '1.0' : '0.0' };
  const uniforms = {
    ...face,
    furLength: { value: fur },
    comb: { value: new Vector3(0, -0.35, 0) },
    cOrange: { value: linear(COAT.orange) },
    cLight: { value: linear(COAT.light) },
    cEar: { value: linear(COAT.ear) },
    cDark: { value: linear(COAT.dark) },
    cWhite: { value: linear(COAT.white) },
    cIris: { value: linear(COAT.iris) },
    cMouth: { value: linear(COAT.mouth) },
    cTongue: { value: linear(COAT.tongue) },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vRestNormal = normal; vLayer = layer;\nfloat hair = furLength * furAt( position );\ntransformed += normal * hair * layer;')
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\ntransformed += comb * hair * layer * layer;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}\n${FACE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FUR}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = coat.rough;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += coat.color * coat.glow;');
  };
  material.customProgramCacheKey = () => `coat-${part}-${fur > 0}`;
  return material;
}

