import { MEL, type MelSpectrogram } from './logMel';
import type { SpeechSpan } from './speechSpan';

/**
 * A small convolutional network that hears which consonant a word starts with (`onset`) or which vowel it ends with
 * (`ending`). Trained by eval/voice/train.py; runs on the phone in a few milliseconds, no network calls.
 */
export type SoundHead = 'onset' | 'ending';

export const WINDOW = { frames: 40, min: -1.5, max: 2, dbPerUnit: 20, peakAt: 1.5, peakPercentile: 0.95 } as const;

/** Each of the three convolutions halves the picture both ways. */
const FLAT_CELLS = (WINDOW.frames / 8) * (MEL.bands / 8);
const MAX_WIDTH = 512;

interface Layer {
  readonly w: Float32Array;
  readonly b: Float32Array;
}

interface HeadModel {
  readonly classes: readonly string[];
  /** Rows of context before the anchor. */
  readonly lead: number;
  /** Channels before and after each convolution: [1, …]. */
  readonly channels: readonly number[];
  readonly convs: readonly Layer[];
  readonly dense: Layer;
  readonly out: Layer;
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

export function decodeWeights(text: string, length: number): Float32Array {
  const [scale, data] = text.split(':');
  const raw = atob(data ?? '');
  if (raw.length !== length) throw new Error(`sound model: expected ${length} weights, got ${raw.length}`);
  const k = Number(scale);
  if (!Number.isFinite(k)) throw new Error('sound model: bad scale');
  return Float32Array.from({ length }, (_, i) => ((raw.charCodeAt(i) << 24) >> 24) * k);
}

const isWidth = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= MAX_WIDTH;

function parseHead(raw: unknown): HeadModel {
  const r = raw as Record<string, unknown> | null | undefined;
  if (!r || !Array.isArray(r.classes) || !r.classes.every((c) => typeof c === 'string') || typeof r.lead !== 'number') {
    throw new Error('sound model: malformed head');
  }
  const { widths, hidden } = r;
  if (!Array.isArray(widths) || widths.length !== 3 || !widths.every(isWidth) || !isWidth(hidden)) {
    throw new Error('sound model: bad layer sizes');
  }
  const channels: readonly number[] = [1, ...widths];
  const layer = (name: string, w: number, b: number): Layer => {
    const [wt, bt] = [r[`${name}w`], r[`${name}b`]];
    if (typeof wt !== 'string' || typeof bt !== 'string') throw new Error(`sound model: missing layer ${name}`);
    return { w: decodeWeights(wt, w), b: decodeWeights(bt, b) };
  };
  return {
    classes: r.classes as string[],
    lead: r.lead,
    channels,
    convs: [1, 2, 3].map((i) => layer(`c${i}`, channels[i]! * 9 * channels[i - 1]!, channels[i]!)),
    dense: layer('d1', FLAT_CELLS * channels[3]! * hidden, hidden),
    out: layer('d2', hidden * r.classes.length, r.classes.length),
  };
}

export function validateSoundModel(raw: unknown): SoundModel {
  const r = raw as { version?: unknown; source?: unknown; heads?: Record<string, unknown> } | null;
  if (!r || r.version !== 1 || typeof r.source !== 'string' || !r.heads) throw new Error('sound model: unsupported file');
  return { source: r.source, heads: { onset: parseHead(r.heads.onset), ending: parseHead(r.heads.ending) } };
}

/** The word's own loudness: 95th percentile over its rows. */
function wordPeak(mel: MelSpectrogram, span: SpeechSpan): number {
  const values = mel.data.slice(span.start * MEL.bands, span.end * MEL.bands).sort();
  return values[Math.floor(WINDOW.peakPercentile * (values.length - 1))] ?? MEL.floorDb;
}

/** The 400 ms the network looks at, in units relative to the word's loudness. */
export function soundWindow(mel: MelSpectrogram, span: SpeechSpan, head: SoundHead, lead: number): Float32Array {
  const peak = wordPeak(mel, span);
  const first = (head === 'onset' ? span.start : span.end) - lead;
  return Float32Array.from({ length: WINDOW.frames * MEL.bands }, (_, i) => {
    const row = first + Math.floor(i / MEL.bands);
    const db = row >= 0 && row < mel.frames ? (mel.data[row * MEL.bands + (i % MEL.bands)] ?? MEL.floorDb) : MEL.floorDb;
    return Math.min(WINDOW.max, Math.max(WINDOW.min, (db - peak) / WINDOW.dbPerUnit + WINDOW.peakAt));
  });
}

/** 3×3 convolution with zero padding, ReLU, then 2×2 max-pooling. Layout: rows × bands × channels. */
function convPool(x: Float32Array, rows: number, cols: number, inC: number, outC: number, { w, b }: Layer): Float32Array {
  const [outRows, outCols] = [rows >> 1, cols >> 1];
  const out = new Float32Array(outRows * outCols * outC);
  for (let r = 0; r < outRows * 2; r += 1) {
    for (let c = 0; c < outCols * 2; c += 1) {
      const cell = ((r >> 1) * outCols + (c >> 1)) * outC;
      for (let o = 0; o < outC; o += 1) {
        let sum = b[o]!;
        for (let kr = 0; kr < 3; kr += 1) {
          const rr = r + kr - 1;
          if (rr < 0 || rr >= rows) continue;
          for (let kc = 0; kc < 3; kc += 1) {
            const cc = c + kc - 1;
            if (cc < 0 || cc >= cols) continue;
            const wAt = ((o * 3 + kr) * 3 + kc) * inC;
            const xAt = (rr * cols + cc) * inC;
            for (let i = 0; i < inC; i += 1) sum += w[wAt + i]! * x[xAt + i]!;
          }
        }
        if (sum > out[cell + o]!) out[cell + o] = sum; // starts at 0, so this is ReLU and max-pool at once
      }
    }
  }
  return out;
}

function dense(x: Float32Array, { w, b }: Layer): Float32Array {
  return Float32Array.from(b, (bias, o) => {
    let sum = bias;
    for (let i = 0; i < x.length; i += 1) sum += w[o * x.length + i]! * x[i]!;
    return sum;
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
  const features = m.convs.reduce(
    (x, layer, i) => convPool(x, WINDOW.frames >> i, MEL.bands >> i, m.channels[i]!, m.channels[i + 1]!, layer),
    soundWindow(mel, span, head, m.lead),
  );
  const p = softmax(dense(dense(features, m.dense).map((v) => Math.max(0, v)), m.out));
  return Object.fromEntries(m.classes.map((c, i) => [c, p[i] ?? 0]));
}
