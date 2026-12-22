import { SPEECH_RATE } from './resample';

/** Spectrogram settings. The model in voiceModel.json was trained with exactly these: retrain if you change them. */
export const MEL = {
  bands: 32,
  fftSize: 512,
  windowSize: 400,
  /** 10 ms between rows. */
  hop: 160,
  lowHz: 80,
  highHz: 7800,
  floorDb: -90,
} as const;

export const FRAME_MS = (1000 * MEL.hop) / SPEECH_RATE;

/** Row-major dB spectrogram: `frames` rows of `MEL.bands` values. */
export interface MelSpectrogram {
  readonly frames: number;
  readonly data: Float32Array;
}

const toMel = (hz: number): number => 2595 * Math.log10(1 + hz / 700);
const toHz = (mel: number): number => 700 * (10 ** (mel / 2595) - 1);

function bandEdgesHz(): readonly number[] {
  const lo = toMel(MEL.lowHz);
  const step = (toMel(MEL.highHz) - lo) / (MEL.bands + 1);
  return Array.from({ length: MEL.bands + 2 }, (_, i) => toHz(lo + i * step));
}

export function melCentersHz(): readonly number[] {
  return bandEdgesHz().slice(1, -1);
}

/** Triangular filters as [firstBin, weights], each normalised to sum to 1 so band width does not change the level. */
const FILTERS: readonly (readonly [number, Float32Array])[] = (() => {
  const edges = bandEdgesHz();
  const binHz = SPEECH_RATE / MEL.fftSize;
  return Array.from({ length: MEL.bands }, (_, b) => {
    const [lo, mid, hi] = [edges[b] ?? 0, edges[b + 1] ?? 0, edges[b + 2] ?? 0];
    const first = Math.max(0, Math.floor(lo / binHz));
    const last = Math.min(MEL.fftSize / 2, Math.ceil(hi / binHz));
    const raw = Array.from({ length: last - first + 1 }, (_, i) => {
      const hz = (first + i) * binHz;
      // Low bands are narrower than one FFT bin: keep a floor so none of them is empty.
      const rise = hz <= mid ? (hz - lo) / (mid - lo) : (hi - hz) / (hi - mid);
      return Math.max(rise, Math.abs(hz - mid) <= binHz / 2 ? 0.1 : 0);
    });
    const total = raw.reduce((a, v) => a + v, 0);
    return [first, Float32Array.from(raw, (v) => v / total)] as const;
  });
})();

const WINDOW = Float32Array.from({ length: MEL.windowSize }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (MEL.windowSize - 1)));
/** Scales power so a full-scale sine sits near 0 dB. */
const POWER_SCALE = 4 / WINDOW.reduce((a, v) => a + v, 0) ** 2;

const COS = Float64Array.from({ length: MEL.fftSize / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / MEL.fftSize));
const SIN = Float64Array.from({ length: MEL.fftSize / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / MEL.fftSize));

/** In-place radix-2 FFT. Works on scratch buffers owned by `logMel`, never on caller data. */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const stride = n / len;
    for (let start = 0; start < n; start += len) {
      for (let k = 0; k < half; k += 1) {
        const c = COS[k * stride]!;
        const s = -SIN[k * stride]!;
        const a = start + k;
        const b = a + half;
        const tr = re[b]! * c - im[b]! * s;
        const ti = re[b]! * s + im[b]! * c;
        re[b] = re[a]! - tr;
        im[b] = im[a]! - ti;
        re[a] = re[a]! + tr;
        im[a] = im[a]! + ti;
      }
    }
  }
}

/** Log-mel spectrogram of 16 kHz mono audio. */
export function logMel(pcm: Float32Array): MelSpectrogram {
  const frames = Math.floor(pcm.length / MEL.hop);
  const data = new Float32Array(frames * MEL.bands);
  const re = new Float64Array(MEL.fftSize);
  const im = new Float64Array(MEL.fftSize);
  const floor = 10 ** (MEL.floorDb / 10);
  for (let f = 0; f < frames; f += 1) {
    const start = f * MEL.hop + MEL.hop / 2 - MEL.windowSize / 2;
    re.fill(0);
    im.fill(0);
    for (let i = 0; i < MEL.windowSize; i += 1) re[i] = (pcm[start + i] ?? 0) * WINDOW[i]!;
    fft(re, im);
    FILTERS.forEach(([first, weights], b) => {
      let power = 0;
      for (let i = 0; i < weights.length; i += 1) {
        const k = first + i;
        power += weights[i]! * (re[k]! * re[k]! + im[k]! * im[k]!);
      }
      data[f * MEL.bands + b] = Math.max(MEL.floorDb, 10 * Math.log10(Math.max(floor, power * POWER_SCALE)));
    });
  }
  return { frames, data };
}
