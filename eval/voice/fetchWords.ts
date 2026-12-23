/**
 * Streams chosen words from the Multilingual Spoken Words Corpus (MLCommons, CC BY 4.0; built on Common Voice) and keeps
 * only log-mel spectrograms made by the app's own code. Audio is never written to disk.
 *
 * Usage: node scripts/run-ts.mjs eval/voice/fetchWords.ts PICK.json LANG OUT_DIR SHARD...   (SHARD = dev/0, test/3 …)
 * PICK.json maps "<word>_<clip id>" to metadata; each output shard is <name>.u8 (100 x 32 bytes per clip, 0.5 dB steps
 * above -90 dB) plus <name>.json with the clip keys in the same order.
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';
import { logMel, MEL } from '../../src/voice/logMel';

const BASE = 'https://huggingface.co/datasets/MLCommons/ml_spoken_words/resolve/main/data/opus';
const CLIP_FRAMES = 100;
const DECODERS = 3;

function decode(opus: Buffer): Promise<Float32Array> {
  return new Promise((resolve, reject) => {
    const ff = spawn('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-ac', '1', '-ar', '16000', '-f', 'f32le', 'pipe:1']);
    const chunks: Buffer[] = [];
    ff.stdout.on('data', (c: Buffer) => chunks.push(c));
    ff.on('error', reject);
    ff.on('close', (code) => {
      if (code !== 0) return reject(new Error(`ffmpeg exited with ${code}`));
      const all = Buffer.concat(chunks);
      resolve(new Float32Array(all.buffer.slice(all.byteOffset, all.byteOffset + (all.length & ~3))));
    });
    ff.stdin.on('error', () => undefined); // ffmpeg may close early on a broken clip; the exit code reports it
    ff.stdin.end(opus);
  });
}

function quantise(pcm: Float32Array): Uint8Array {
  const mel = logMel(pcm);
  const out = new Uint8Array(CLIP_FRAMES * MEL.bands);
  for (let i = 0; i < Math.min(out.length, mel.data.length); i += 1) out[i] = Math.min(255, Math.round(((mel.data[i] ?? MEL.floorDb) - MEL.floorDb) * 2));
  return out;
}

const PAX_HEADER = 'x'.charCodeAt(0);

/** The name in a PAX header, or null. A record is "<its length in bytes> path=<name>\n". */
function paxPath(records: Buffer): string | null {
  for (let at = 0; at < records.length; ) {
    const space = records.indexOf(' ', at);
    const length = space < 0 ? NaN : Number(records.toString('ascii', at, space));
    if (!Number.isInteger(length) || length <= space - at) return null;
    const record = records.toString('utf8', space + 1, at + length - 1);
    if (record.startsWith('path=')) return record.slice('path='.length);
    at += length;
  }
  return null;
}

/**
 * Yields [file name, bytes] for wanted entries of a tar stream. The Russian archives write names outside ASCII only in a
 * PAX header before the file; the file's own header has a question mark for every letter.
 */
export async function* tarEntries(stream: AsyncIterable<Buffer>, wanted: (name: string) => boolean): AsyncGenerator<[string, Buffer]> {
  let pending: Buffer = Buffer.alloc(0);
  let skip = 0;
  let fullName: string | null = null;
  for await (const chunk of stream) {
    pending = pending.length === 0 ? chunk : Buffer.concat([pending, chunk]);
    for (;;) {
      if (skip > 0) {
        const n = Math.min(skip, pending.length);
        pending = pending.subarray(n);
        skip -= n;
        if (skip > 0) break;
      }
      if (pending.length < 512) break;
      const size = parseInt(pending.toString('ascii', 124, 136).replace(/\0.*$/s, '').trim() || '0', 8);
      const padded = Math.ceil(size / 512) * 512;
      if (pending[156] === PAX_HEADER) {
        if (pending.length < 512 + padded) break;
        fullName = paxPath(pending.subarray(512, 512 + size));
        pending = pending.subarray(512 + padded);
        continue;
      }
      const name = fullName ?? pending.toString('utf8', 0, 100).replace(/\0.*$/s, '');
      if (!name || !wanted(name)) {
        pending = pending.subarray(512);
        skip = padded;
        fullName = null;
        continue;
      }
      if (pending.length < 512 + padded) break;
      yield [name, Buffer.from(pending.subarray(512, 512 + size))];
      pending = pending.subarray(512 + padded);
      fullName = null;
    }
  }
}

async function fetchShard(pick: Record<string, unknown>, lang: string, shard: string, outDir: string): Promise<void> {
  const base = `${outDir}/${lang}-${shard.replace('/', '-')}`;
  if (existsSync(`${base}.json`)) return;
  const response = await fetch(`${BASE}/${lang}/${shard.replace('/', '/audio/')}.tar.gz`);
  if (!response.ok || !response.body) throw new Error(`${shard}: HTTP ${response.status}`);
  const keys: string[] = [];
  const rows: Uint8Array[] = [];
  let failed = 0;
  const active = new Set<Promise<void>>();
  const keyOf = (name: string): string => name.replace(/^.*\//, '').replace(/\.opus$/, '');
  const stream = Readable.fromWeb(response.body as never).pipe(createGunzip());
  for await (const [name, opus] of tarEntries(stream, (n) => keyOf(n) in pick)) {
    const job = decode(opus).then(
      (pcm) => void (rows.push(quantise(pcm)), keys.push(keyOf(name))),
      () => void (failed += 1),
    );
    const tracked: Promise<void> = job.finally(() => active.delete(tracked));
    active.add(tracked);
    if (active.size >= DECODERS) await Promise.race(active);
  }
  await Promise.all(active);
  writeFileSync(`${base}.u8`, Buffer.concat(rows));
  writeFileSync(`${base}.json`, JSON.stringify(keys));
  console.log(`${lang} ${shard}: ${keys.length} clips, ${failed} failed`);
}

export async function main([pickPath, lang, outDir, ...shards]: string[]): Promise<void> {
  if (!pickPath || !lang || !outDir || shards.length === 0) throw new Error('usage: PICK.json LANG OUT_DIR SHARD...');
  const pick = JSON.parse(readFileSync(pickPath, 'utf8')) as Record<string, unknown>;
  for (const shard of shards) await fetchShard(pick, lang, shard, outDir);
}
