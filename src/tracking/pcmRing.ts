import type { TakeAudio } from '../judge/judgeWord';

/** The last few seconds of microphone samples, addressable by the same clock as the video frames. */
export class PcmRing {
  private blocks: readonly Float32Array[] = [];
  private total = 0;
  /** Page time of the end of the newest sample: the earliest arrival seen, so one late message does not shift the rest. */
  private end = 0;

  constructor(
    private readonly rate: number,
    private readonly capacityMs: number,
  ) {}

  /** Page time of the newest sample. */
  get endsAt(): number {
    return this.end;
  }

  push(block: Float32Array, arrivedAt: number): void {
    const expected = this.end + (block.length * 1000) / this.rate;
    // Messages can only be late, never early. A gap of half a second means the microphone was paused.
    this.end = this.total === 0 || arrivedAt - expected > 500 ? arrivedAt : Math.min(arrivedAt, expected);
    this.blocks = [...this.blocks, block];
    this.total += block.length;
    const capacity = (this.capacityMs * this.rate) / 1000;
    while (this.blocks[0] && this.total - this.blocks[0].length >= capacity) {
      this.total -= this.blocks[0].length;
      this.blocks = this.blocks.slice(1);
    }
  }

  between(from: number, to: number): TakeAudio | null {
    const start = this.end - (this.total * 1000) / this.rate;
    const a = Math.max(0, Math.round(((from - start) * this.rate) / 1000));
    const b = Math.min(this.total, Math.round(((to - start) * this.rate) / 1000));
    if (b <= a) return null;
    const all = new Float32Array(this.total);
    this.blocks.reduce((at, block) => (all.set(block, at), at + block.length), 0);
    return { pcm: all.slice(a, b), rate: this.rate, startedAt: start + (a * 1000) / this.rate };
  }
}
