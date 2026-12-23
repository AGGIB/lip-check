import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { Sound } from '../../src/drills/drills';
import { features, type Calibration } from '../../src/judge/calibration';
import { SOUND_RULES } from '../../src/judge/decide';
import { fitCalibration, main } from './calibrate';
import type { Heard } from './evaluate';

const CLASSES = {
  onset: ['W', 'V', 'TH', 'S', 'F', 'T', 'B', 'SB', 'HX', 'VOW', 'OTHER'],
  ending: ['O', 'A', 'E', 'OTHER'],
} as const;
const speakerIn = (bucket: number): string => Array.from({ length: 1000 }, (_, i) => `s${i}`).find((s) => crc32(s) % 10 === bucket)!;

/** What the network says when it has no idea, or leans to one class. */
function answer(sound: Sound, leansTo?: string): Heard['heard'] {
  const classes: readonly string[] = CLASSES[SOUND_RULES[sound].head];
  const rest = (leansTo ? 0.5 : 1) / classes.length;
  return Object.fromEntries(classes.map((c) => [c, rest + (c === leansTo ? 0.5 : 0)]));
}

function clip(sound: Sound, said: string, lang: Heard['lang'], leansTo?: string, bucket = 8): Heard {
  return { speaker: speakerIn(bucket), word: 'word', lang, sound, said, heard: answer(sound, leansTo) };
}

/** One recording of everything that can be said in every exercise, all of them sounding the same. */
const everything = (Object.keys(SOUND_RULES) as Sound[]).flatMap((sound) => {
  const { target, mistakes } = SOUND_RULES[sound];
  return [target, ...Object.values(mistakes), 'OTHER'].map((said) => clip(sound, said, 'en'));
});

/** How likely the calibration finds each label, not yet divided by their sum. */
function masses(sound: Sound, { inputs, rows }: Calibration): Readonly<Record<string, number>> {
  const x = features(sound, inputs, answer(sound));
  return Object.fromEntries(Object.entries(rows).map(([label, [bias, ...weights]]) => [label, Math.exp(weights.reduce((sum, w, i) => sum + w * x[i]!, bias!))]));
}

describe('what counts how much in the calibration', () => {
  it('gives right words the weight of all mistakes together, and S in TH three times that of T and F', () => {
    const fitted = fitCalibration(everything);
    const th = masses('TH', fitted.TH);
    expect(th.ok! / (th.thAsS! + th.thAsT! + th.thAsF!)).toBeCloseTo(1, 1);
    expect(th.thAsS! / th.thAsT!).toBeCloseTo(3, 1);
    expect(th.thAsF! / th.thAsT!).toBeCloseTo(1, 1);
    const v = masses('V', fitted.V);
    expect(v.vAsW! / v.vAsB!).toBeCloseTo(1, 1);
  });

  it('does not depend on how many Russian recordings there are', () => {
    const russian = clip('W', 'V', 'ru', 'V');
    const rowsWith = (clips: readonly Heard[]): number[][] =>
      Object.values(fitCalibration([...everything, ...clips]).W.rows).map((row) => [...row]);
    const once = rowsWith([russian]);
    const often = rowsWith(Array.from({ length: 9 }, () => russian));
    expect(once).not.toEqual(rowsWith([]));
    once.forEach((row, r) => row.forEach((v, i) => expect(often[r]![i]).toBeCloseTo(v, 4)));
  });

  it('refuses people who are not there to choose with', () => {
    expect(() => fitCalibration([...everything, clip('W', 'V', 'ru', 'V', 9)])).toThrow('choose speakers only');
  });
});

describe('fitting from a data folder', () => {
  it('stops when the Russian recordings were never fetched, instead of forgetting the accent', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'calibrate-'));
    try {
      mkdirSync(join(dir, 'mel-accent'));
      writeFileSync(join(dir, 'accent_groups.json'), JSON.stringify({ choose: [], test: [] }));
      await expect(main([dir, 'src/voice/voiceModel.json'])).rejects.toThrow('No Russian recordings');
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
});
