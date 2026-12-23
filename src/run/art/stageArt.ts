import type { Course } from '../../drills/drills';
import type { ObstacleId, RunWord } from '../runWords';
import { CAT_FILES, HEADS, LIMBS, SLEEPING, SULKING, SULKING_ARMS } from './catParts';
import { trophyFiles } from './worn';

const BANG = '/run/bang.webp';
export const STRIP_FILES = ['clouds', 'mountains', 'hills', 'meadow', 'road'].map((name) => `/run/${name}.webp`);

/** What the home screen shows first: the stage comes in when all of it is there, so nothing else belongs here. */
const homeArt = (obstacle: ObstacleId): readonly string[] => [...STRIP_FILES, ...Object.values(LIMBS).map((part) => part.file), HEADS.happy, `/run/${obstacle}.webp`];

/** What the demo on the home screen needs a moment later, in that order: he jumps, he lands, he runs into two things. */
const demoArt = (first: ObstacleId, second: ObstacleId): readonly string[] => [
  ...[HEADS.brave, HEADS.blank, HEADS.scared, BANG, SULKING.file, `/run/${second}.webp`],
  ...[...trophyFiles(first), ...trophyFiles(second), SULKING_ARMS],
];

/** Each course has pictures of its own: nobody waits for those of the other one. */
export const HOME_ART: Readonly<Record<Course, readonly string[]>> = { en: homeArt('sink'), es: homeArt('jelado') };
export const DEMO_ART: Readonly<Record<Course, readonly string[]>> = { en: demoArt('sink', 'vest'), es: demoArt('jelado', 'vaso') };

/** The run before sunrise. */
export const DAWN_ART: readonly string[] = [...STRIP_FILES, SLEEPING.file];

/** Every picture of the run. */
export const runArt = (words: readonly RunWord[]): readonly string[] => [
  ...new Set([...STRIP_FILES, ...CAT_FILES, BANG, ...words.flatMap(({ obstacle }) => [`/run/${obstacle}.webp`, ...trophyFiles(obstacle)])]),
];
