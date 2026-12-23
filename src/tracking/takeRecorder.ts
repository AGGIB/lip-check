import type { TakeFrame } from '../lips/onset';
import type { Point } from '../lips/types';
import type { TakeAudio } from '../judge/judgeWord';
import type { Picture } from './faceEngine';
import { captureCrop, mouthCropBox, type CropBox } from './mouthCrop';

export const RECORDING = {
  /** Hard stop so a silent learner is never stuck. */
  maxMs: 2800,
  /** Pause after speech that ends the word. */
  silenceMs: 450,
  /** Frames kept from before the tap — lips start shaping the sound before the voice does. */
  preRollMs: 400,
  minLevel: 0.02,
  floorMultiplier: 3,
  sustainFrames: 3,
} as const;

/** A tracked frame as produced by LipTracker: features + mic level + landmarks in video pixels. */
export interface TrackedFrame extends TakeFrame {
  readonly points: readonly Point[] | null;
}

export interface RecordedFrame extends TrackedFrame {
  /** Mouth close-up for the evidence still and the share clip (unmirrored). */
  readonly crop: ImageBitmap | null;
  readonly cropBox: CropBox | null;
}

export interface RecordedTake {
  readonly frames: readonly RecordedFrame[];
  readonly startedAt: number;
  /** The sound of the take, on the same clock as its frames; null without a microphone. */
  readonly audio: TakeAudio | null;
}

interface LevelFrame {
  readonly t: number;
  readonly level: number;
}

function speechThreshold(levels: readonly number[]): number {
  const sorted = [...levels].sort((a, b) => a - b);
  const floor = sorted[Math.floor(sorted.length * 0.2)] ?? 0;
  return Math.max(RECORDING.floorMultiplier * floor, RECORDING.minLevel);
}

/** Auto-stop rule: max duration reached, or the learner spoke and then paused. Pure, so it is unit-tested. */
export function shouldStopRecording(frames: readonly LevelFrame[], startedAt: number): boolean {
  const live = frames.filter((f) => f.t >= startedAt);
  const last = live[live.length - 1];
  if (!last) return false;
  if (last.t - startedAt >= RECORDING.maxMs) return true;

  const threshold = speechThreshold(frames.map((f) => f.level));
  const loud = live.map((f) => f.level > threshold);
  if (!hasRun(loud, RECORDING.sustainFrames)) return false;
  const lastLoudFrame = live[loud.lastIndexOf(true)];
  return lastLoudFrame !== undefined && last.t - lastLoudFrame.t >= RECORDING.silenceMs;
}

function hasRun(flags: readonly boolean[], run: number): boolean {
  return flags.some((_, i) => i + run <= flags.length && flags.slice(i, i + run).every(Boolean));
}

interface PendingFrame {
  readonly frame: TrackedFrame;
  readonly cropBox: CropBox | null;
  readonly crop: Promise<ImageBitmap | null>;
}

/**
 * Buffers frames (with mouth crops) while the word screen is open. Keeps a short pre-roll before the tap,
 * then everything until `finish()`. Bitmaps of frames that fall out of the pre-roll are released.
 */
export class TakeRecorder {
  private preRoll: readonly PendingFrame[] = [];
  private recording: readonly PendingFrame[] = [];
  private startedAt: number | null = null;
  private lastBox: CropBox | null = null;

  get isRecording(): boolean {
    return this.startedAt !== null;
  }

  /** `picture` is the one the points were found in: a live video may show a later moment by now. */
  push(frame: TrackedFrame, picture: Picture): void {
    const cropBox = frame.points ? mouthCropBox(frame.points, picture.width, picture.height, this.lastBox) : null;
    this.lastBox = cropBox ?? this.lastBox;
    const pending: PendingFrame = { frame, cropBox, crop: cropBox ? captureCrop(picture, cropBox) : Promise.resolve(null) };
    if (this.startedAt !== null) {
      this.recording = [...this.recording, pending];
      return;
    }
    const keep = this.preRoll.filter((p) => frame.t - p.frame.t <= RECORDING.preRollMs);
    this.preRoll.filter((p) => !keep.includes(p)).forEach(release);
    this.preRoll = [...keep, pending];
  }

  begin(now: number): void {
    this.startedAt = now;
    this.recording = this.preRoll;
    this.preRoll = [];
  }

  shouldStop(): boolean {
    return this.startedAt !== null && shouldStopRecording(this.recording.map((p) => p.frame), this.startedAt);
  }

  async finish(): Promise<RecordedTake> {
    const startedAt = this.startedAt ?? 0;
    const pending = this.recording;
    this.startedAt = null;
    this.recording = [];
    const crops = await Promise.all(pending.map((p) => p.crop));
    const frames = pending.map((p, i) => ({ ...p.frame, cropBox: p.cropBox, crop: crops[i] ?? null }));
    return { frames, startedAt, audio: null };
  }

  dispose(): void {
    [...this.preRoll, ...this.recording].forEach(release);
    this.preRoll = [];
    this.recording = [];
    this.startedAt = null;
  }
}

function release(p: PendingFrame): void {
  void p.crop.then((bitmap) => bitmap?.close());
}

export function releaseTake(take: RecordedTake | null | undefined): void {
  take?.frames.forEach((f) => f.crop?.close());
}

/** Frees the close-ups outside `keep` (inclusive frame indices). Indices stay aligned with the analysis result. */
export function pruneTake(take: RecordedTake, keep: readonly [number, number]): RecordedTake {
  const [from, to] = keep;
  const frames = take.frames.map((frame, i) => {
    if ((i >= from && i <= to) || !frame.crop) return frame;
    frame.crop.close();
    return { ...frame, crop: null };
  });
  return { ...take, frames };
}
