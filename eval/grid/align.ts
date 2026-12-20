/** A word (or silence) from a GRID forced alignment, in milliseconds from the start of the clip. */
export interface AlignedWord {
  readonly word: string;
  readonly start: number;
  readonly end: number;
}

/** GRID .align files count 1000 units per 40 ms video frame (25 fps). */
const UNITS_PER_MS = 25;
const LINE = /^(\d+)\s+(\d+)\s+([a-z]+)$/;

export function parseAlign(text: string): AlignedWord[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const m = LINE.exec(line);
      if (!m) throw new Error(`malformed alignment line: "${line}"`);
      const start = Number(m[1]) / UNITS_PER_MS;
      const end = Number(m[2]) / UNITS_PER_MS;
      if (end < start) throw new Error(`word ends before it starts: "${line}"`);
      return { word: m[3] ?? '', start, end };
    });
}
