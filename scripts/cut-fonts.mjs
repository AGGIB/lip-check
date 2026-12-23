#!/usr/bin/env node
/**
 * Cuts the two fonts down to what the app itself writes: one small file per family instead of four, so that the first
 * screen never shows its title in another font. Letters outside of LETTERS, like a friend's Kazakh name, still come from
 * the files of @fontsource-variable. Writes src/styles/fonts.css, too.
 *
 * node scripts/cut-fonts.mjs folder : the folder holds Unbounded.ttf and Onest.ttf (both OFL), taken from
 *   https://github.com/google/fonts/tree/main/ofl/unbounded and .../ofl/onest ("Name[wght].ttf")
 * Needs hb-subset (brew install harfbuzz).
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';

const OUT = 'src/styles/fonts';
const CSS = 'src/styles/fonts.css';
/** Russian, English, Spanish and the signs between the words. */
export const LETTERS =
  'U+0020-007E, U+00A0-00A1, U+00AB, U+00B7, U+00BB, U+00BF, U+00C1, U+00C9, U+00CD, U+00D1, U+00D3, U+00D7, U+00DA, U+00DC, U+00E1, U+00E9, U+00ED, U+00F1, U+00F3, U+00FA, U+00FC, U+0401, U+0410-044F, U+0451, U+2013-2014, U+2018-201A, U+201C-201E, U+2026, U+2116, U+2192, U+2212';
/** Only the weights the styles ask for. */
const FONTS = [
  { name: 'Unbounded', weights: '700:800', range: '200 900', features: ['--layout-features-=frac,numr,dnom'] },
  { name: 'Onest', weights: '400:700', range: '100 900', features: ['--layout-features+=tnum'] },
];
const CSS_HEAD = `/*
 * Written by scripts/cut-fonts.mjs. All that the app itself writes is in one small file per family, and index.html asks
 * for these two before anything else: a title that changes its font in front of the reader looks broken. The other files
 * are for a name in another alphabet. No letter of ours may be in two of them: document.fonts.load() would fetch both.
 */
`;

/** Tags of WOFF2 in the order the format numbers them; the rest are written out. */
const KNOWN = 'cmap head hhea hmtx maxp name OS/2 post cvt  fpgm glyf loca prep CFF  VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG  sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill'.match(/.{4}(?: |$)/g).map((tag) => tag.slice(0, 4));

/** A length in groups of seven bits. */
function base128(value) {
  const groups = [];
  for (let rest = value; groups.length === 0 || rest > 0; rest = Math.floor(rest / 128)) groups.unshift(rest % 128);
  return Buffer.from(groups.map((g, i) => (i + 1 < groups.length ? g | 0x80 : g)));
}

/** TrueType → WOFF2 with the outlines as they are (transform 3, "null"): the format allows it and every browser reads it. */
export function toWoff2(ttf) {
  const count = ttf.readUInt16BE(4);
  const tables = Array.from({ length: count }, (_, i) => {
    const at = 12 + i * 16;
    const [offset, length] = [ttf.readUInt32BE(at + 8), ttf.readUInt32BE(at + 12)];
    return { tag: ttf.toString('latin1', at, at + 4), length, data: ttf.subarray(offset, offset + length) };
  });
  const directory = Buffer.concat(
    tables.map(({ tag, length }) => {
      const known = KNOWN.indexOf(tag);
      const untouched = tag === 'glyf' || tag === 'loca' ? 3 << 6 : 0;
      return Buffer.concat([Buffer.from([(known < 0 ? 63 : known) | untouched]), known < 0 ? Buffer.from(tag, 'latin1') : Buffer.alloc(0), base128(length)]);
    }),
  );
  const body = brotliCompressSync(Buffer.concat(tables.map((t) => t.data)), {
    params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 22, [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_FONT },
  });
  const pad = Buffer.alloc((4 - ((48 + directory.length + body.length) % 4)) % 4);
  const head = Buffer.alloc(48);
  head.write('wOF2', 0, 'latin1');
  head.writeUInt32BE(ttf.readUInt32BE(0), 4);
  head.writeUInt32BE(48 + directory.length + body.length + pad.length, 8);
  head.writeUInt16BE(count, 12);
  head.writeUInt32BE(tables.reduce((sum, t) => sum + Math.ceil(t.length / 4) * 4, 12 + 16 * count), 16);
  head.writeUInt32BE(body.length, 20);
  head.writeUInt16BE(1, 24);
  return Buffer.concat([head, directory, body, pad]);
}

const parseRange = (text) => [...text.matchAll(/U\+([\dA-F]+)(?:-([\dA-F]+))?/gi)].map(([, from, to = from]) => [parseInt(from, 16), parseInt(to, 16)]);
const hex = (code) => code.toString(16).toUpperCase().padStart(4, '0');
const printRange = (pairs) => pairs.map(([from, to]) => `U+${hex(from)}${to > from ? `-${hex(to)}` : ''}`).join(', ');
const without = (pairs, others) =>
  others.reduce((left, [from, to]) => left.flatMap(([a, b]) => (to < a || from > b ? [[a, b]] : [[a, from - 1], [to + 1, b]].filter(([x, y]) => x <= y))), pairs);

const face = (family, range, file, format, letters) => `@font-face {
  font-family: '${family} Variable';
  font-style: normal;
  font-display: swap;
  font-weight: ${range};
  src: url('${file}') format('${format}');
  unicode-range: ${letters};
}
`;

/** The faces of @fontsource-variable without our letters, and one more with nothing else. */
function facesOf({ name, range }) {
  const source = `@fontsource-variable/${name.toLowerCase()}`;
  const blocks = readFileSync(`node_modules/${source}/index.css`, 'utf8').matchAll(/url\(\.\/(files\/[^)]+)\) format\('([^']+)'\);\s*unicode-range: ([^;]+);/g);
  const others = [...blocks].map(([, file, format, letters]) => face(name, range, `${source}/${file}`, format, printRange(without(parseRange(letters), parseRange(LETTERS)))));
  return [...others, face(name, range, `./fonts/${name.toLowerCase()}-core.woff2`, 'woff2', LETTERS)];
}

function main([folder]) {
  if (!folder) throw new Error('usage: node scripts/cut-fonts.mjs <folder with Unbounded.ttf and Onest.ttf>');
  const work = mkdtempSync(join(tmpdir(), 'fonts-'));
  try {
    for (const { name, weights, features } of FONTS) {
      const cut = join(work, `${name}.ttf`);
      execFileSync('hb-subset', [join(folder, `${name}.ttf`), `--unicodes=${LETTERS.replaceAll('U+', '').replaceAll(' ', '')}`, `--variations=wght=${weights}`, ...features, '--no-hinting', '--optimize', '-o', cut]);
      const packed = toWoff2(readFileSync(cut));
      writeFileSync(`${OUT}/${name.toLowerCase()}-core.woff2`, packed);
      console.log(name, `${(packed.length / 1024).toFixed(1)} KB`);
    }
    writeFileSync(CSS, [CSS_HEAD, ...FONTS.flatMap(facesOf)].join('\n'));
  } finally {
    rmSync(work, { recursive: true });
  }
}

if (process.argv[1]?.endsWith('cut-fonts.mjs')) main(process.argv.slice(2));
