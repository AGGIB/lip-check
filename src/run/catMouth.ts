import type { Baseline, LipFeatures } from '../lips/types';

/** The cat's mouth, each part 0–1. */
export interface CatMouth {
  readonly open: number;
  readonly round: number;
  readonly wide: number;
}

export const CLOSED_MOUTH: CatMouth = { open: 0, round: 0, wide: 0 };
export const LAUGHING: CatMouth = { open: 0.8, round: 0, wide: 0.75 };

/** Resting lips of an average face, until the learner's own are measured. */
const AVERAGE: Pick<Baseline, 'mouthWidth' | 'innerGap'> = { mouthWidth: 0.56, innerGap: 0.02 };
/** Gap between the lips (in distances between the eyes) that opens his mouth all the way: he exaggerates a little. */
const FULL_GAP = 0.32;

const unit = (v: number): number => Math.min(1, Math.max(0, v));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** What the learner's lips do, as a cat would. */
export function mouthOf(f: LipFeatures, baseline: Baseline | null): CatMouth {
  const rest = baseline ?? AVERAGE;
  const width = f.mouthWidth / rest.mouthWidth - 1;
  const round = unit(Math.max(f.pucker * 0.7, -width * 3.2));
  return {
    open: unit((f.innerGap - rest.innerGap - 0.02) / FULL_GAP),
    round,
    wide: unit(Math.max(width * 3, f.smile * 0.9) - round),
  };
}

export function blendMouth(a: CatMouth, b: CatMouth, t: number): CatMouth {
  return { open: mix(a.open, b.open, t), round: mix(a.round, b.round, t), wide: mix(a.wide, b.wide, t) };
}

/** Path data in the units of the head, from the tip of the nose down. `cavity` is empty while the mouth is closed. */
export interface MouthPaths {
  readonly lip: string;
  readonly cavity: string;
  readonly tongue: string;
}

const CLOSED_BELOW = 0.06;
/** From the nose to the lips. */
const STEM = 8;
const n = (v: number): string => (Math.round(v * 10) / 10).toString();

/** Closed it is the mascot's own smile; open it is the mouth he has when he is startled. */
export function mouthPaths({ open, round, wide }: CatMouth): MouthPaths {
  const half = 25 + 9 * wide - 10 * round + 3 * open;
  const dip = 13 - 8 * round + 3 * wide;
  const [left, right] = [n(-half), n(half)];
  const smile = `M${left} ${n(STEM - 2)}Q${n(-half * 0.55)} ${n(STEM + dip)} 0 ${n(STEM + 1)}Q${n(half * 0.55)} ${n(STEM + dip)} ${right} ${n(STEM - 2)}`;
  const stem = `M0 0V${STEM + 1}`;
  if (open < CLOSED_BELOW && round < 0.35) return { lip: `${stem}${smile}`, cavity: '', tongue: '' };

  const height = 9 + 33 * open + 7 * round;
  const floor = STEM + height;
  const cavity = `M0 ${n(STEM - 1)}C${n(half * 0.5)} ${n(STEM - 3)} ${n(half * 1.04)} ${n(STEM + 1)} ${right} ${n(STEM + height * 0.34)}C${n(half * 0.96)} ${n(floor - height * 0.06)} ${n(half * 0.5)} ${n(floor)} 0 ${n(floor)}C${n(-half * 0.5)} ${n(floor)} ${n(-half * 0.96)} ${n(floor - height * 0.06)} ${left} ${n(STEM + height * 0.34)}C${n(-half * 1.04)} ${n(STEM + 1)} ${n(-half * 0.5)} ${n(STEM - 3)} 0 ${n(STEM - 1)}Z`;
  const w = half * 0.6;
  const tongue = `M${n(-w)} ${n(floor - height * 0.12)}Q0 ${n(floor - height * 0.72)} ${n(w)} ${n(floor - height * 0.12)}Q0 ${n(floor + height * 0.02)} ${n(-w)} ${n(floor - height * 0.12)}Z`;
  return { lip: stem, cavity, tongue };
}
