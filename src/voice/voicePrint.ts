import type { TakeAudio } from '../judge/judgeWord';
import { logMel, MEL } from './logMel';
import { resampleTo16k } from './resample';
import { findSpeech } from './speechSpan';

const BANDS = 10;
const ROWS = 24;
/** Sounds this much quieter than the loudest one leave no mark. */
const RANGE_DB = 36;

/** The learner's word as rows of 0–1 loudness over time: the voice half of their lip print. */
export function voicePrint(audio: TakeAudio | null): readonly (readonly number[])[] {
  if (!audio) return [];
  const mel = logMel(resampleTo16k(audio.pcm, audio.rate));
  const span = findSpeech(mel);
  if (!span) return [];
  const length = span.end - span.start;
  const cell = (row: number, band: number): number => {
    const from = span.start + Math.floor((row * length) / ROWS);
    const to = Math.max(from + 1, span.start + Math.floor(((row + 1) * length) / ROWS));
    const [lo, hi] = [Math.floor((band * MEL.bands) / BANDS), Math.floor(((band + 1) * MEL.bands) / BANDS)];
    let [sum, n] = [0, 0];
    for (let r = from; r < to; r += 1) for (let b = lo; b < hi; b += 1) [sum, n] = [sum + (mel.data[r * MEL.bands + b] ?? MEL.floorDb), n + 1];
    return n === 0 ? MEL.floorDb : sum / n;
  };
  const rows = Array.from({ length: ROWS }, (_, r) => Array.from({ length: BANDS }, (__, b) => cell(r, b)));
  const peak = Math.max(...rows.flat());
  return rows.map((row) => row.map((v) => Math.min(1, Math.max(0, 1 + (v - peak) / RANGE_DB))));
}
