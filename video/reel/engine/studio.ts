import {
  AdditiveBlending,
  Color,
  DataTexture,
  DirectionalLight,
  EquirectangularReflectionMapping,
  FloatType,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NearestFilter,
  NoBlending,
  OrthographicCamera,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  RGBAFormat,
  Scene,
  ShaderChunk,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  type Texture,
} from 'three';

/**
 * A small film studio on top of three.js. One picture of the film is the mean of many quick ones: in each of them the
 * lamp stands in another place, the light of the sky comes from another side, the lens looks through another point of
 * its opening and the clock is a little further. Soft shadows, light in the corners, depth of field, motion blur and
 * smooth edges all come from that mean.
 */

/** A lamp: `size` is how far its light spreads, in radians. A large one makes soft shadows. */
export interface Lamp {
  readonly from: Vector3;
  readonly size: number;
  readonly color: Color;
  readonly power: number;
  /** Share of the pictures it gets: more for a lamp whose shadows are seen. */
  readonly share: number;
}

export interface Sky {
  /** Light arriving from a direction. Below the horizon it is what the ground throws back. */
  readonly light: (direction: Vector3, into: Color) => Color;
  readonly power: number;
}

export interface Shot {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly lamps: readonly Lamp[];
  readonly sky: Sky;
  /** What has to be inside the shadows' frame. */
  readonly stage: { readonly center: Vector3; readonly radius: number };
  /** Opening of the lens, in units of the scene, and the distance that is sharp. */
  readonly lens: number;
  readonly focus: number;
}

export interface Finish {
  readonly exposure: number;
  readonly bloom: number;
  readonly vignette: number;
  readonly saturation: number;
}

/** The sky already lights everything through the sampled lamp, and reflections come from its picture: count it once. */
function lightTheStudioWay(): void {
  const once = <K extends keyof typeof ShaderChunk>(chunk: K, from: string, to: string): void => {
    if (!ShaderChunk[chunk].includes(from)) throw new Error(`three.js changed: ${chunk}`);
    ShaderChunk[chunk] = ShaderChunk[chunk].replace(from, to);
  };
  once('envmap_physical_pars_fragment', 'return PI * envMapColor.rgb * envMapIntensity;', 'return vec3( 0.0 );');
  once('lights_physical_pars_fragment', 'void RE_Direct_Physical(', 'float lampShine = 1.0;\nvoid RE_Direct_Physical(');
  once('lights_physical_pars_fragment', 'reflectedLight.directSpecular += irradiance * specularBRDF', 'reflectedLight.directSpecular += shine * irradiance * specularBRDF');
  once('lights_physical_pars_fragment', 'clearcoatSpecularDirect += ccIrradiance', 'clearcoatSpecularDirect += lampShine * ccIrradiance');
  // Fur, petals and cloth let light around the edge: the shade begins later and softer. Their shine does not.
  once(
    'lights_physical_pars_fragment',
    'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
    '#ifdef WRAP\n\tfloat facing = dot( geometryNormal, directLight.direction );\n\tfloat dotNL = saturate( ( facing + WRAP ) / ( 1.0 + WRAP ) );\n\tfloat shine = lampShine * saturate( facing ) / max( dotNL, 1e-4 );\n#else\n\tfloat dotNL = saturate( dot( geometryNormal, directLight.direction ) );\n\tfloat shine = lampShine;\n#endif',
  );
  once('lights_fragment_begin', 'directionalLight = directionalLights[ i ];', 'directionalLight = directionalLights[ i ];\n\t\tlampShine = UNROLLED_LOOP_INDEX == 0 ? 1.0 : 0.0;');
}
lightTheStudioWay();

const halton = (i: number, base: number): number => {
  let [f, r, n] = [1, 0, i + 1];
  while (n > 0) {
    f /= base;
    r += f * (n % base);
    n = Math.floor(n / base);
  }
  return r;
};

/** Points spread evenly over a disc of radius 1. */
function onDisc(i: number, n: number): readonly [number, number] {
  const r = Math.sqrt((i + 0.5) / n);
  const a = i * Math.PI * (3 - Math.sqrt(5));
  return [r * Math.cos(a), r * Math.sin(a)];
}

function onSphere(i: number, n: number, into: Vector3): Vector3 {
  const y = 1 - (2 * (i + 0.5)) / n;
  const r = Math.sqrt(1 - y * y);
  const a = i * Math.PI * (3 - Math.sqrt(5));
  return into.set(r * Math.cos(a), y, r * Math.sin(a));
}

/**
 * A number between 0 and 1 that is new in every quick picture and even over all of them. Smoke compares it with how
 * dense it is and is either there or not: the mean of the pictures is see-through, in any order of depth.
 */
export const TAKE = { value: 0 };

const QUAD_VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

class Pass {
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  constructor(readonly material: ShaderMaterial) {
    const quad = new Mesh(new PlaneGeometry(2, 2), material);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }
  draw(renderer: WebGLRenderer, target: WebGLRenderTarget | null): void {
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.camera);
  }
}

const FINISH_FRAGMENT = `
varying vec2 vUv;
uniform sampler2D tFilm, tGlow, tHaze;
uniform float exposure, bloom, vignette, saturation, aspect;
// Khronos PBR Neutral: brand colours stay what they are, only the brightest light is compressed.
vec3 neutral( vec3 c ) {
  const float startC = 0.8 - 0.04; const float desat = 0.15;
  float x = min( c.r, min( c.g, c.b ) );
  float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c -= offset;
  float peak = max( c.r, max( c.g, c.b ) );
  if ( peak < startC ) return c;
  float d = 1.0 - startC;
  float newPeak = 1.0 - d * d / ( peak + d - startC );
  c *= newPeak / peak;
  float g = 1.0 - 1.0 / ( desat * ( peak - newPeak ) + 1.0 );
  return mix( c, vec3( newPeak ), g );
}
void main() {
  vec3 c = texture2D( tFilm, vUv ).rgb;
  c += bloom * ( 0.6 * texture2D( tGlow, vUv ).rgb + 0.4 * texture2D( tHaze, vUv ).rgb );
  c *= exposure;
  vec2 q = ( vUv - 0.5 ) * vec2( aspect, 1.0 );
  c *= 1.0 - vignette * smoothstep( 0.25, 0.75, length( q ) );
  c = neutral( c );
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c = max( mix( vec3( l ), c, saturation ), 0.0 );
  gl_FragColor = vec4( c, 1.0 );
  #include <colorspace_fragment>
}`;

const BLUR_FRAGMENT = `
varying vec2 vUv;
uniform sampler2D tMap; uniform vec2 step; uniform float threshold;
void main() {
  vec3 sum = vec3( 0.0 ); float all = 0.0;
  for ( int i = -10; i <= 10; i ++ ) {
    float w = exp( - float( i * i ) / 32.0 );
    vec3 c = texture2D( tMap, vUv + float( i ) * step ).rgb;
    float l = max( c.r, max( c.g, c.b ) );
    sum += w * c * ( l <= 0.0 ? 0.0 : max( l - threshold, 0.0 ) / l ); all += w;
  }
  gl_FragColor = vec4( sum / all, 1.0 );
}`;

const film = (w: number, h: number, type: typeof FloatType | typeof HalfFloatType, depth: boolean): WebGLRenderTarget =>
  new WebGLRenderTarget(w, h, { type, format: RGBAFormat, minFilter: depth ? NearestFilter : LinearFilter, magFilter: depth ? NearestFilter : LinearFilter, depthBuffer: depth });

export class Studio {
  readonly renderer: WebGLRenderer;
  private readonly take: WebGLRenderTarget;
  private readonly sum: WebGLRenderTarget;
  private readonly small: readonly [WebGLRenderTarget, WebGLRenderTarget];
  private readonly tiny: readonly [WebGLRenderTarget, WebGLRenderTarget];
  private readonly add: Pass;
  private readonly blur: Pass;
  private readonly finish: Pass;
  private readonly lamp = new DirectionalLight();
  private readonly dome = new DirectionalLight();

  constructor(canvas: HTMLCanvasElement, private readonly width: number, private readonly height: number, shadowSize = 4096) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.take = film(width, height, HalfFloatType, true);
    this.sum = film(width, height, FloatType, false);
    this.small = [film(width >> 2, height >> 2, HalfFloatType, false), film(width >> 2, height >> 2, HalfFloatType, false)];
    this.tiny = [film(width >> 4, height >> 4, HalfFloatType, false), film(width >> 4, height >> 4, HalfFloatType, false)];
    this.add = new Pass(
      new ShaderMaterial({
        vertexShader: QUAD_VERTEX,
        fragmentShader: 'varying vec2 vUv; uniform sampler2D tMap; uniform float weight; void main() { gl_FragColor = vec4( min( texture2D( tMap, vUv ).rgb, vec3( 24.0 ) ) * weight, 1.0 ); }',
        uniforms: { tMap: { value: this.take.texture }, weight: { value: 1 } },
        blending: AdditiveBlending,
        depthTest: false,
        depthWrite: false,
        transparent: true,
      }),
    );
    this.add.material.premultipliedAlpha = true;
    this.blur = new Pass(
      new ShaderMaterial({ vertexShader: QUAD_VERTEX, fragmentShader: BLUR_FRAGMENT, uniforms: { tMap: { value: null }, step: { value: new Vector2() }, threshold: { value: 0 } }, blending: NoBlending, depthTest: false, depthWrite: false }),
    );
    this.finish = new Pass(
      new ShaderMaterial({
        vertexShader: QUAD_VERTEX,
        fragmentShader: FINISH_FRAGMENT,
        uniforms: {
          tFilm: { value: this.sum.texture },
          tGlow: { value: this.small[0].texture },
          tHaze: { value: this.tiny[0].texture },
          exposure: { value: 1 },
          bloom: { value: 0 },
          vignette: { value: 0 },
          saturation: { value: 1 },
          aspect: { value: width / height },
        },
        blending: NoBlending,
        depthTest: false,
        depthWrite: false,
      }),
    );
    // The sky's shadows are blurred far more than the sun's: a few dozen of them have to melt into one soft shade.
    for (const [light, size, blur] of [[this.lamp, shadowSize, 2.4], [this.dome, shadowSize / 2, 16]] as const) {
      light.castShadow = true;
      light.shadow.mapSize.set(size, size);
      light.shadow.bias = -0.0002;
      light.shadow.normalBias = 0.005;
      light.shadow.radius = blur;
    }
  }

  /** A picture of the sky for things that mirror it. */
  mirror(sky: Sky): Texture {
    const [w, h] = [512, 256];
    const data = new Float32Array(w * h * 4);
    const [direction, color] = [new Vector3(), new Color()];
    for (let j = 0; j < h; j += 1) {
      for (let i = 0; i < w; i += 1) {
        const lat = ((j + 0.5) / h - 0.5) * Math.PI;
        const lon = ((i + 0.5) / w - 0.5) * 2 * Math.PI;
        direction.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
        sky.light(direction, color);
        data.set([color.r, color.g, color.b, 1], 4 * (i + w * j));
      }
    }
    const picture = new DataTexture(data, w, h, RGBAFormat, FloatType);
    picture.mapping = EquirectangularReflectionMapping;
    [picture.minFilter, picture.magFilter] = [LinearFilter, LinearFilter];
    picture.needsUpdate = true;
    const maker = new PMREMGenerator(this.renderer);
    const { texture } = maker.fromEquirectangular(picture);
    picture.dispose();
    return texture;
  }

  private aim(light: DirectionalLight, from: Vector3, { center, radius }: Shot['stage']): void {
    light.position.copy(center).addScaledVector(from, radius * 3);
    light.target.position.copy(center);
    light.target.updateMatrixWorld();
    const eye = light.shadow.camera;
    if (eye.right !== radius) {
      [eye.left, eye.right, eye.top, eye.bottom, eye.near, eye.far] = [-radius, radius, radius, -radius, radius, radius * 5];
      eye.updateProjectionMatrix();
    }
  }

  /** Every lamp gets its share of the pictures, spread evenly over them, and shines from a new point of itself each time. */
  private shine(lamps: readonly Lamp[], stage: Shot['stage'], i: number, n: number): void {
    const shares = lamps.reduce((s, l) => s + l.share, 0);
    const pick = ((i * 0.61803398875) % 1) * shares;
    let passed = 0;
    const lamp = lamps.find((l) => (passed += l.share) > pick) ?? lamps[lamps.length - 1]!;
    const [a, b] = onDisc(i, n);
    const from = lamp.from.clone().normalize();
    const side = new Vector3(-from.z, 0, from.x).normalize();
    const up = new Vector3().crossVectors(from, side);
    from.addScaledVector(side, a * lamp.size).addScaledVector(up, b * lamp.size).normalize();
    this.aim(this.lamp, from, stage);
    this.lamp.color.copy(lamp.color);
    this.lamp.intensity = (lamp.power * shares) / lamp.share;
  }

  /** The sky: 4 pi / n for each of n directions, spread over the whole sphere; the order keeps every part of the film even. */
  private glow(sky: Sky, stage: Shot['stage'], i: number, n: number): void {
    const [from, color] = [new Vector3(), new Color()];
    onSphere((i * 29) % n, n, from);
    sky.light(from, color);
    this.aim(this.dome, from, stage);
    this.dome.color.copy(color);
    this.dome.intensity = 4 * Math.PI * sky.power;
  }

  /** Looks through one point of the lens: near and far things move apart, the plane in focus stays. */
  private look(camera: PerspectiveCamera, lens: number, focus: number, i: number, n: number): void {
    camera.matrixAutoUpdate = false;
    camera.matrixWorldAutoUpdate = false;
    camera.setViewOffset(this.width, this.height, halton(i, 2) - 0.5, halton(i, 3) - 0.5, this.width, this.height);
    const [lx, ly] = onDisc((i * 7) % n, n);
    const [ox, oy] = [lx * lens, ly * lens];
    // The eye moves by (ox, oy), the frustum leans back so that the plane in focus stays where it was.
    const p = camera.projectionMatrix.elements;
    p[8]! -= (p[0]! * ox) / focus;
    p[9]! -= (p[5]! * oy) / focus;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrix();
    camera.matrixWorld.copy(camera.matrix);
    const m = camera.matrixWorld.elements;
    camera.matrixWorld.setPosition(m[12]! + m[0]! * ox + m[4]! * oy, m[13]! + m[1]! * ox + m[5]! * oy, m[14]! + m[2]! * ox + m[6]! * oy);
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  }

  /**
   * @param at puts the scene into its state at a moment
   * @param shutter how long the film is exposed, in seconds, from `t` on: a picture never looks back over a cut
   */
  shoot(at: (t: number) => Shot, t: number, shutter: number, samples: number, finish: Finish, poses = 8): void {
    const { renderer } = this;
    renderer.setRenderTarget(this.sum);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    this.add.material.uniforms['weight']!.value = 1 / samples;
    const steps = Math.min(poses, samples);
    let shot: Shot | null = null;
    let step = -1;

    for (let i = 0; i < samples; i += 1) {
      const nextStep = Math.floor((i * steps) / samples);
      if (nextStep !== step || !shot) {
        step = nextStep;
        shot = at(t + (shutter * (step + 0.5)) / steps);
      }
      const { scene, camera, lamps, sky, stage, lens, focus } = shot;
      if (this.lamp.parent !== scene) scene.add(this.lamp, this.lamp.target, this.dome, this.dome.target);
      TAKE.value = (i * 0.7548776662) % 1;
      this.shine(lamps, stage, i, samples);
      this.glow(sky, stage, i, samples);
      this.look(camera, lens, focus, i, samples);
      renderer.setRenderTarget(this.take);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.autoClear = false;
      this.add.draw(renderer, this.sum);
      renderer.autoClear = true;
    }
    this.develop(finish);
  }

  private spread(from: Texture, [a, b]: readonly [WebGLRenderTarget, WebGLRenderTarget], threshold: number): void {
    const { uniforms } = this.blur.material;
    uniforms['tMap']!.value = from;
    uniforms['threshold']!.value = threshold;
    uniforms['step']!.value.set(1 / a.width, 0);
    this.blur.draw(this.renderer, b);
    uniforms['tMap']!.value = b.texture;
    uniforms['threshold']!.value = 0;
    uniforms['step']!.value.set(0, 1 / a.height);
    this.blur.draw(this.renderer, a);
  }

  private develop({ exposure, bloom, vignette, saturation }: Finish): void {
    this.spread(this.sum.texture, this.small, 0.75);
    this.spread(this.small[0].texture, this.tiny, 0);
    const { uniforms } = this.finish.material;
    uniforms['exposure']!.value = exposure;
    uniforms['bloom']!.value = bloom;
    uniforms['vignette']!.value = vignette;
    uniforms['saturation']!.value = saturation;
    this.finish.draw(this.renderer, null);
  }
}
