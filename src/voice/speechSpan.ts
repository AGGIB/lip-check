import { MEL, type MelSpectrogram } from './logMel';

/** Rows of the spectrogram that contain the word: `start` inclusive, `end` exclusive. */
export interface SpeechSpan {
  readonly start: number;
  readonly end: number;
}

export const SPEECH = {
  floorPercentile: 0.15,
  /** The loudest part must rise this far above the room for anything to count as speech. */
  minPeakAboveFloorDb: 14,
  minPeakDb: -52,
  /** Edges are where the sound rises this far above the room (soft TH and F are only ~8 dB above it)… */
  edgeAboveFloorDb: 7,
  /** …but never further than this below the peak, so breath and reverb stay out. */
  edgeBelowPeakDb: 38,
  /** Dips inside a word (the closure of a T or P) shorter than this do not end it. */
  maxGapFrames: 16,
  minFrames: 9,
} as const;

/** Loudness per row: the mean of the loudest quarter of bands, so a narrow hiss counts as much as a vowel. */
export function rowLevels(mel: MelSpectrogram): readonly number[] {
  const top = MEL.bands / 4;
  return Array.from({ length: mel.frames }, (_, f) => {
    const row = mel.data.slice(f * MEL.bands, (f + 1) * MEL.bands).sort();
    return row.subarray(MEL.bands - top).reduce((a, v) => a + v, 0) / top;
  });
}

/** How loud the room is: most of a recording is not the word. */
export function roomLevel(levels: readonly number[]): number {
  return percentile(levels, SPEECH.floorPercentile);
}

function percentile(values: readonly number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? MEL.floorDb;
}

function runs(active: readonly boolean[]): readonly SpeechSpan[] {
  return active.reduce<readonly SpeechSpan[]>((acc, on, i) => {
    if (!on) return acc;
    const last = acc[acc.length - 1];
    if (last && i - last.end <= SPEECH.maxGapFrames) return [...acc.slice(0, -1), { start: last.start, end: i + 1 }];
    return [...acc, { start: i, end: i + 1 }];
  }, []);
}

/** The spoken word in a recording, or null when nobody spoke. The strongest long-enough stretch of sound wins. */
export function findSpeech(mel: MelSpectrogram): SpeechSpan | null {
  const levels = rowLevels(mel);
  return findSpeechIn(levels, roomLevel(levels));
}

/** The same for rows whose loudness is known already, in a room whose loudness is known. */
export function findSpeechIn(levels: readonly number[], floor: number): SpeechSpan | null {
  if (levels.length < SPEECH.minFrames) return null;
  const smooth = levels.map((v, i) => Math.min(v, Math.max(levels[i - 1] ?? v, levels[i + 1] ?? v)));
  const peak = Math.max(...smooth);
  if (peak < SPEECH.minPeakDb || peak - floor < SPEECH.minPeakAboveFloorDb) return null;

  const threshold = Math.max(floor + SPEECH.edgeAboveFloorDb, peak - SPEECH.edgeBelowPeakDb);
  const energy = (s: SpeechSpan): number =>
    levels.slice(s.start, s.end).reduce((sum, v) => sum + Math.max(0, v - threshold), 0);
  return runs(smooth.map((v) => v > threshold))
    .map((s) => trimClicks(s, smooth, threshold))
    .filter((s) => s.end - s.start >= SPEECH.minFrames)
    .reduce<SpeechSpan | null>((best, s) => (best === null || energy(s) > energy(best) ? s : best), null);
}

/** Drops short blips (a tap on the desk) glued to the edges of a word by the gap rule. */
function trimClicks(span: SpeechSpan, levels: readonly number[], threshold: number): SpeechSpan {
  const minBlip = 4;
  const firstQuiet = levels.findIndex((v, i) => i >= span.start && i < span.end && v <= threshold);
  if (firstQuiet === -1 || firstQuiet - span.start >= minBlip) return span;
  const resume = levels.findIndex((v, i) => i > firstQuiet && i < span.end && v > threshold);
  const quietFor = resume - firstQuiet;
  return resume !== -1 && quietFor >= 8 ? trimClicks({ start: resume, end: span.end }, levels, threshold) : span;
}
