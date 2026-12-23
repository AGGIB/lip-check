import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import type { Lamp, Sky } from '../engine/studio';
import { clamp, lerp } from '../engine/motion';

/** A light of the day: what the sky looks like, what it throws on things, where the sun stands. */
export interface Weather {
  readonly top: string;
  readonly middle: string;
  readonly horizon: string;
  /** What the meadow and the road throw back from below. */
  readonly ground: string;
  readonly skyPower: number;
  readonly sun: Vector3;
  readonly sunColor: string;
  readonly sunPower: number;
  /** The second lamp, behind: it draws the edge of the fur. */
  readonly rim: Vector3;
  readonly rimPower: number;
  /** How much of the sun's disc and its glow can be seen in the sky. */
  readonly disc: number;
}

export const MORNING: Weather = {
  top: '#5fb4ee',
  middle: '#bfe3f2',
  horizon: '#fff0d9',
  ground: '#ead3a2',
  skyPower: 0.4,
  sun: new Vector3(-0.62, 0.95, 0.85),
  sunColor: '#fff0d8',
  sunPower: 3.0,
  rim: new Vector3(0.75, 0.62, -0.95),
  rimPower: 2.6,
  disc: 0,
};

/** Low golden sun behind the cat, for the flight. */
export const GOLDEN: Weather = {
  top: '#6aa9ee',
  middle: '#ffcdb2',
  horizon: '#ffd37e',
  ground: '#f2cf9c',
  skyPower: 0.6,
  sun: new Vector3(-0.45, 0.6, 1),
  sunColor: '#ffe9c8',
  sunPower: 2.5,
  rim: new Vector3(0.03, 0.27, -1),
  rimPower: 5.2,
  disc: 1,
};

const linear = (hex: string): Color => new Color(hex);

export function skyOf(weather: Weather): Sky {
  const [top, middle, horizon, ground] = [weather.top, weather.middle, weather.horizon, weather.ground].map(linear) as [Color, Color, Color, Color];
  return {
    power: weather.skyPower,
    light: (d, into) => {
      if (d.y < 0) return into.copy(ground).multiplyScalar(lerp(0.78, 0.6, clamp(-d.y)));
      const k = clamp(d.y);
      into.copy(horizon).lerp(middle, clamp(k / 0.3)).lerp(top, clamp((k - 0.2) / 0.8) * 0.75);
      return into.multiplyScalar(lerp(1.05, 1.25, k));
    },
  };
}

export const lampsOf = ({ sun, sunColor, sunPower, rim, rimPower }: Weather): readonly Lamp[] => [
  { from: sun, size: 0.09, color: linear(sunColor), power: sunPower, share: 3 },
  { from: rim, size: 0.1, color: linear('#ffe3b0'), power: rimPower, share: 2 },
];

const VERTEX = 'varying vec3 vDir; void main() { vDir = normalize( position ); gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';
const FRAGMENT = /* glsl */ `
varying vec3 vDir;
uniform vec3 top, middle, horizon, sunDir; uniform float disc, time;
float h( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1030 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x * 7.1 ); }
float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); }
float fbm( vec2 p ) { float s = 0.0, a = 0.5; for ( int i = 0; i < 6; i ++ ) { s += a * n( p ); p = mat2( 1.6, 1.2, - 1.2, 1.6 ) * p; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize( vDir );
  float k = max( d.y, 0.0 );
  vec3 c = mix( horizon * 1.04, middle, smoothstep( 0.0, 0.26, k ) );
  c = mix( c, top, smoothstep( 0.12, 0.62, k ) );
  // Thin high clouds, combed by the wind.
  vec2 p = vec2( atan( d.x, - d.z ) * 3.2, k * 9.0 );
  float veil = fbm( vec2( p.x * 0.7 + time * 0.01, p.y * 1.6 + 0.6 * p.x ) + 3.0 );
  c = mix( c, vec3( 1.0, 0.985, 0.955 ), 0.55 * smoothstep( 0.50, 0.80, veil ) * smoothstep( 0.02, 0.2, k ) );
  float s = max( dot( d, sunDir ), 0.0 );
  c += disc * ( vec3( 1.0, 0.72, 0.34 ) * ( 0.55 * pow( s, 14.0 ) + 0.65 * pow( s, 90.0 ) ) + vec3( 7.0, 5.6, 3.4 ) * smoothstep( 0.9958, 0.9964, s ) );
  gl_FragColor = vec4( c, 1.0 );
}`;

/** The painted dome behind everything. */
export class Dome {
  readonly mesh: Mesh;
  private readonly material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { top: { value: new Color() }, middle: { value: new Color() }, horizon: { value: new Color() }, sunDir: { value: new Vector3(0, 0.2, -1) }, disc: { value: 0 }, time: { value: 0 } },
  });

  constructor() {
    this.mesh = new Mesh(new SphereGeometry(400, 48, 32), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
  }

  show(weather: Weather, t: number): void {
    const u = this.material.uniforms;
    u['top']!.value.set(weather.top);
    u['middle']!.value.set(weather.middle);
    u['horizon']!.value.set(weather.horizon);
    u['sunDir']!.value.copy(weather.rim).normalize();
    u['disc']!.value = weather.disc;
    u['time']!.value = t;
  }
}
