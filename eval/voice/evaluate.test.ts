import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { constantModel } from '../../src/voice/testing/constantModel';
import { listen } from './evaluate';

const ROWS = 100;
const BANDS = 32;
const model = constantModel({ V: 1, OTHER: 0 });
const speakerIn = (bucket: number): string => Array.from({ length: 1000 }, (_, i) => `s${i}`).find((s) => crc32(s) % 10 === bucket)!;

describe('the words of each exam', () => {
  let dir: string;

  function shard(folder: string, list: string, clips: readonly (readonly [word: string, onset: string, bucket: number])[]): void {
    const keys = clips.map(([word], i) => `${word}-${i}`);
    mkdirSync(join(dir, folder));
    writeFileSync(join(dir, list), JSON.stringify(Object.fromEntries(clips.map(([word, onset, bucket], i) => [keys[i], [word, speakerIn(bucket), 'x', 'x', onset, null]]))));
    writeFileSync(join(dir, folder, 'en-0.json'), JSON.stringify(keys));
    writeFileSync(join(dir, folder, 'en-0.spans.json'), JSON.stringify(keys.map(() => [20, 60])));
    writeFileSync(join(dir, folder, 'en-0.u8'), Buffer.alloc(keys.length * ROWS * BANDS, 60));
  }
  const said = (part: 'choose' | 'test', words?: 'exam' | 'drills' | 'new'): readonly string[] =>
    listen(dir, model, part, true, words).filter((h) => h.sound === 'V').map((h) => h.said);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'lip-check-'));
    shard('mel', 'en_pick.json', [['voice', 'V', 8], ['voice', 'V', 9]]);
    shard('mel-train', 'en_more.json', [['vest', 'V', 8], ['best', 'B', 8], ['wasp', 'W', 8], ['valve', 'V', 8], ['valve', 'V', 9], ['wool', 'W', 9], ['vote', 'V', 3]]);
    writeFileSync(join(dir, 'word_groups.json'), JSON.stringify({ drills: ['vest', 'best'], choose: ['wasp'], test: ['valve'] }));
  });
  afterEach(() => rmSync(dir, { recursive: true }));

  it('keeps the first exam as it was', () => {
    expect(said('choose')).toEqual(['V']);
    expect(said('test', 'exam')).toEqual(['V']);
  });

  it('takes the drill words from people of that part only', () => {
    expect(said('choose', 'drills')).toEqual(['V', 'B']);
    expect(said('test', 'drills')).toEqual([]);
  });

  it('never shows the words kept for the last exam while choosing', () => {
    expect(said('choose', 'new')).toEqual(['W']);
    expect(said('test', 'new')).toEqual(['V']);
  });
});
