import type { Drill, ErrorKind, MistakeKind, Sound } from '../drills/drills';
import type { TakeStatus } from '../lips/scoring';
import type { ArticulationClass, ClassProbabilities } from '../lips/types';
import type { SoundHead, SoundProbabilities } from '../voice/soundModel';
import { features, type Calibrations } from './calibration';
import calibration from './calibration.json';

export interface SoundRule {
  readonly head: SoundHead;
  /** The answer a perfect ear would give. */
  readonly target: string;
  readonly mistakes: Readonly<Partial<Record<MistakeKind, string>>>;
}

export const SOUND_RULES: Readonly<Record<Sound, SoundRule>> = {
  W: { head: 'onset', target: 'W', mistakes: { wAsV: 'V' } },
  V: { head: 'onset', target: 'V', mistakes: { vAsW: 'W', vAsB: 'B' } },
  TH: { head: 'onset', target: 'TH', mistakes: { thAsS: 'S', thAsT: 'T', thAsF: 'F' } },
  B: { head: 'onset', target: 'B', mistakes: { bAsV: 'V' } },
  H: { head: 'onset', target: 'VOW', mistakes: { hAsX: 'HX' } },
  O: { head: 'ending', target: 'O', mistakes: { oAsA: 'A' } },
};

export function mistakesOf(rule: SoundRule): readonly MistakeKind[] {
  return Object.keys(rule.mistakes) as MistakeKind[];
}

export interface Tuning {
  readonly okMin: number;
  readonly mistakeMax: number;
  /** Reject a word if the calibration assigns too little probability to all the expected alternatives combined. */
  readonly explainedMin: number;
  readonly lipWeight: Readonly<Partial<Record<Sound, number>>>;
  readonly calibration: Calibrations;
}

export const DEFAULT_TUNING: Tuning = {
  okMin: 0.55,
  mistakeMax: 0.35,
  explainedMin: 0.45,
  lipWeight: { W: 1, V: 1, B: 0.5 },
  calibration,
};

export interface Decision {
  readonly status: TakeStatus;
  readonly errorKind?: ErrorKind;
  /** Probability of the target conditional on this being an attempt at the exercise. */
  readonly sureness: number;
  readonly score: number;
}

const LIPS_FLOOR = 0.08;
const unclear: Decision = { status: 'unclear', sureness: 0, score: 0 };

/** Bands do not overlap, so the number never contradicts the words: 72–100 clean, 48–64 almost, 12–40 mistake. */
function scoreOf(status: TakeStatus, errorKind: ErrorKind | undefined, sureness: number, t: Tuning): number {
  if (status === 'unclear') return 0;
  const band = (lo: number, hi: number, from: number, to: number): number =>
    Math.round(lo + (hi - lo) * Math.min(1, Math.max(0, (sureness - from) / (to - from))));
  if (status === 'ok') return band(72, 100, t.okMin, 0.97);
  if (errorKind === 'notEnough') return band(48, 64, t.mistakeMax, t.okMin);
  return band(12, 40, 0, t.mistakeMax);
}

/** Each substitution competes with the target using its own shape. Missing shape evidence has neutral odds. */
function lipOdds(drill: Drill, kind: MistakeKind, lips: ClassProbabilities | null, tuning: Tuning): number {
  if (!lips) return 1;
  const weight = kind === 'thAsF' ? 1 : tuning.lipWeight[drill.sound] ?? 0;
  const shape = (Object.keys(drill.errors) as ArticulationClass[]).find((c) => drill.errors[c] === kind);
  if (!shape || weight === 0) return 1;
  return ((lips[shape] + LIPS_FLOOR) / (lips[drill.target] + LIPS_FLOOR)) ** weight;
}

/** Calibrate the ear first, then let the lips change the relative odds within a plausible attempt. */
export function decide(drill: Drill, heard: SoundProbabilities, lips: ClassProbabilities | null, tuning: Tuning = DEFAULT_TUNING): Decision {
  const { sound } = drill;
  const rule = SOUND_RULES[sound];
  const kinds = mistakesOf(rule);
  const target = (heard[rule.target] ?? 0) + (sound === 'B' ? heard.SB ?? 0 : 0);
  const rivals = kinds.map((kind) => heard[rule.mistakes[kind]!] ?? 0);
  // A relative preference between tiny numbers alone is not evidence of any of these sounds.
  if (target + rivals.reduce((sum, p) => sum + p, 0) < 0.04) return unclear;

  const { inputs, rows } = tuning.calibration[sound];
  const x = features(sound, inputs, heard);
  const mass = (label: MistakeKind | 'ok' | 'OTHER'): number => {
    const row = rows[label]!;
    return Math.exp(x.reduce((sum, v, i) => sum + v * row[i + 1]!, row[0]!));
  };
  const right = mass('ok');
  const wrong = kinds.map((kind) => ({ kind, p: mass(kind) }));
  const known = right + wrong.reduce((sum, w) => sum + w.p, 0);
  if (known / (known + mass('OTHER')) < tuning.explainedMin) return unclear;

  // A weak TH is often heard as F, particularly on isolated words. Ask for stronger evidence of F.
  const adjusted = wrong.map(({ kind, p }) => ({
    kind,
    p: p * lipOdds(drill, kind, lips, tuning) * (kind === 'thAsF' ? 1 / 3 : 1),
  }));
  const worst = adjusted.reduce((a, b) => b.p > a.p ? b : a);
  const totalWrong = adjusted.reduce((sum, w) => sum + w.p, 0);
  const sureness = right / (right + totalWrong);
  const status: TakeStatus = sureness >= tuning.okMin ? 'ok' : 'mistake';
  const specific = sureness <= tuning.mistakeMax && worst.p >= totalWrong / 2;
  const errorKind = status === 'ok' ? undefined : specific ? worst.kind : 'notEnough';
  return { status, ...(errorKind ? { errorKind } : {}), sureness, score: scoreOf(status, errorKind, sureness, tuning) };
}
