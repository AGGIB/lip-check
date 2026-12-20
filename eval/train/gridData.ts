import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildBaseline, toVector } from '../../src/lips/baseline';
import type { Take, TakeFrame } from '../../src/lips/onset';
import { parseAlign } from '../grid/align';
import { parseSpeakerFile, type GridClip } from '../grid/dataset';
import { unpackFeatures } from '../grid/featureCodec';
import { GRID_WORDS, labelFrames, restFrameIndices, type FrameLabel } from '../grid/labels';
import { drillCases, type DrillCase } from './drillCases';

/** A GRID clip turned into what the app would see: a take (frames + calibration baseline), plus training labels. */
export interface ClipData {
  readonly speaker: string;
  readonly id: string;
  readonly take: Take;
  /** Classifier input per frame (the app's `toVector`), null where no face was found. */
  readonly vectors: ReadonlyArray<readonly number[] | null>;
  readonly labels: readonly FrameLabel[];
  /** Resting-lips frames the baseline was built from. */
  readonly restIndices: readonly number[];
  readonly cases: readonly DrillCase[];
}

export interface LoadedData {
  readonly clips: readonly ClipData[];
  readonly speakers: readonly string[];
  readonly skippedClips: number;
  readonly unknownWords: ReadonlySet<string>;
}

/** Calibration in the app needs a still face; a clip without this many resting frames cannot be calibrated. */
const MIN_REST_FRAMES = 5;
const SILENCE = new Set(['sil', 'sp']);

const speakerNumber = (s: string): number => Number(s.replace(/^s/, ''));

function toClipData(speaker: string, clip: GridClip, fps: number): ClipData | null {
  const words = parseAlign(clip.align);
  const features = clip.frames.map((row) => (row ? unpackFeatures(row) : null));
  const restIndices = restFrameIndices(words, features.length, fps, MIN_REST_FRAMES).filter((i) => features[i]);
  const rest = restIndices.flatMap((i) => (features[i] ? [features[i]] : []));
  if (rest.length < MIN_REST_FRAMES) return null;
  const baseline = buildBaseline(rest);
  const frames: TakeFrame[] = features.map((f, i) => ({ t: ((i + 0.5) * 1000) / fps, features: f, level: 0 }));
  const labels = labelFrames(words, features.length, fps);
  return {
    speaker,
    id: clip.id,
    take: { frames, baseline },
    vectors: features.map((f) => (f ? toVector(f, baseline) : null)),
    labels,
    restIndices,
    cases: drillCases(words, labels, fps),
  };
}

export async function loadGridData(dir: string): Promise<LoadedData> {
  const files = (await readdir(dir)).filter((f) => /^s\d+\.json$/.test(f));
  const clips: ClipData[] = [];
  const unknownWords = new Set<string>();
  let skippedClips = 0;
  for (const file of files) {
    const data = parseSpeakerFile(JSON.parse(await readFile(join(dir, file), 'utf8')));
    for (const clip of data.clips) {
      for (const w of parseAlign(clip.align)) {
        if (!SILENCE.has(w.word) && !GRID_WORDS[w.word]) unknownWords.add(w.word);
      }
      const prepared = toClipData(data.speaker, clip, data.fps);
      if (prepared) clips.push(prepared);
      else skippedClips += 1;
    }
  }
  const speakers = [...new Set(clips.map((c) => c.speaker))].sort((a, b) => speakerNumber(a) - speakerNumber(b));
  return { clips, speakers, skippedClips, unknownWords };
}
