import { reportError } from '../app/reportError';
import type { TakeAudio } from '../judge/judgeWord';
import { PcmRing } from './pcmRing';

/** Longer than the longest take plus its pre-roll. */
const KEEP_MS = 5000;
const SPECTRUM_BANDS = 24;

/**
 * The microphone: loudness (to see when a word starts and ends), a live spectrum (for the picture around the lips) and
 * the last few seconds of sound (for the verdict). All of it stays in memory on the device.
 */
export class AudioLevelMeter {
  private readonly buffer: Float32Array<ArrayBuffer>;
  private readonly bins: Uint8Array<ArrayBuffer>;
  private ring: PcmRing | null = null;

  private constructor(
    private readonly context: AudioContext,
    private readonly source: MediaStreamAudioSourceNode,
    private readonly analyser: AnalyserNode,
  ) {
    this.buffer = new Float32Array(analyser.fftSize);
    this.bins = new Uint8Array(analyser.frequencyBinCount);
  }

  /** Returns null when the stream has no audio track (mic denied or absent) or cannot be read: the app then uses the lips alone. */
  static fromStream(stream: MediaStream): AudioLevelMeter | null {
    if (stream.getAudioTracks().length === 0) return null;
    let context: AudioContext | null = null;
    try {
      context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.6;
      const source = context.createMediaStreamSource(stream);
      source.connect(analyser);
      const meter = new AudioLevelMeter(context, source, analyser);
      void meter.tap();
      return meter;
    } catch (error: unknown) {
      reportError('opening the microphone', error);
      void context?.close();
      return null;
    }
  }

  /** Starts keeping samples. Where audio worklets are missing the verdict falls back to the lips. */
  private async tap(): Promise<void> {
    try {
      await this.context.audioWorklet.addModule(`${import.meta.env.BASE_URL}mic-worklet.js`);
      if (this.context.state === 'closed') return;
      const node = new AudioWorkletNode(this.context, 'mic-tap', { numberOfInputs: 1, numberOfOutputs: 0 });
      const ring = new PcmRing(this.context.sampleRate, KEEP_MS);
      node.port.onmessage = (event: MessageEvent<Float32Array>) => ring.push(event.data, performance.now());
      this.source.connect(node);
      this.ring = ring;
    } catch (error: unknown) {
      if (this.context.state !== 'closed') reportError('microphone tap', error);
    }
  }

  /** Browsers start audio contexts suspended until a tap, and iOS interrupts them for a call: call from a tap handler. */
  async resume(): Promise<void> {
    if (this.context.state === 'running' || this.context.state === 'closed') return;
    try {
      await this.context.resume();
    } catch (error: unknown) {
      reportError('waking the microphone', error);
    }
  }

  level(): number {
    this.analyser.getFloatTimeDomainData(this.buffer);
    let sum = 0;
    for (const v of this.buffer) sum += v * v;
    return Math.sqrt(sum / this.buffer.length);
  }

  /** Live loudness of the voice from low to high pitch, 0–1 per band. */
  spectrum(): readonly number[] {
    this.analyser.getByteFrequencyData(this.bins);
    const top = Math.floor((this.bins.length * 8000) / (this.context.sampleRate / 2));
    const edge = (i: number): number => Math.floor(top * (i / SPECTRUM_BANDS) ** 1.6);
    return Array.from({ length: SPECTRUM_BANDS }, (_, i) => {
      const band = this.bins.subarray(edge(i), Math.max(edge(i) + 1, edge(i + 1)));
      return band.reduce((a, v) => a + v, 0) / band.length / 255;
    });
  }

  /** The sound recorded between two moments (performance.now() clock), or null when there is none. */
  recorded(from: number, to: number): TakeAudio | null {
    return this.ring?.between(from, to) ?? null;
  }

  close(): void {
    void this.context.close();
  }
}
