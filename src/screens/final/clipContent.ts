import type { Drill } from '../../drills/drills';
import type { TakeResult } from '../../lips/analyzeTake';
import type { ClipContent, ClipLabels } from '../../share/drawClip';
import type { RecordedTake } from '../../tracking/takeRecorder';
import { describeVerdict, rowLabel, type RowLabel } from '../test/verdict';

/** Gathers what the share clip shows for each word: the recorded lips, the verdict and the correction mark. */
export function buildClipContent(
  drills: readonly Drill[],
  results: readonly (TakeResult | null)[],
  takes: ReadonlyMap<number, RecordedTake>,
  score: number,
  labels: ClipLabels,
  verdictText: (label: RowLabel) => string,
): ClipContent {
  const words = drills.map((drill, i) => {
    const result = results[i] ?? null;
    const verdict = result ? describeVerdict(drill, result) : null;
    return {
      word: drill.word,
      soundLetters: drill.soundLetters,
      verdict: verdictText(rowLabel(result)),
      tone: verdict?.tone ?? 'neutral',
      mark: verdict?.correction ?? null,
      focus: verdict?.focus ?? null,
      window: result?.window ?? ([0, -1] as const),
      keyFrameIndex: result?.keyFrameIndex ?? -1,
      frames: takes.get(i)?.frames ?? [],
    };
  });
  return { words, score, labels };
}
