import type { ObstacleId } from '../runWords';
import BOXES from './boxes.json';
import { HEAD, SULKING, type Size } from './catParts';

export interface Placed extends Size {
  readonly file: string;
  readonly x: number;
  readonly y: number;
  readonly turn: number;
  /** Sits on the nose, which every face has somewhere else: cat.css moves it along. */
  readonly nose?: true;
}

type PictureName = keyof typeof BOXES;

/** A picture and where its own drawing began, before the empty margins were cut off. */
export function picture(name: PictureName, k = 1, dx = 0, dy = 0, turn = 0): Placed {
  const [x, y, w, h] = BOXES[name] as [number, number, number, number];
  return { file: `/run/${name}.webp`, x: dx + k * x, y: dy + k * y, w: k * w, h: k * h, turn };
}

/** Things on the head were drawn for a head of 200 units; this is where that head lies in the frame of the pictures. */
const K = 1.78;
const on = (name: PictureName, { k = K, dx = 0, dy = 0, turn = 0 } = {}): Placed => picture(name, k, 19 + dx, 32 + dy, turn);

export interface Trophy {
  /** In the frame of the heads. */
  readonly head?: Placed;
  /** In the frame of the running body, and in the frame of the sitting cat. */
  readonly body?: Placed;
  readonly sitting?: Placed;
}

/** What each obstacle leaves on him. Within a course every place on the cat belongs to one of them, so that all fit at once. */
export const TROPHIES: Readonly<Record<ObstacleId, Trophy>> = {
  sink: { head: on('worn-sink', { dx: 4 }) },
  vest: { body: picture('worn-vest-run'), sitting: picture('worn-vest-sit') },
  wet: { head: on('worn-wet', { k: 1.4, dx: -12, dy: -140 }) },
  sick: { head: on('worn-sick', { k: 2.1, dx: -41, dy: -50 }) },
  veal: { head: on('worn-veal', { k: 1.55, dx: 46, dy: 74 }) },
  west: { head: on('worn-west', { k: 1.5, dx: 26, dy: 10 }) },
  tin: { head: on('worn-tin', { k: 1.5, dx: 62, dy: 8 }) },
  vine: { head: on('worn-vine', { dy: 10 }) },
  whale: { head: on('worn-whale', { k: 1.4, dx: 48, dy: 40 }) },

  jola: { head: on('worn-jola') },
  vaca: { body: picture('worn-vaca-run'), sitting: picture('worn-vaca-sit') },
  puerta: { head: on('worn-puerta') },
  jelado: { head: on('worn-jelado') },
  vaso: { head: { ...on('worn-vaso'), nose: true } },
  caballa: { head: on('worn-caballa') },
  joya: { head: on('worn-joya', { dy: 8 }) },
  volcan: { head: on('worn-volcan') },
  rata: { head: on('worn-rata') },
};

/** The pictures a trophy needs. */
export const trophyFiles = (id: ObstacleId): readonly string[] => [TROPHIES[id].head, TROPHIES[id].body, TROPHIES[id].sitting].flatMap((p) => (p ? [p.file] : []));

/** The sitting cat holds his head a little smaller and to the side: the middle between his eyes, there and in the frame of the heads. */
export const SITTING_HEAD = { x: 182, y: 194.5, of: [219.5, 249.5], scale: 0.95, turn: -10.8 } as const;
export const SITTING_FRAME: Placed & { readonly origin: readonly [number, number] } = {
  file: SULKING.file,
  x: SITTING_HEAD.x - SITTING_HEAD.of[0],
  y: SITTING_HEAD.y - SITTING_HEAD.of[1],
  w: HEAD.w,
  h: HEAD.h,
  turn: SITTING_HEAD.turn,
  origin: [SITTING_HEAD.of[0], SITTING_HEAD.of[1]],
};
