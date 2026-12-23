import { MEL, type MelSpectrogram } from './logMel';
import { layerOf, NETWORK, runNetwork, type Layer, type Network } from './network';
import type { SpeechSpan } from './speechSpan';

/**
 * A small convolutional network that hears which consonant a word starts with (`onset`) or which vowel it ends with
 * (`ending`). Trained by eval/voice/train.py; runs on the phone, nothing is sent anywhere.
 */
export type SoundHead = 'onset' | 'ending';

export const WINDOW = { frames: NETWORK.frames, min: -1.5, max: 2, dbPerUnit: 20, peakAt: 1.5, peakPercentile: 0.95 } as const;

const MODEL_VERSION = 2;
const MAX_WIDTH = 512;

interface HeadModel {
  readonly classes: readonly string[];
  /** Rows of context before the anchor. */
  readonly lead: number;
  readonly network: Network;
}

export interface SoundModel {
  readonly source: string;
  readonly heads: Readonly<Record<SoundHead, HeadModel>>;
}

/** int8 weights with one scale per tensor: "<scale>:<base64>". A quarter of the size of raw floats. */
export function encodeWeights(w: Float32Array): string {
  const scale = w.reduce((m, v) => Math.max(m, Math.abs(v)), 0) / 127 || 1;
  const bytes = Array.from(w, (v) => String.fromCharCode((Math.round(v / scale) + 256) % 256));
  return `${scale}:${btoa(bytes.join(''))}`;
}

/** A plain loop on purpose: with Float32Array.from the 800 000 weights hold up the page, and the cat stops in mid-air. */
export function decodeWeights(text: string, length: number): Float32Array {
  const [scale, data] = text.split(':');
  const raw = atob(data ?? '');
  if (raw.length !== length) throw new Error(`sound model: expected ${length} weights, got ${raw.length}`);
  const k = Number(scale);
  if (!Number.isFinite(k)) throw new Error('sound model: bad scale');
  const weights = new Float32Array(length);
  for (let i = 0; i < length; i += 1) weights[i] = ((raw.charCodeAt(i) << 24) >> 24) * k;
  return weights;
}

const isWidth = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= MAX_WIDTH;

function parseHead(raw: unknown): HeadModel {
  const r = raw as Record<string, unknown> | null | undefined;
  if (!r || !Array.isArray(r.classes) || !r.classes.every((c) => typeof c === 'string') || typeof r.lead !== 'number') {
    throw new Error('sound model: malformed head');
  }
  const { widths, hidden } = r;
  if (!Array.isArray(widths) || widths.length !== NETWORK.stages || !widths.every(isWidth) || !isWidth(hidden)) {
    throw new Error('sound model: bad layer sizes');
  }
  const layer = (name: string, inputs: number, outputs: number): Layer => {
    const [w, b] = [r[`${name}w`], r[`${name}b`]];
    if (typeof w !== 'string' || typeof b !== 'string') throw new Error(`sound model: missing layer ${name}`);
    return layerOf(decodeWeights(w, inputs * outputs), decodeWeights(b, outputs));
  };
  const sizes = widths.flatMap((width, stage) => [[widths[stage - 1] ?? 1, width], ...Array.from({ length: NETWORK.convsPerStage - 1 }, () => [width, width])]);
  return {
    classes: r.classes as string[],
    lead: r.lead,
    network: {
      convs: sizes.map(([from, to], i) => layer(`c${i + 1}`, 9 * from!, to!)),
      dense: layer('d1', NETWORK.flatCells * widths[NETWORK.stages - 1]!, hidden),
      out: layer('d2', hidden, r.classes.length),
    },
  };
}

export function validateSoundModel(raw: unknown): SoundModel {
  const r = raw as { version?: unknown; source?: unknown; heads?: Record<string, unknown> } | null;
  if (!r || r.version !== MODEL_VERSION || typeof r.source !== 'string' || !r.heads) throw new Error('sound model: unsupported file');
  return { source: r.source, heads: { onset: parseHead(r.heads.onset), ending: parseHead(r.heads.ending) } };
}

/** The word's own loudness: 95th percentile over its rows. */
function wordPeak(mel: MelSpectrogram, span: SpeechSpan): number {
  const values = mel.data.slice(span.start * MEL.bands, span.end * MEL.bands).sort();
  return values[Math.floor(WINDOW.peakPercentile * (values.length - 1))] ?? MEL.floorDb;
}

/** The stretch of sound the network looks at, in units relative to the word's loudness. */
export function soundWindow(mel: MelSpectrogram, span: SpeechSpan, head: SoundHead, lead: number): Float32Array {
  const peak = wordPeak(mel, span);
  const first = (head === 'onset' ? span.start : span.end) - lead;
  return Float32Array.from({ length: WINDOW.frames * MEL.bands }, (_, i) => {
    const row = first + Math.floor(i / MEL.bands);
    const db = row >= 0 && row < mel.frames ? (mel.data[row * MEL.bands + (i % MEL.bands)] ?? MEL.floorDb) : MEL.floorDb;
    return Math.min(WINDOW.max, Math.max(WINDOW.min, (db - peak) / WINDOW.dbPerUnit + WINDOW.peakAt));
  });
}

function softmax(z: Float32Array): readonly number[] {
  const top = Math.max(...z);
  const e = Array.from(z, (v) => Math.exp(v - top));
  const total = e.reduce((a, v) => a + v, 0);
  return e.map((v) => v / total);
}

export type SoundProbabilities = Readonly<Record<string, number>>;

/** What the word sounded like at its start or end. */
export function hear(mel: MelSpectrogram, span: SpeechSpan, head: SoundHead, model: SoundModel): SoundProbabilities {
  const m = model.heads[head];
  const p = softmax(runNetwork(soundWindow(mel, span, head, m.lead), m.network));
  return Object.fromEntries(m.classes.map((c, i) => [c, p[i] ?? 0]));
}
