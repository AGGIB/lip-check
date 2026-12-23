import { existsSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { COURSES, misheard, SOUNDS } from '../drills/drills';
import { CAT_FILES } from './art/catParts';
import { TROPHIES, trophyFiles } from './art/worn';
import { NONSENSE } from './caption';
import { demoOf } from './home/demo';
import { RUN_WORDS, type RunWord } from './runWords';

const words = Object.values(RUN_WORDS).flat();
/** The word on the road as a file name: "V-V-VOLCÁN" is a picture of a volcano. */
const sign = ({ drill, trap }: RunWord): string => misheard(drill, trap).word.replace('v-v-', '').normalize('NFD').replace(/\p{M}/gu, '');
const isShipped = (file: string): boolean => existsSync(new URL(`../../public${file}`, import.meta.url));

describe('the obstacles', () => {
  test('are what the word turns into with an accent', () => {
    for (const word of words) {
      expect(sign(word), word.drill.id).toBe(word.obstacle);
      const { meaning } = misheard(word.drill, word.trap);
      expect(meaning ?? NONSENSE[word.drill.sound], `${word.drill.id} explains what ${word.obstacle} is`).toBeDefined();
    }
  });

  test('come once each, and never twice in a row for the same sound', () => {
    for (const run of Object.values(RUN_WORDS)) {
      expect(new Set(run.map((w) => w.obstacle)).size).toBe(run.length);
      run.slice(1).forEach((word, i) => expect(word.drill.sound, word.drill.id).not.toBe(run[i]?.drill.sound));
    }
  });

  test('give every sound of the course the same number of words', () => {
    for (const course of COURSES) {
      const sounds = RUN_WORDS[course].map((w) => w.drill.sound);
      expect(SOUNDS[course].map((sound) => sounds.filter((s) => s === sound).length), course).toEqual([3, 3, 3]);
    }
  });

  // The first crash has to be deserved: "ola" said right is taken for "jola" by the ear far more often than "elado" is.
  test('begin with a word the ear is sure of', () => {
    expect(COURSES.map((course) => RUN_WORDS[course].slice(0, 2).map((w) => w.drill.word))).toEqual([['think', 'west'], ['helado', 'vaso']]);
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

test('the demo on the first screen plays the first two words by the rules of the game, right and with an accent', () => {
  for (const course of COURSES) {
    const played = demoOf(course).map(({ says, kind, obstacle }) => [says, kind, obstacle]);
    const expected = RUN_WORDS[course].slice(0, 2).flatMap(({ drill, trap, obstacle }) => [[drill.word, 'fly', obstacle], [misheard(drill, trap).word, 'crash', obstacle]]);
    expect(played).toEqual(expected);
  }
  expect(demoOf('en').map(({ says, sign: word, sound }) => [says, word, sound])).toEqual([['think', 'SINK', 'TH'], ['sink', 'SINK', 'TH'], ['west', 'VEST', 'W'], ['vest', 'VEST', 'W']]);
  expect(demoOf('es').map(({ says, sign: word, sound }) => [says, word, sound])).toEqual([['helado', 'JELADO', 'H'], ['jelado', 'JELADO', 'H'], ['vaso', 'V-V-VASO', 'V'], ['v-v-vaso', 'V-V-VASO', 'V']]);
});
