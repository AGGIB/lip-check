/**
 * The Oki mascot as a puppet. The parts are cut out of the pictures on okilang.app by scripts/cut-cat.mjs, which also
 * says where every number comes from. Units: pixels of the picture he flies on, moved to this box.
 */
export interface Size {
  readonly w: number;
  readonly h: number;
}

export const CAT_BOX: Size = { w: 720, h: 660 };

export interface CatPart extends Size {
  readonly file: string;
  readonly x: number;
  readonly y: number;
  /** The joint it turns around, inside the part. */
  readonly joint: readonly [number, number];
}

const part = (file: string, x: number, y: number, w: number, h: number, joint: readonly [number, number] = [w / 2, h / 2]): CatPart => ({ file: `/cat/${file}.webp`, x, y, w, h, joint });

/** From the back to the front. All of them hang on the trunk, which leans around NECK. */
export const LIMBS = {
  tail: part('tail', 15, 255, 235, 160, [207, 128]),
  'arm-back': part('arm-back', 150, 250, 215, 100, [170, 56]),
  'leg-back': part('leg-back', 115, 380, 190, 165, [125, 60]),
  'leg-front': part('leg-front', 235, 430, 165, 175, [101, 60]),
  body: part('body', 190, 260, 350, 260),
  'arm-front': part('arm-front', 450, 245, 250, 145, [52, 97]),
} as const;

export const NECK = [436, 300] as const;

export type Mood = 'open' | 'happy' | 'hurt' | 'wide';

/** All heads share one frame, so that a mood is only another picture in the same place. */
export const HEAD = part('head-happy', 235, -10, 420, 350, [205, 300]);
export const HEADS = { happy: '/cat/head-happy.webp', blank: '/cat/head-blank.webp', brave: '/cat/head-brave.webp', scared: '/cat/head-scared.webp' } as const;

/** Whole pictures for the moments when he does not run. */
export const SULKING = part('sit-sulking', 150, 66, 385, 576);
export const SULKING_ARMS = '/cat/sit-arms.webp';
export const SLEEPING = part('sleeping', 60, 210, 620, 472);

export const CAT_FILES: readonly string[] = [...Object.values(LIMBS).map((p) => p.file), ...Object.values(HEADS), SULKING.file, SULKING_ARMS, SLEEPING.file];
