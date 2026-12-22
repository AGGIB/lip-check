export const SPEECH_RATE = 16000;

/** Half-width of the low-pass kernel, in output samples. */
const HALF_WIDTH = 16;
/** Cut slightly below 8 kHz so the filter's slope ends before aliasing starts. */
const CUTOFF = 0.94;

function sinc(x: number): number {
  return x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
}

/**
 * Windowed-sinc resampling to 16 kHz. Written out (instead of an OfflineAudioContext) so the training script and the
 * phone turn a recording into exactly the same numbers.
 */
export function resampleTo16k(pcm: Float32Array, rate: number): Float32Array {
  if (rate === SPEECH_RATE) return pcm;
  const ratio = rate / SPEECH_RATE;
  const scale = Math.min(1, 1 / ratio) * CUTOFF;
  const reach = HALF_WIDTH * Math.max(1, ratio);
  const out = new Float32Array(Math.floor(pcm.length / ratio));
  for (let i = 0; i < out.length; i += 1) {
    const center = i * ratio;
    const from = Math.max(0, Math.ceil(center - reach));
    const to = Math.min(pcm.length - 1, Math.floor(center + reach));
    let sum = 0;
    let weight = 0;
    for (let j = from; j <= to; j += 1) {
      const d = j - center;
      const w = sinc(d * scale) * (0.5 + 0.5 * Math.cos((Math.PI * d) / reach));
      sum += w * (pcm[j] ?? 0);
      weight += w;
    }
    out[i] = weight === 0 ? 0 : sum / weight;
  }
  return out;
}
