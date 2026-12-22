import type { Drill, ErrorKind, MistakeKind, Sound } from '../drills/drills';
import type { TakeStatus } from '../lips/scoring';
import type { ArticulationClass, ClassProbabilities } from '../lips/types';
import type { SoundHead, SoundProbabilities } from '../voice/soundModel';

/**
 * How much each answer of the listening model speaks for a way of saying the word. The model knows ten starts and not
 * the word itself, so its near misses are read in the light of the word on the screen: nobody says "fvery", and an F
 * heard in "very" is a V said without voice.
 */
export type Shares = Readonly<Record<string, number>>;

export interface SoundRule {
  readonly head: SoundHead;
  /** The answer a perfect ear would give. */
  readonly target: string;
  readonly right: Shares;
  readonly mistakes: Readonly<Partial<Record<MistakeKind, Shares>>>;
  /** A mistake the ear cannot tell from the right sound: it is named only when the lips show it. */
  readonly seenOnly?: { readonly kind: MistakeKind; readonly answer: string };
}

export const SOUND_RULES: Readonly<Record<Sound, SoundRule>> = {
  W: { head: 'onset', target: 'W', right: { W: 1 }, mistakes: { wAsV: { V: 1 } } },
  V: { head: 'onset', target: 'V', right: { V: 1, F: 0.5, TH: 0.3 }, mistakes: { vAsW: { W: 1 }, vAsB: { B: 1 } } },
  TH: {
    head: 'onset',
    target: 'TH',
    right: { TH: 1, F: 0.7 },
    mistakes: { thAsS: { S: 1 }, thAsT: { T: 1 } },
    seenOnly: { kind: 'thAsF', answer: 'F' },
  },
  B: { head: 'onset', target: 'B', right: { B: 1, SB: 1, W: 0.5 }, mistakes: { bAsV: { V: 1, F: 1, TH: 0.5 } } },
  H: { head: 'onset', target: 'VOW', right: { VOW: 1, W: 0.5, B: 0.5, SB: 0.5 }, mistakes: { hAsX: { HX: 1, F: 0.5 } } },
  O: { head: 'ending', target: 'O', right: { O: 1 }, mistakes: { oAsA: { A: 1 } } },
};

/** Every mistake a sound's rule can report. */
export function mistakesOf({ mistakes, seenOnly }: SoundRule): readonly MistakeKind[] {
  return [...(Object.keys(mistakes) as MistakeKind[]), ...(seenOnly ? [seenOnly.kind] : [])];
}

/** Chosen on speakers the models never heard: see eval/README.md. */
export interface Tuning {
  /** At least this sure of the right sound: clean. */
  readonly okMin: number;
  /** At most this sure of it: a mistake. In between: "almost". */
  readonly mistakeMax: number;
  /** Right sound and known mistakes together must explain this much of what was heard; otherwise it was another word. */
  readonly explainedMin: number;
  /** How much the lips count next to the ear, per sound. 0 = the lips cannot tell these two apart. */
  readonly lipWeight: Readonly<Partial<Record<Sound, number>>>;
}

export const DEFAULT_TUNING: Tuning = {
  okMin: 0.6,
  mistakeMax: 0.35,
  explainedMin: 0.15,
  lipWeight: { W: 1, V: 1, B: 0.5 },
};

export interface Decision {
  readonly status: TakeStatus;
  readonly errorKind?: ErrorKind;
  /** 0–1: how much the word sounded and looked like the right one rather than the usual mistake. */
  readonly sureness: number;
  readonly score: number;
}

const HEARD_FLOOR = 0.01;
const LIPS_FLOOR = 0.08;
/** A mistake only the lips can show needs this much of it in the picture. */
const SEEN_MIN = 0.4;

const shapeOf = (drill: Drill, kind: MistakeKind): ArticulationClass | undefined =>
  (Object.keys(drill.errors) as ArticulationClass[]).find((shape) => drill.errors[shape] === kind);

/** Bands do not overlap, so the number never contradicts the words: 72–100 clean, 48–64 almost, 12–40 mistake. */
function scoreOf(status: TakeStatus, errorKind: ErrorKind | undefined, sureness: number, t: Tuning): number {
  if (status === 'unclear') return 0;
  const band = (lo: number, hi: number, from: number, to: number): number =>
    Math.round(lo + (hi - lo) * Math.min(1, Math.max(0, (sureness - from) / (to - from))));
  if (status === 'ok') return band(72, 100, t.okMin, 0.97);
  if (errorKind === 'notEnough') return band(48, 64, t.mistakeMax, t.okMin);
  return band(12, 40, 0, t.mistakeMax);
}

const weigh = (heard: SoundProbabilities, shares: Shares): number =>
  Object.entries(shares).reduce((sum, [answer, share]) => sum + share * (heard[answer] ?? 0), 0);

/** With the mistake visible on the lips, its sound counts against the learner instead of for them. */
function rulesFor(drill: Drill, lips: ClassProbabilities | null): Pick<SoundRule, 'right' | 'mistakes'> {
  const { right, mistakes, seenOnly } = SOUND_RULES[drill.sound];
  const shape = seenOnly ? shapeOf(drill, seenOnly.kind) : undefined;
  const seen = lips && shape ? lips[shape] >= SEEN_MIN && lips[shape] > lips[drill.target] : false;
  if (!seenOnly || !seen) return { right, mistakes };
  return { right: { ...right, [seenOnly.answer]: 0 }, mistakes: { ...mistakes, [seenOnly.kind]: { [seenOnly.answer]: 1 } } };
}

/**
 * The verdict on one word. The ear leads and the lips add to it: both are turned into odds of "right sound" against
 * "usual mistake" and summed, so a clear sound wins over a doubtful picture and the lips settle a doubtful sound.
 */
export function decide(drill: Drill, heard: SoundProbabilities, lips: ClassProbabilities | null, tuning: Tuning = DEFAULT_TUNING): Decision {
  const rule = rulesFor(drill, lips);
  const right = weigh(heard, rule.right);
  const wrong = (Object.entries(rule.mistakes) as [MistakeKind, Shares][]).map(([kind, shares]) => ({ kind, p: weigh(heard, shares) }));
  const worst = wrong.reduce((a, b) => (b.p > a.p ? b : a));
  const explained = right + wrong.reduce((sum, w) => sum + w.p, 0);
  if (explained < tuning.explainedMin) return { status: 'unclear', sureness: 0, score: 0 };

  const shape = shapeOf(drill, worst.kind) ?? (Object.keys(drill.errors)[0] as ArticulationClass | undefined);
  const weight = tuning.lipWeight[drill.sound] ?? 0;
  const lipOdds = lips && shape && weight > 0 ? weight * Math.log((lips[drill.target] + LIPS_FLOOR) / (lips[shape] + LIPS_FLOOR)) : 0;
  const odds = Math.log((right + HEARD_FLOOR) / (worst.p + HEARD_FLOOR)) + lipOdds;
  const sureness = 1 / (1 + Math.exp(-odds));

  const status: TakeStatus = sureness >= tuning.okMin ? 'ok' : 'mistake';
  const errorKind: ErrorKind | undefined = status === 'ok' ? undefined : sureness <= tuning.mistakeMax ? worst.kind : 'notEnough';
  return { status, ...(errorKind ? { errorKind } : {}), sureness, score: scoreOf(status, errorKind, sureness, tuning) };
}
