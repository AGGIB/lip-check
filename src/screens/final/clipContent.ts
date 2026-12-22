import type { Drill } from '../../drills/drills';
import type { TakeResult } from '../../lips/analyzeTake';
import type { CardContent } from '../../share/cardContent';
import type { ClipContent, ClipLabels } from '../../share/drawClip';
import type { RecordedTake } from '../../tracking/takeRecorder';
import { voicePrint } from '../../voice/voicePrint';
import { describeVerdict, rowLabel, type RowLabel } from '../test/verdict';

/** Gathers what the share clip shows for each word: the recorded lips, the voice, the verdict and the correction mark. */
export function buildClipContent(
  drills: readonly Drill[],
  results: readonly (TakeResult | null)[],
  takes: ReadonlyMap<number, RecordedTake>,
  card: CardContent,
  labels: ClipLabels,
  verdictText: (label: RowLabel) => string,
): ClipContent {
  const words = drills.map((drill, i) => {
    const result = results[i] ?? null;
    const verdict = result ? describeVerdict(drill, result) : null;
    const take = takes.get(i);
    return {
      word: drill.word,
      mark: drill.mark,
      verdict: verdictText(rowLabel(drill, result)),
      tone: verdict?.tone ?? 'neutral',
      correction: verdict?.correction ?? null,
      focus: verdict?.focus ?? null,
      window: result?.window ?? ([0, -1] as const),
      keyFrameIndex: result?.keyFrameIndex ?? -1,
      frames: take?.frames ?? [],
      voice: voicePrint(take?.audio ?? null),
    };
  });
  return { words, card, labels, lead: drills[0]?.sound ?? 'W' };
}
