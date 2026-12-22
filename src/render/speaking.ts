import type { Course, Sound } from '../drills/drills';
import { blendMouths, mouthShape, type Mouth, type MouthShape } from './lipShapes';

/** One pose of a drawn mouth saying a word: reached at `at` ms, with the voice this loud (0–1). */
interface Pose {
  readonly at: number;
  readonly shape: MouthShape;
  readonly voice: number;
}

export interface Speech {
  readonly poses: readonly Pose[];
  /** Length of the loop, rest included. */
  readonly length: number;
  /** The moment that shows the judged sound best: the still frame for reduced motion. */
  readonly key: number;
}

/** The right shape for each sound, as a learner should copy it. */
export const TARGET_MOUTH: Readonly<Record<Sound, MouthShape>> = {
  W: 'round',
  V: 'lipTeeth',
  TH: 'dental',
  B: 'closed',
  H: 'open',
  O: 'round',
};

function starting(shape: MouthShape): Speech {
  return {
    poses: [
      { at: 0, shape: 'rest', voice: 0 },
      { at: 350, shape, voice: 0.25 },
      { at: 1050, shape, voice: 0.6 },
      { at: 1300, shape: 'open', voice: 1 },
      { at: 1600, shape: 'open', voice: 0.8 },
      { at: 1900, shape: 'spread', voice: 0.3 },
      { at: 2200, shape: 'rest', voice: 0 },
    ],
    length: 3000,
    key: 700,
  };
}

/** The test word of each sound, said slowly with its key shape held. */
export const SPEECH_OF: Readonly<Record<Sound, Speech>> = {
  W: starting('round'),
  V: starting('lipTeeth'),
  TH: starting('dental'),
  B: starting('closed'),
  H: starting('open'),
  O: {
    poses: [
      { at: 0, shape: 'rest', voice: 0 },
      { at: 250, shape: 'open', voice: 0.9 },
      { at: 500, shape: 'closed', voice: 0.4 },
      { at: 750, shape: 'spread', voice: 0.9 },
      { at: 1050, shape: 'round', voice: 0.8 },
      { at: 1900, shape: 'round', voice: 0.5 },
      { at: 2200, shape: 'rest', voice: 0 },
    ],
    length: 3000,
    key: 1500,
  },
};

/** The start poster: a smile that is a mouth at first glance, then the course's telling word ("well", "amigo"). */
function poster(...word: readonly MouthShape[]): Speech {
  const said = word.map((shape, i): Pose => ({ at: 900 + i * 420, shape, voice: 0.95 - 0.1 * i }));
  const end = 900 + word.length * 420;
  return {
    poses: [{ at: 0, shape: 'smile', voice: 0.3 }, { at: 480, shape: 'smile', voice: 0.3 }, ...said, { at: end + 200, shape: 'smile', voice: 0.3 }],
    length: end + 1400,
    key: 240,
  };
}

export const POSTER_SPEECH: Readonly<Record<Course, Speech>> = {
  en: poster('round', 'open', 'spread'),
  es: poster('open', 'closed', 'spread', 'round'),
};

const ease = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export interface SpeakingMoment {
  readonly mouth: Mouth;
  readonly voice: number;
}

export function speakingAt({ poses, length }: Speech, ms: number): SpeakingMoment {
  const t = ((ms % length) + length) % length;
  const next = poses.findIndex((p) => p.at > t);
  const to = poses[next === -1 ? poses.length - 1 : next] ?? poses[0]!;
  const from = next === -1 ? to : (poses[next - 1] ?? to);
  const k = to.at === from.at ? 1 : ease((t - from.at) / (to.at - from.at));
  return { mouth: blendMouths(mouthShape(from.shape), mouthShape(to.shape), k), voice: from.voice + (to.voice - from.voice) * k };
}

/** A stand-in voice for drawn mouths: loudness `level` spread over pitch bands with some life in it. */
export function drawnVoice(level: number, ms: number, bands = 10): readonly number[] {
  return Array.from({ length: bands }, (_, b) => level * (0.55 + 0.45 * Math.sin(ms / 90 + b * 1.9) * Math.sin(ms / 230 + b)));
}
