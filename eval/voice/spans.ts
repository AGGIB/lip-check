/**
 * Finds where the word starts and ends in every fetched clip, with the app's own detector.
 * Usage: node scripts/run-ts.mjs eval/voice/spans.ts MEL_DIR
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { MEL } from '../../src/voice/logMel';
import { findSpeech } from '../../src/voice/speechSpan';

const CLIP_FRAMES = 100;

export async function main([dir]: string[]): Promise<void> {
  if (!dir) throw new Error('usage: MEL_DIR');
  const size = CLIP_FRAMES * MEL.bands;
  let [found, total] = [0, 0];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.u8'))) {
    const bytes = readFileSync(`${dir}/${file}`);
    const spans = Array.from({ length: bytes.length / size }, (_, i) => {
      const data = Float32Array.from(bytes.subarray(i * size, (i + 1) * size), (v) => v / 2 + MEL.floorDb);
      const span = findSpeech({ frames: CLIP_FRAMES, data });
      return span ? [span.start, span.end] : null;
    });
    found += spans.filter(Boolean).length;
    total += spans.length;
    writeFileSync(`${dir}/${file.replace(/\.u8$/, '.spans.json')}`, JSON.stringify(spans));
  }
  console.log(`speech found in ${found} of ${total} clips`);
}
