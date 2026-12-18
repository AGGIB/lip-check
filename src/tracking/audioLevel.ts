/** Microphone loudness (RMS of the latest ~20 ms), used only to find when a word starts and ends. */
export class AudioLevelMeter {
  private readonly context: AudioContext;
  private readonly analyser: AnalyserNode;
  private readonly buffer: Float32Array<ArrayBuffer>;

  private constructor(context: AudioContext, analyser: AnalyserNode) {
    this.context = context;
    this.analyser = analyser;
    this.buffer = new Float32Array(analyser.fftSize);
  }

  /** Returns null when the stream has no audio track (mic denied or absent) — the app then uses lip motion. */
  static fromStream(stream: MediaStream): AudioLevelMeter | null {
    if (stream.getAudioTracks().length === 0) return null;
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);
    return new AudioLevelMeter(context, analyser);
  }

  /** Browsers start audio contexts suspended until a user gesture; call from a tap handler. */
  resume(): Promise<void> {
    return this.context.state === 'suspended' ? this.context.resume() : Promise.resolve();
  }

  level(): number {
    this.analyser.getFloatTimeDomainData(this.buffer);
    let sum = 0;
    for (const v of this.buffer) sum += v * v;
    return Math.sqrt(sum / this.buffer.length);
  }

  close(): void {
    void this.context.close();
  }
}
