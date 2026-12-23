import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAMPLE_RATE, type Bus } from '../../audio/synth';
import { encodeWav } from '../../audio/wav';
import { effects } from './effects';
import { integratedLoudness } from './loudness';
import { blend, type Parts } from './mix';
import { music } from './score';
import { voice } from './voice';

/**
 * The soundtrack of the reel:  node scripts/run-ts.mjs video/reel/sound/render.ts
 *
 *   video/out/reel-sound.wav            everything
 *   video/out/reel-sound-no-music.wav   voice and effects only, to put a trending song under it
 *
 * Music and effects are synthesised here, without samples; the voice is six small recordings, see voice/README.md.
 */
const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../../out');
const VERSIONS = [
  { name: 'reel-sound', withMusic: true },
  { name: 'reel-sound-no-music', withMusic: false },
] as const;

const peak = ({ left, right }: Bus): number => [left, right].reduce((top, c) => c.reduce((m, v) => Math.max(m, Math.abs(v)), top), 0);

export async function main(): Promise<void> {
  const parts: Parts = { voice: voice(), ...effects(), music: music() };
  await mkdir(OUT, { recursive: true });
  for (const { name, withMusic } of VERSIONS) {
    const bus = blend(parts, withMusic);
    const path = join(OUT, `${name}.wav`);
    await writeFile(path, encodeWav(bus.left, bus.right, SAMPLE_RATE));
    console.log(`${path}  ${(bus.left.length / SAMPLE_RATE).toFixed(3)} s, ${integratedLoudness(bus).toFixed(1)} LUFS, peak ${(20 * Math.log10(peak(bus))).toFixed(1)} dBFS`);
  }
}
