import type { Drill, MistakeKind } from '../drills/drills';
import { ANALYSIS, analyzeTake, type TakeResult, type UnclearReason } from '../lips/analyzeTake';
import type { SoftmaxModel } from '../lips/classifier';
import { readLips, type LipEvidence } from '../lips/lipEvidence';
import type { Take } from '../lips/onset';
import { ARTICULATION_CLASSES, type ArticulationClass, type ClassProbabilities } from '../lips/types';
import type { HeardWord } from '../voice/liveEar';
import { FRAME_MS, logMel } from '../voice/logMel';
import { resampleTo16k } from '../voice/resample';
import { hear, type SoundModel } from '../voice/soundModel';
import { findSpeech } from '../voice/speechSpan';
import { decide, SOUND_RULES, type Tuning } from './decide';

/** Sound recorded together with a take, on the same clock as its frames. */
export interface TakeAudio {
  readonly pcm: Float32Array;
  readonly rate: number;
  /** Time of the first sample (performance.now() clock). */
  readonly startedAt: number;
}

export interface JudgeModels {
  readonly lips: SoftmaxModel;
  /** Null when the listening model could not be loaded: the lips decide alone. */
  readonly voice: SoundModel | null;
  readonly tuning: Tuning;
}

/** Stretch of video that shows an ending: the vowel is held up to the last sound. */
const ENDING_WINDOW = { preMs: 260, postMs: 40 } as const;

function lipShapeOf(drill: Drill, kind: MistakeKind): ArticulationClass | null {
  return ARTICULATION_CLASSES.find((shape) => drill.errors[shape] === kind) ?? null;
}

/** The lips show the right shape at least as much as the mistake's. True for sounds the lips have no say in. */
function lipsShow(drill: Drill, shapes: ClassProbabilities | null, { lipWeight }: Tuning): boolean {
  if (!lipWeight[drill.sound]) return true;
  const rivals = ARTICULATION_CLASSES.filter((shape) => drill.errors[shape]);
  return shapes !== null && rivals.every((shape) => shapes[drill.target] >= shapes[shape]);
}

function base(drill: Drill, lips: LipEvidence | null): Omit<TakeResult, 'status' | 'score'> {
  return {
    drillId: drill.id,
    expected: drill.target,
    produced: null,
    pExpected: 0,
    pError: 0,
    keyFrameIndex: lips?.bestFrame(drill.target) ?? -1,
    onset: null,
    window: lips?.window ?? [0, -1],
  };
}

const unclear = (drill: Drill, reason: UnclearReason, lips: LipEvidence | null): TakeResult => ({
  ...base(drill, lips),
  status: 'unclear',
  score: 0,
  reason,
});

/**
 * Judges one recorded word from its sound and the lips together. Without sound (no microphone, no listening model) it
 * falls back to the lips alone. The still that illustrates the verdict always comes from the moment that was judged.
 */
export function judgeWord(take: Take, audio: TakeAudio | null, drill: Drill, models: JudgeModels): TakeResult {
  if (!audio || audio.pcm.length === 0) return analyzeTake(take, drill, models.lips);
  if (!models.voice) {
    const seen = analyzeTake(take, drill, models.lips);
    return seen.reason === 'notJudged' ? { ...seen, reason: 'notLoaded' } : seen;
  }

  const mel = logMel(resampleTo16k(audio.pcm, audio.rate));
  const span = findSpeech(mel);
  if (!span) return unclear(drill, 'noSpeech', null);
  return judgeHeard(take, { mel, span, startedAt: audio.startedAt }, drill, models.voice, models);
}

/** The verdict on a word that has been found in the sound already. Works on the beginning of a word, too. */
export function judgeHeard(
  take: Take,
  { mel, span, startedAt }: HeardWord,
  drill: Drill,
  voice: SoundModel,
  models: Pick<JudgeModels, 'lips' | 'tuning'>,
): TakeResult {
  const rule = SOUND_RULES[drill.sound];
  const atStart = rule.head === 'onset';
  const moment = startedAt + (atStart ? span.start : span.end) * FRAME_MS;
  const { preMs, postMs } = atStart ? ANALYSIS : ENDING_WINDOW;
  const lips = readLips(take, moment - preMs, moment + postMs, models.lips);
  const seen = lips.presence >= ANALYSIS.minFacePresence;

  const shapes = seen ? lips.shapes : null;
  const verdict = decide(drill, hear(mel, span, rule.head, voice), shapes, models.tuning);
  if (verdict.status === 'unclear') return unclear(drill, 'otherWord', lips);

  const { errorKind } = verdict;
  const shown = errorKind && errorKind !== 'notEnough' ? lipShapeOf(drill, errorKind) : null;
  return {
    ...base(drill, lips),
    status: verdict.status,
    ...(errorKind ? { errorKind } : {}),
    score: verdict.score,
    lipsShowIt: lipsShow(drill, shapes, models.tuning),
    produced: verdict.status === 'ok' ? drill.target : shown,
    pExpected: verdict.sureness,
    pError: 1 - verdict.sureness,
    keyFrameIndex: lips.bestFrame(shown ?? drill.target),
    onset: { t: moment, source: 'audio' },
  };
}
