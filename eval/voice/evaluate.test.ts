import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { constantModel } from '../../src/voice/testing/constantModel';
import { MEL } from '../../src/voice/logMel';
import { listen, soFar, type Words } from './evaluate';

const ROWS = 100;
const BANDS = 32;
const model = constantModel({ V: 1, OTHER: 0 });
const speakerIn = (bucket: number): string => Array.from({ length: 1000 }, (_, i) => `s${i}`).find((s) => crc32(s) % 10 === bucket)!;

describe('the words of each exam', () => {
  let dir: string;

  function shard(folder: string, list: string, clips: readonly (readonly [word: string, onset: string, bucket: number])[], lang = 'en'): void {
    const keys = clips.map(([word], i) => `${word}-${i}`);
    mkdirSync(join(dir, folder), { recursive: true });
    writeFileSync(join(dir, list), JSON.stringify(Object.fromEntries(clips.map(([word, onset, bucket], i) => [keys[i], [word, speakerIn(bucket), 'x', 'x', onset, null]]))));
    writeFileSync(join(dir, folder, `${lang}-0.json`), JSON.stringify(keys));
    writeFileSync(join(dir, folder, `${lang}-0.spans.json`), JSON.stringify(keys.map(() => [20, 60])));
    writeFileSync(join(dir, folder, `${lang}-0.u8`), Buffer.alloc(keys.length * ROWS * BANDS, 60));
  }
  const heard = (part: 'choose' | 'test', words?: Words, sound = 'V') => listen(dir, model, part, true, words).filter((h) => h.sound === sound);
  const said = (part: 'choose' | 'test', words?: Words): readonly string[] => heard(part, words).map((h) => h.said);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'lip-check-'));
    shard('mel', 'en_pick.json', [['voice', 'V', 8], ['voice', 'V', 9]]);
    shard('mel-train', 'en_more.json', [['vest', 'V', 8], ['best', 'B', 8], ['wasp', 'W', 8], ['valve', 'V', 8], ['valve', 'V', 9], ['wool', 'W', 9], ['vote', 'V', 3]]);
    writeFileSync(join(dir, 'word_groups.json'), JSON.stringify({ drills: ['vest', 'best'], choose: ['wasp'], test: ['valve'] }));
    shard('mel-accent', 'ru_accent.json', [['вот', 'V', 8], ['волк', 'V', 8], ['ведь', 'V', 8], ['волк', 'V', 9], ['ведь', 'V', 9], ['три', 'T', 8]], 'ru');
    writeFileSync(join(dir, 'accent_groups.json'), JSON.stringify({ choose: ['волк'], test: ['ведь'] }));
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
    expect(heard('choose', 'accent').map((h) => h.word)).toEqual(['вот']);
    expect(heard('choose', 'accentNew').map((h) => h.word)).toEqual(['волк']);
    expect(heard('test', 'accentNew').map((h) => h.word)).toEqual(['ведь']);
  });

  it('takes a Russian word as the right sound where Russian has it and as the mistake where it does not', () => {
    expect(heard('choose', 'accent', 'V').map((h) => h.said)).toEqual(['V']);
    expect(heard('choose', 'accent', 'W').map((h) => h.said)).toEqual(['V']);
    expect(heard('choose', 'accent', 'TH').map((h) => [h.word, h.said])).toEqual([['три', 'T']]);
  });
});

describe('an answer before the word is over', () => {
  const loudFrom = (row: number, to: number) => ({ frames: ROWS, data: Float32Array.from({ length: ROWS * MEL.bands }, (_, i) => (i >= row * MEL.bands && i < to * MEL.bands ? -20 : MEL.floorDb)) });

  it('hears nothing after that moment', () => {
    const { mel, span } = soFar(loudFrom(20, 80), { start: 20, end: 80 }, 300);
    expect(mel.frames).toBe(50);
    expect(mel.data).toHaveLength(50 * MEL.bands);
    expect(span).toEqual({ start: 20, end: 50 });
  });

  it('is the whole recording when the recording is shorter', () => {
    expect(soFar(loudFrom(80, 100), { start: 80, end: 100 }, 400).mel.frames).toBe(ROWS);
  });
});
