import type { TakeAudio } from '../../src/judge/judgeWord';
import { logMel, MEL } from '../../src/voice/logMel';
import { resampleTo16k } from '../../src/voice/resample';
import { findSpeech } from '../../src/voice/speechSpan';
import { voicePrint } from '../../src/voice/voicePrint';

/**
 * The voice in the video: "white" said by the same GRID speaker whose lips are on screen (CC BY 4.0), read by the app's
 * own listening code. What the picture shows as sound is this recording, not a drawn wave.
 */
export interface Voice {
  readonly audio: TakeAudio;
  /** The word as rows of 0–1 loudness, low pitch to high: what bends the lines of a lip print. */
  readonly rows: readonly (readonly number[])[];
  /** The spectrogram the listening model gets, 0–1, from just before the word to just after it. */
  readonly spectrum: readonly (readonly number[])[];
}

const PAD_ROWS = 6;
const RANGE_DB = 52;

export async function loadVoice(url: string): Promise<Voice> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`missing voice clip ${url}`);
  const context = new OfflineAudioContext(1, 1, 48_000);
  const buffer = await context.decodeAudioData(await response.arrayBuffer());
  const pcm = new Float32Array(buffer.length + buffer.sampleRate);
  pcm.set(buffer.getChannelData(0), buffer.sampleRate / 2); // half a second of silence on both sides, as on a phone
  const audio: TakeAudio = { pcm, rate: buffer.sampleRate, startedAt: 0 };

  const mel = logMel(resampleTo16k(pcm, buffer.sampleRate));
  const span = findSpeech(mel);
  if (!span) throw new Error(`no speech in ${url}`);
  const peak = mel.data.reduce((m, v) => Math.max(m, v), MEL.floorDb);
  const first = Math.max(0, span.start - PAD_ROWS);
  const spectrum = Array.from({ length: span.end + PAD_ROWS - first }, (_, r) =>
    Array.from({ length: MEL.bands }, (__, b) => Math.max(0, 1 + ((mel.data[(first + r) * MEL.bands + b] ?? MEL.floorDb) - peak) / RANGE_DB)),
  );
  return { audio, rows: voicePrint(audio), spectrum };
}
