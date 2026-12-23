import { existsSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { misheard, SOUNDS } from '../drills/drills';
import { CAT_FILES } from './art/catParts';
import { TROPHIES, trophyFiles } from './art/worn';
import { DEMO } from './home/useDemo';
import { RUN_WORDS, type RunWord } from './runWords';

const words = Object.values(RUN_WORDS).flat();
const sign = ({ drill, trap }: RunWord): string => misheard(drill, trap).word;
const isShipped = (file: string): boolean => existsSync(new URL(`../../public${file}`, import.meta.url));

describe('the obstacles', () => {
  test('are what the word turns into with an accent', () => {
    for (const word of words) {
      expect(sign(word), word.drill.id).toBe(word.obstacle);
      expect(misheard(word.drill, word.trap).meaning, `${word.drill.id} explains what ${word.obstacle} means`).toBeDefined();
    }
  });

  test('come once each, and never twice in a row for the same sound', () => {
    for (const run of Object.values(RUN_WORDS)) {
      expect(new Set(run.map((w) => w.obstacle)).size).toBe(run.length);
      run.slice(1).forEach((word, i) => expect(word.drill.sound, word.drill.id).not.toBe(run[i]?.drill.sound));
    }
  });

  test('give every sound the same number of words', () => {
    const sounds = (RUN_WORDS.en ?? []).map((w) => w.drill.sound);
    expect(SOUNDS.en.map((sound) => sounds.filter((s) => s === sound).length)).toEqual([3, 3, 3]);
  });

  test('leave a trophy on the cat, and every picture is there', () => {
    for (const { obstacle } of words) {
      const { head, body, sitting } = TROPHIES[obstacle];
      expect(head !== undefined || (body !== undefined && sitting !== undefined), `${obstacle} shows on the running and on the sitting cat`).toBe(true);
      expect([`/run/${obstacle}.webp`, ...trophyFiles(obstacle)].filter((file) => !isShipped(file))).toEqual([]);
    }
    expect(CAT_FILES.filter((file) => !isShipped(file))).toEqual([]);
  });
});

test('the demo on the first screen plays by the rules of the game', () => {
  for (const { says, kind, obstacle, sound } of DEMO) {
    const word = words.find((w) => w.obstacle === obstacle);
    expect(says).toBe(kind === 'fly' ? word?.drill.word : obstacle);
    expect(sound).toBe(word?.drill.sound);
  }
});
