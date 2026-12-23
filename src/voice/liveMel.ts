import { FRAME_MS, logMel, MEL, type MelSpectrogram } from './logMel';
import { kernelAt, SPEECH_RATE } from './resample';
import { rowLevels } from './speechSpan';

/** Rows kept: longer than any single word with the pause before it. */
const KEEP_ROWS = 400;
/** A row needs this many samples of sound around its own 10 ms. */
const BEFORE = MEL.windowSize / 2 - MEL.hop / 2;
const AFTER = MEL.windowSize / 2 + MEL.hop / 2;
/** Input samples kept behind the current position, enough for the widest kernel. */
const INPUT_TAIL = 128;
/** Silence this long between two blocks means the microphone was off: what came before is a different recording. */
const PAUSE_MS = 500;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

export interface HeardSince {
  readonly mel: MelSpectrogram;
  /** Loudness of each row in dB. */
  readonly levels: readonly number[];
  /** Moment of the first row, on the clock given to `push`. */
  readonly startedAt: number;
}

/**
 * The spectrogram of what the microphone hears, extended with every block. Gives the same numbers as
 * `logMel(resampleTo16k(recording))`, so the network trained on whole recordings can listen to a word while it is said.
 *
 * Internal buffers are mutated in place: this runs for every block of sound.
 */
export class LiveMel {
  private readonly ratio: number;
  /** One low-pass kernel per position between two input samples; there are only a few. */
  private readonly kernels: readonly ReturnType<typeof kernelAt>[];
  private input = new Float32Array(0);
  /** Index of input[0] in the whole stream. */
  private inputFrom = 0;
  private speech = new Float32Array(0);
  private speechFrom = 0;
  private data = new Float32Array(0);
  private levels: readonly number[] = [];
  private rowsFrom = 0;
  private endsAt = 0;

  constructor(
    private readonly rate: number,
    private readonly keepRows = KEEP_ROWS,
  ) {
    this.ratio = rate / SPEECH_RATE;
    const phases = SPEECH_RATE / gcd(rate, SPEECH_RATE);
    this.kernels = rate === SPEECH_RATE ? [] : Array.from({ length: phases }, (_, k) => kernelAt(k * this.ratio, this.ratio));
  }

  /** @param endsAt moment of the last sample of the block */
  push(block: Float32Array, endsAt: number): void {
    const expected = this.endsAt + (block.length * 1000) / this.rate;
    if (this.endsAt > 0 && Math.abs(endsAt - expected) > PAUSE_MS) this.clear();
    this.endsAt = endsAt;
    this.input = join(this.input, block);
    this.speech = join(this.speech, this.resampled());
    this.addRows();
  }

  /** Loudness of every row still kept. */
  get loudness(): readonly number[] {
    return this.levels;
  }

  /** Everything still kept from a moment on. */
  since(t: number): HeardSince {
    const frames = this.levels.length;
    const first = this.startOf(0);
    const skip = Math.min(frames, Math.max(0, Math.ceil((t - first) / FRAME_MS - 1e-6)));
    return {
      mel: { frames: frames - skip, data: this.data.slice(skip * MEL.bands, frames * MEL.bands) },
      levels: this.levels.slice(skip),
      startedAt: first + skip * FRAME_MS,
    };
  }

  private startOf(row: number): number {
    const samples = this.inputFrom + this.input.length;
    return this.endsAt - (samples * 1000) / this.rate + (this.rowsFrom + row) * FRAME_MS;
  }

  private clear(): void {
    this.input = new Float32Array(0);
    this.speech = new Float32Array(0);
    this.data = new Float32Array(0);
    [this.inputFrom, this.speechFrom, this.rowsFrom, this.levels] = [0, 0, 0, []];
  }

  /** New 16 kHz samples whose kernel fits into the input so far. */
  private resampled(): Float32Array {
    const end = this.inputFrom + this.input.length;
    const next = this.speechFrom + this.speech.length;
    if (this.kernels.length === 0) {
      const fresh = this.input;
      this.input = new Float32Array(0);
      this.inputFrom = end;
      return fresh;
    }
    const out: number[] = [];
    for (let i = next; ; i += 1) {
      const kernel = this.kernels[i % this.kernels.length]!;
      const base = Math.floor(i / this.kernels.length) * Math.round(this.ratio * this.kernels.length) + kernel.from;
      if (base + kernel.weights.length > end) break;
      let sum = 0;
      for (let j = 0; j < kernel.weights.length; j += 1) sum += kernel.weights[j]! * (this.input[base + j - this.inputFrom] ?? 0);
      out.push(sum);
    }
    const drop = Math.max(0, Math.floor((next + out.length) * this.ratio) - INPUT_TAIL - this.inputFrom);
    this.input = this.input.slice(drop);
    this.inputFrom += drop;
    return Float32Array.from(out);
  }

  private addRows(): void {
    const known = this.rowsFrom + this.levels.length;
    const complete = Math.floor((this.speechFrom + this.speech.length - AFTER) / MEL.hop) + 1;
    if (complete <= known) return;
    // One row earlier than needed: a row also reads the samples in front of its own 10 ms.
    const from = Math.max(0, known - 1);
    const to = (complete - 1) * MEL.hop + AFTER;
    const chunk = logMel(this.speech.subarray(from * MEL.hop - this.speechFrom, to - this.speechFrom));
    const fresh: MelSpectrogram = { frames: complete - known, data: chunk.data.subarray((known - from) * MEL.bands, (complete - from) * MEL.bands) };
    this.data = join(this.data, fresh.data);
    this.levels = [...this.levels, ...rowLevels(fresh)];

    const extra = Math.max(0, this.levels.length - this.keepRows);
    this.data = this.data.slice(extra * MEL.bands);
    this.levels = this.levels.slice(extra);
    this.rowsFrom += extra;
    const spare = Math.max(0, Math.min(this.speech.length, (complete - 1) * MEL.hop - BEFORE - this.speechFrom));
    const drop = Math.floor(spare / MEL.hop) * MEL.hop;
    this.speech = this.speech.slice(drop);
    this.speechFrom += drop;
  }
}

function join(a: Float32Array, b: Float32Array): Float32Array<ArrayBuffer> {
  const out = new Float32Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
}
