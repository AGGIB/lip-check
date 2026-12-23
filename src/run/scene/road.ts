import type { Ease } from './track';

/**
 * How the road runs under the cat: units of the scene, milliseconds, units per second. Whatever stands on the road goes with
 * it, so nothing ever skates. On every stretch the way is a cubic of the time, and that is exactly what
 * cubic-bezier(1/3, a, 2/3, b) draws: the browser plays it alone while we still know where everything is.
 */
export interface Stretch {
  /** Units covered. Negative: backwards. */
  readonly by: number;
  readonly ms: number;
  /** Speed at the beginning and at the end. */
  readonly from: number;
  readonly to: number;
}

export interface Place {
  /** Units covered since the start. */
  readonly at: number;
  readonly speed: number;
}

/** Something that moves by `factor` units for every unit of the road. With a `period` its picture repeats, and it stays within one. */
export interface Rider {
  readonly start: number;
  readonly factor: number;
  readonly period?: number;
}

export interface RoadFrame {
  readonly x: number;
  readonly offset: number;
  readonly ease: Ease;
}

const RAMP_MS = 220;
const BRAKE_MS = 460;
const EVEN: Ease = [1 / 3, 1 / 3, 2 / 3, 2 / 3];
/** Shorter ways and times than these are rounding errors. */
const NOTHING = 1e-7;

function along({ by, ms, from, to }: Stretch, u: number): Place {
  const [a, b] = [(from * ms) / 1000, (to * ms) / 1000];
  return {
    at: a * u * (1 - u) ** 2 + by * u * u * (3 - 2 * u) + b * u * u * (u - 1),
    speed: ((a * (1 - u) * (1 - 3 * u) + by * 6 * u * (1 - u) + b * u * (3 * u - 2)) * 1000) / ms,
  };
}

/** The piece of a stretch between two shares of its time. */
function cut(stretch: Stretch, u0: number, u1: number): Stretch {
  const [p, q] = [along(stretch, u0), along(stretch, u1)];
  return { by: q.at - p.at, ms: (u1 - u0) * stretch.ms, from: p.speed, to: q.speed };
}

/** Speeds up or slows down evenly. */
export const change = (from: number, to: number, ms: number): Stretch => ({ by: (((from + to) / 2) * ms) / 1000, ms, from, to });

/** Covers `by` units in `ms`: takes up a steady speed and keeps it to the end. */
export function arrive(speed: number, by: number, ms: number): readonly Stretch[] {
  const ramp = Math.min(RAMP_MS, ms / 3);
  const steady = (by * 1000 - (speed * ramp) / 2) / (ms - ramp / 2);
  return [change(speed, steady, ramp), change(steady, steady, ms - ramp)];
}

/** Covers `by` units in `ms` and stands still at the end. */
export function halt(speed: number, by: number, ms: number): readonly Stretch[] {
  const [ramp, brake] = [Math.min(RAMP_MS, ms / 3), Math.min(BRAKE_MS, ms / 3)];
  const steady = (by * 1000 - (speed * ramp) / 2) / (ms - ramp / 2 - brake / 2);
  return [change(speed, steady, ramp), change(steady, steady, ms - ramp - brake), change(steady, 0, brake)];
}

/** Where the road is after `ms`. Past the end it stays there. */
export function placeAt(road: readonly Stretch[], ms: number): Place {
  let [covered, left, speed] = [0, ms, 0];
  for (const stretch of road) {
    if (left < stretch.ms) {
      const { at, speed: now } = along(stretch, Math.max(0, left) / stretch.ms);
      return { at: covered + at, speed: now };
    }
    [covered, left, speed] = [covered + stretch.by, left - stretch.ms, stretch.to];
  }
  return { at: covered, speed };
}

/** Pieces that go one way only: cut where the road turns round. */
function oneWay(stretch: Stretch): readonly Stretch[] {
  const [a, b] = [(stretch.from * stretch.ms) / 1000, (stretch.to * stretch.ms) / 1000];
  const [p, q, r] = [3 * a - 6 * stretch.by + 3 * b, -4 * a + 6 * stretch.by - 2 * b, a]; // the speed is p u² + q u + r
  const root = Math.sqrt(q * q - 4 * p * r);
  const turns = (Math.abs(p) < NOTHING ? [-r / q] : [(-q - root) / (2 * p), (-q + root) / (2 * p)]).filter((u) => u > 1e-4 && u < 1 - 1e-4);
  const marks = [0, ...turns.sort((x, y) => x - y), 1];
  return marks.slice(1).map((u, i) => (marks.length === 2 ? stretch : cut(stretch, marks[i]!, u)));
}

/** The share of its time after which a one-way stretch has covered `way` units. */
function reaching(stretch: Stretch, way: number): number {
  let [low, high] = [0, 1];
  for (let i = 0; i < 40; i += 1) {
    const middle = (low + high) / 2;
    if (Math.abs(along(stretch, middle).at) < way) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

interface Leg {
  readonly x0: number;
  readonly x1: number;
  readonly ms: number;
  readonly ease: Ease;
}

function leg(x0: number, x1: number, { by, ms, from, to }: Stretch): Leg {
  const third = ms / 1000 / 3 / by;
  return { x0, x1, ms, ease: Math.abs(by) < NOTHING ? EVEN : [1 / 3, from * third, 2 / 3, 1 - to * third] };
}

/** Cuts a one-way piece wherever the picture has to start over. */
function wrapped(piece: Stretch, x: number, { factor, period }: Rider): readonly Leg[] {
  if (period === undefined) return [leg(x, x + piece.by * factor, piece)];
  const left = piece.by * factor < 0;
  // Going left it runs from 0 to the end of the picture, going right from there to 0.
  const start = left && x <= -period + NOTHING ? x + period : !left && x >= -NOTHING ? x - period : x;
  const [way, room] = [piece.by * factor, left ? start + period : -start];
  if (Math.abs(way) <= room) return [leg(start, start + way, piece)];
  const u = reaching(piece, room / Math.abs(factor));
  const end = left ? -period : 0;
  return [leg(start, end, cut(piece, 0, u)), ...wrapped(cut(piece, u, 1), end, { start: end, factor, period })];
}

/** Keyframes that make something go with the road. */
export function framesOf(road: readonly Stretch[], rider: Rider): readonly RoadFrame[] {
  const total = road.reduce((sum, s) => sum + s.ms, 0);
  let x = rider.start;
  const legs = road.flatMap(oneWay).flatMap((piece) => {
    const parts = wrapped(piece, x, rider);
    x = parts.at(-1)!.x1;
    return parts;
  });
  const lasting = legs.filter((l) => l.ms > NOTHING);
  let ms = 0;
  return lasting.flatMap((l, i) => {
    const offset = ms / total;
    ms += l.ms;
    const end: RoadFrame = { x: l.x1, offset: i === lasting.length - 1 ? 1 : ms / total, ease: EVEN };
    const jumps = lasting[i + 1] === undefined || Math.abs(lasting[i + 1]!.x0 - l.x1) > NOTHING;
    return jumps ? [{ x: l.x0, offset, ease: l.ease }, end] : [{ x: l.x0, offset, ease: l.ease }];
  });
}
