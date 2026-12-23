import { readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { STRINGS } from '../i18n/strings';

interface Face {
  readonly family: string;
  readonly file: string;
  /** What the style sheet sends to the file, from one code point to another. */
  readonly ranges: readonly (readonly [number, number])[];
  readonly has: (letter: string) => boolean;
}

const css = readFileSync(new URL('./fonts.css', import.meta.url), 'utf8');
const faces: readonly Face[] = [...css.matchAll(/@font-face \{([^}]+)\}/g)].map(([, body = '']) => {
  const ranges = [...(/unicode-range:([^;]+);/.exec(body)?.[1] ?? '').matchAll(/U\+([\dA-F]+)(?:-([\dA-F]+))?/g)].map(([, from = '', to = from]) => [parseInt(from, 16), parseInt(to, 16)] as const);
  const has = (letter: string): boolean => ranges.some(([from, to]) => letter.codePointAt(0)! >= from && letter.codePointAt(0)! <= to);
  return { family: /font-family: '([^']+)'/.exec(body)![1]!, file: /url\('([^']+)'\)/.exec(body)![1]!, ranges, has };
});
const filesFor = (family: string, letter: string): readonly string[] => faces.filter((face) => face.family === family && face.has(letter)).map((face) => face.file);

/** Numbers WOFF2 gives to the tables this needs. */
const [CMAP, GLYF, LOCA] = [0, 10, 11];

/** All tables of a WOFF2 file are in one brotli stream, one after the other in the order of its directory. */
function cmapOf(woff2: Buffer): Buffer {
  let at = 48;
  const base128 = (): number => {
    let [value, byte] = [0, 128];
    while (byte >= 128) {
      byte = woff2[at++]!;
      value = value * 128 + (byte % 128);
    }
    return value;
  };
  const tables = Array.from({ length: woff2.readUInt16BE(12) }, () => {
    const flags = woff2[at++]!;
    const known = flags % 64;
    if (known === 63) at += 4; // a table the format has no number for spells out its tag
    const length = base128();
    // scripts/cut-fonts.mjs keeps every table as it is, other tools store the outlines in a form of their own
    const transformed = known === GLYF || known === LOCA ? flags >> 6 === 0 : flags >> 6 !== 0;
    return { known, stored: transformed ? base128() : length };
  });
  const stream = brotliDecompressSync(woff2.subarray(at, at + woff2.readUInt32BE(20)));
  const cmap = tables.findIndex(({ known }) => known === CMAP);
  if (cmap < 0) throw new Error('a font without a cmap');
  const start = tables.slice(0, cmap).reduce((sum, { stored }) => sum + stored, 0);
  return stream.subarray(start, start + tables[cmap]!.stored);
}

/** The letters a cmap gives a glyph, read from its table for the first plane (format 4): all of ours are in it. */
function lettersOf(cmap: Buffer): ReadonlySet<number> {
  const at = Array.from({ length: cmap.readUInt16BE(2) }, (_, i) => cmap.readUInt32BE(8 + i * 8)).find((offset) => cmap.readUInt16BE(offset) === 4);
  if (at === undefined) throw new Error('a cmap without a table for the first plane');
  const segments = cmap.readUInt16BE(at + 6) / 2;
  const [ends, starts] = [at + 14, at + 16 + 2 * segments];
  const [deltas, offsets] = [starts + 2 * segments, starts + 4 * segments];
  const letters = new Set<number>();
  for (let i = 0; i < segments; i++) {
    const [end, start, delta, offset] = [ends, starts, deltas, offsets].map((column) => cmap.readUInt16BE(column + 2 * i)) as [number, number, number, number];
    for (let code = start; code <= end; code++) {
      const listed = offset === 0 ? code : cmap.readUInt16BE(offsets + 2 * i + offset + 2 * (code - start));
      if ((offset === 0 || listed !== 0) && (listed + delta) % 65536 !== 0) letters.add(code);
    }
  }
  return letters;
}

describe.each(['Unbounded', 'Onest'])('the letters of %s', (name) => {
  const family = `${name} Variable`;
  const core = `./fonts/${name.toLowerCase()}-core.woff2`;

  // document.fonts.load() and check() look at every face with the letter, not only at the one the page would take
  it('come from one file, whatever the app writes', () => {
    expect(css).not.toContain('@import'); // faces from another style sheet would have the same letters
    const written = [...new Set(JSON.stringify(STRINGS))].filter((letter) => letter >= ' ');
    expect(written.length).toBeGreaterThan(100);
    expect(written.filter((letter) => filesFor(family, letter).join() !== core)).toEqual([]);
  });

  it('are there for a name in another alphabet, too', () => {
    const others = [...'әғқңөұүһіӘҒҚҢӨҰҮҺІїєğışçłàñâÿ'].filter((letter) => !filesFor(family, letter).includes(core));
    expect(others.length).toBeGreaterThan(25);
    expect(others.filter((letter) => filesFor(family, letter).length === 0)).toEqual([]);
  });

  // No other face of the family is sent these letters: one that is missing in the file comes out in a font of the system.
  it('that the style sheet sends to our file are all drawn in it', () => {
    const promised = faces.find((face) => face.family === family && face.file === core)!.ranges.flatMap(([from, to]) => Array.from({ length: to - from + 1 }, (_, i) => from + i));
    const drawn = lettersOf(cmapOf(readFileSync(new URL(core, import.meta.url))));
    expect(promised.length).toBeGreaterThan(150);
    expect(promised.filter((code) => !drawn.has(code)).map((code) => String.fromCodePoint(code))).toEqual([]);
  });
});
