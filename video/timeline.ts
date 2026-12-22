/**
 * The launch video's timeline, shared by the picture (video/src) and the soundtrack (video/audio), so cuts land on
 * the beat. 120 BPM: one beat = 0.5 s, one bar = 2 s.
 *
 * The cut follows the launch-video grammar of the references (Higgsfield's launches on X): a cold open on the
 * result, a title card, a fast montage of capabilities (a shot every 1.5–3 s), a strobe recap, a minimal end card.
 */
export const BPM = 120;
export const BEAT_S = 60 / BPM;
export const BAR_S = BEAT_S * 4;
export const FPS = 30;

export type ShotId =
  | 'say'
  | 'hear'
  | 'title'
  | 'lips'
  | 'ear'
  | 'record'
  | 'verdict'
  | 'proof'
  | 'spanish'
  | 'practice'
  | 'cards'
  | 'dare'
  | 'message'
  | 'friend'
  | 'device'
  | 'recap'
  | 'logo'
  | 'end';

export interface Shot {
  readonly id: ShotId;
  readonly start: number;
  readonly end: number;
}

/** Shot lengths in beats, in order. They add up to 80 beats: 40 s. */
const SHOT_BEATS: ReadonlyArray<readonly [ShotId, number]> = [
  ['say', 4],
  ['hear', 4],
  ['title', 4],
  ['lips', 4],
  ['ear', 4],
  ['record', 4],
  ['verdict', 4],
  ['proof', 3],
  ['spanish', 6],
  ['practice', 6],
  ['cards', 5],
  ['dare', 4],
  ['message', 3],
  ['friend', 5],
  ['device', 4],
  ['recap', 8],
  ['logo', 4],
  ['end', 4],
];

function layOut(beats: ReadonlyArray<readonly [ShotId, number]>): Shot[] {
  let at = 0;
  return beats.map(([id, length]) => {
    const shot = { id, start: at * BEAT_S, end: (at + length) * BEAT_S };
    at += length;
    return shot;
  });
}

export const SHOTS: readonly Shot[] = layOut(SHOT_BEATS);

export const DURATION_S = SHOTS[SHOTS.length - 1]?.end ?? 0;

export function shotAt(t: number): { readonly shot: Shot; readonly local: number } {
  const shot = SHOTS.find((s) => t >= s.start && t < s.end) ?? SHOTS[SHOTS.length - 1];
  if (!shot) throw new Error('timeline has no shots');
  return { shot, local: t - shot.start };
}

export function shotStart(id: ShotId): number {
  const shot = SHOTS.find((s) => s.id === id);
  if (!shot) throw new Error(`no shot ${id}`);
  return shot.start;
}

/**
 * The recap strobe: six one-beat flashes, then four half-beat flashes into the logo. Seconds from the recap's start.
 */
export const RECAP_FLASHES: readonly number[] = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.25, 3.5, 3.75];

/** Moments the soundtrack accents (seconds): the "vell" glitch, the title hit, the recap build, the logo hit. */
export const ACCENTS = {
  glitch: shotStart('hear'),
  title: shotStart('title'),
  breakdown: shotStart('device'),
  recap: shotStart('recap'),
  finale: shotStart('logo'),
  end: shotStart('end'),
} as const;
