import type { MistakeKind, Sound } from '../drills/drills';
import type { SoundProbabilities } from '../voice/soundModel';

/** One small multinomial regression per exercise. Each row is an intercept followed by one coefficient per input. */
export interface Calibration {
  readonly inputs: readonly string[];
  readonly rows: Readonly<Partial<Record<MistakeKind | 'ok' | 'OTHER', readonly number[]>>>;
}

export type Calibrations = Readonly<Record<Sound, Calibration>>;

/** Spanish V may be a stop in isolation (B) or soft in running speech (SB). The training clips are mostly the latter. */
export function features(sound: Sound, inputs: readonly string[], heard: SoundProbabilities): number[] {
  return inputs.map((key) => {
    const p = heard[key] ?? 0;
    const both = sound === 'B' && key === 'B' ? p + (heard.SB ?? 0) : p;
    return Math.log(0.02 + both);
  });
}
