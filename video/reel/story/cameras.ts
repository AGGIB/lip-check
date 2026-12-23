import { PerspectiveCamera, Vector3 } from 'three';
import { drift, go, inOutCubic, outCubic, outExpo, smooth, sway, track, track3, type Triple } from '../engine/motion';
import { GOLDEN, MORNING, type Weather } from '../world/sky';
import { flightAt } from './acting';
import { END, FLIGHT, LESSON, PHONE, SINK, VET, WHALE } from './cues';
import { FRAME } from './stagecraft';

/** Where the film is looked at from, how wide, and what has to be sharp. */
export interface View {
  readonly eye: Triple;
  readonly at: Triple;
  /** Height of the picture in degrees. */
  readonly angle: number;
  readonly lens: number;
  readonly focus: number;
  readonly weather: Weather;
  readonly stage: { readonly center: Triple; readonly radius: number };
}

const between = (a: Triple, b: Triple): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const view = (eye: Triple, at: Triple, angle: number, more: Partial<View> = {}): View => ({
  eye,
  at,
  angle,
  lens: 0.024,
  focus: between(eye, [0, 1.4, 0.35]),
  weather: MORNING,
  stage: { center: [0, 1.6, 0], radius: 5.6 },
  ...more,
});

function sinkView(t: number): View {
  const z = track(t, [[0, 11.3], [SINK.hit - 0.05, 10.9, (k) => k], [SINK.hit + 0.12, 10.5, outCubic], [VET.from, 9.7, (k) => k]]);
  return view([0.25 - 0.1 * t, 1.62, z], [0, 1.66, 0], 30);
}

function vetView(t: number): View {
  const zoom = go(t, VET.panic + 0.02, VET.panic + 0.15, outExpo) * (1 - go(t, VET.hit - 0.02, VET.hit + 0.09, outCubic));
  const eye = track3(t, [[VET.from, [-2.5, 1.85, 10.4]], [WHALE.from, [-1.9, 1.8, 9.9], (k) => k]]);
  return view(eye, [0, 1.62 + 0.03 * zoom, 0], 30 - 13 * zoom);
}

function whaleView(t: number): View {
  const { from, shadow, hit, grin } = WHALE;
  const [near, far, close] = [[0.2, 1.75, 11], [1.3, 2.7, 18.6], [0.3, 1.65, 13.7]] as const;
  const eye = t < grin ? track3(t, [[from, near], [shadow - 0.1, [0.15, 1.75, 10.8]], [hit - 0.1, far, inOutCubic]]) : track3(t, [[grin, far], [grin + 0.95, close, inOutCubic], [LESSON.from, [0.15, 1.6, 13.2], (k) => k]]);
  const at = t < grin ? track3(t, [[from, [0, 1.66, 0]], [shadow - 0.1, [0, 1.7, 0]], [hit - 0.1, [0, 2.75, -0.6], inOutCubic]]) : track3(t, [[grin, [0, 2.75, -0.6]], [grin + 0.95, [0.02, 1.36, 1.6], inOutCubic], [LESSON.from, [0.02, 1.32, 1.6], (k) => k]]);
  const face: Triple = t < hit ? [0, 1.4, 0.35] : [0, 0.6, 3.2];
  return view(eye, at, 30, { focus: between(eye, face), stage: { center: [0, 2.6, 0], radius: 11 } });
}

function lessonView(t: number): View {
  const { from, gold } = LESSON;
  const back = go(t, gold - 0.03, gold + 0.24, outCubic);
  const eye: Triple = [0.35 - 0.12 * (t - from), 1.6, 5.35 - 0.1 * (t - from) + 1.75 * back];
  const at: Triple = [0, 1.62 - 0.12 * back, 0];
  return view(eye, at, 30, { lens: 0.02, focus: between(eye, [0, 1.4, 0.45]), stage: { center: [0, 1.3, 0], radius: 3.4 } });
}

/** Runs along with him, low over the grass: he crosses the sun. */
function flightView(t: number): View {
  const [x, y] = flightAt(t);
  const along = 0.8 * x + 0.12;
  const eye: Triple = [along, 0.72, 7.5];
  return view(eye, [along + 0.02, 2.02 + 0.12 * (y - 2), 0], 36, { focus: 7.2, weather: GOLDEN, stage: { center: [along, 1.7, 0], radius: 4.6 } });
}

function phoneView(t: number): View {
  const k = (t - PHONE.from) / (END.from - PHONE.from);
  const eye: Triple = [1.8 - 2.4 * smooth(k), 3.6, 11.2 - 0.5 * k];
  return view(eye, [0, 3.72, 0], 30, { focus: between(eye, [0, 3.6, 0.1]), stage: { center: [0, 2.4, 0], radius: 5.6 } });
}

const endView = (t: number): View => view([0.1, 1.62, 11.2 - 0.32 * (t - END.from)], [0, 1.66, 0], 30);

function viewAt(t: number): View {
  if (t < VET.from) return sinkView(t);
  if (t < WHALE.from) return vetView(t);
  if (t < LESSON.from) return whaleView(t);
  if (t < FLIGHT.from) return lessonView(t);
  if (t < PHONE.from) return flightView(t);
  if (t < END.from) return phoneView(t);
  return endView(t);
}

/** Blows that shake the ground: when and how hard. */
const BLOWS = [[SINK.hit, 0.11], [VET.hit, 0.055], [WHALE.hit, 0.32], [FLIGHT.land, 0.05]] as const;

/** `hold` leaves the blows out: things hung in the picture must not be thrown from a shaken place. */
export function aim(camera: PerspectiveCamera, t: number, hold = false): View {
  const v = viewAt(t);
  const shake = hold ? 0 : 1;
  const [sx, sy] = BLOWS.reduce(([x, y], [at, size]) => [x + size * 0.6 * sway(t - at, 8.5, 0.16), y - size * sway(t - at, 11, 0.17)] as const, [0, 0] as readonly [number, number]);
  const hand = 0.012 * between(v.eye, v.at) * 0.22;
  camera.fov = v.angle;
  camera.aspect = FRAME.width / FRAME.height;
  camera.near = 0.1;
  camera.far = 900;
  camera.position.set(v.eye[0] + shake * sx + hand * drift(t, 1), v.eye[1] + shake * sy + hand * drift(t, 2), v.eye[2]);
  camera.up.set(0, 1, 0);
  // The studio moves the finished matrix by hand for every ray through the lens; here it follows the position again.
  [camera.matrixAutoUpdate, camera.matrixWorldAutoUpdate] = [true, true];
  camera.lookAt(new Vector3(v.at[0] + shake * sx * 1.4, v.at[1] + shake * sy * 1.5, v.at[2]));
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return v;
}
