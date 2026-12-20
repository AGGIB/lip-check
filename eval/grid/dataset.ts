import { RAW_FIELDS } from './featureCodec';

export const GRID_SOURCE =
  'GRID audio-visual sentence corpus: Cooke, Barker, Cunningham & Shao (2006), https://zenodo.org/records/3625687, CC BY 4.0';

export interface GridClip {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  /** Raw GRID .align text: "start end word" lines, times in 1/25000 s (1000 units per 40 ms video frame). */
  readonly align: string;
  /** One packed feature row per video frame (RAW_FIELDS order); null where no face was found. */
  readonly frames: ReadonlyArray<readonly number[] | null>;
}

/** eval/data/grid/<speaker>.json, written by eval/extract.ts. */
export interface GridSpeakerFile {
  readonly source: string;
  readonly speaker: string;
  readonly fps: number;
  readonly fields: readonly string[];
  readonly clips: readonly GridClip[];
}

function fail(reason: string): never {
  throw new Error(`invalid GRID feature file: ${reason}`);
}

function isRow(value: unknown): value is number[] | null {
  return value === null || (Array.isArray(value) && value.length === RAW_FIELDS.length && value.every(Number.isFinite));
}

function parseClip(raw: unknown, index: number): GridClip {
  if (typeof raw !== 'object' || raw === null) fail(`clip ${index} is not an object`);
  const c = raw as Record<string, unknown>;
  if (typeof c.id !== 'string' || !/^[a-z0-9]{6}$/.test(c.id)) fail(`clip ${index} has a bad id`);
  if (typeof c.align !== 'string') fail(`clip ${c.id} has no alignment`);
  if (!Array.isArray(c.frames) || !c.frames.every(isRow)) fail(`clip ${c.id} has malformed frames`);
  return {
    id: c.id,
    width: Number(c.width),
    height: Number(c.height),
    align: c.align,
    frames: c.frames as Array<number[] | null>,
  };
}

/** Validates a speaker file read from disk: field order must match the codec the training code unpacks with. */
export function parseSpeakerFile(raw: unknown): GridSpeakerFile {
  if (typeof raw !== 'object' || raw === null) fail('not an object');
  const f = raw as Record<string, unknown>;
  if (typeof f.speaker !== 'string' || !/^s\d{1,2}$/.test(f.speaker)) fail('bad speaker id');
  if (typeof f.fps !== 'number' || f.fps <= 0) fail('bad fps');
  const fields = f.fields;
  if (!Array.isArray(fields) || fields.length !== RAW_FIELDS.length || !fields.every((x, i) => x === RAW_FIELDS[i])) {
    fail('field list does not match RAW_FIELDS (re-run eval/extract.ts)');
  }
  if (!Array.isArray(f.clips)) fail('clips must be an array');
  return {
    source: typeof f.source === 'string' ? f.source : GRID_SOURCE,
    speaker: f.speaker,
    fps: f.fps,
    fields: RAW_FIELDS,
    clips: f.clips.map(parseClip),
  };
}
