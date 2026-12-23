import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COURSES } from '../../drills/drills';
import { demoOf } from '../home/demo';
import { RUN_WORDS } from '../runWords';
import { CAT_FILES, SLEEPING } from './catParts';
import { DAWN_ART, DEMO_ART, HOME_ART, runArt } from './stageArt';
import { trophyFiles } from './worn';

describe('what a stage is made of', () => {
  it('names only pictures that exist', () => {
    const files = COURSES.flatMap((course) => [...HOME_ART[course], ...DEMO_ART[course], ...DAWN_ART, ...runArt(RUN_WORDS[course])]);
    expect(files.filter((file) => !existsSync(`public${file}`))).toEqual([]);
  });

  it('makes nobody wait for what the first look does not show', () => {
    for (const course of COURSES) {
      expect(HOME_ART[course].filter((file) => DEMO_ART[course].includes(file))).toEqual([]);
      expect(HOME_ART[course]).not.toContain('/cat/sleeping.webp');
    }
    expect(DAWN_ART).toContain('/cat/sleeping.webp');
  });

  it('shows on the first screen what the demo begins with', () => {
    expect(HOME_ART.en.at(-1)).toBe('/run/sink.webp');
    expect(HOME_ART.es.at(-1)).toBe('/run/jelado.webp');
  });

  // nobody pays for the pictures of a course they have not chosen
  it('keeps the pictures of the two courses apart', () => {
    const own = COURSES.map((course) => new Set([...HOME_ART[course], ...DEMO_ART[course], ...runArt(RUN_WORDS[course])]));
    const shared = [...own[0]!].filter((file) => own[1]!.has(file));
    const things = shared.filter((file) => file.startsWith('/run/')).map((file) => file.slice(5, -5));
    expect(things.sort()).toEqual(['bang', 'clouds', 'hills', 'meadow', 'mountains', 'road']);
  });

  // the demo waits for these two and nothing else before he first jumps
  it('has all the demo shows: the cat in every mood, what he runs into and what it leaves on him', () => {
    for (const course of COURSES) {
      const shown = [...CAT_FILES.filter((file) => file !== SLEEPING.file), '/run/bang.webp', ...demoOf(course).flatMap(({ obstacle }) => [`/run/${obstacle}.webp`, ...trophyFiles(obstacle)])];
      expect([...HOME_ART[course], ...DEMO_ART[course]]).toEqual(expect.arrayContaining(shown));
    }
  });

  it('has everything the run can show: the cat in every mood, each obstacle and what it leaves on him', () => {
    for (const course of COURSES) {
      const files = runArt(RUN_WORDS[course]);
      expect(files).toEqual(expect.arrayContaining([...CAT_FILES, '/run/bang.webp', '/run/road.webp']));
      RUN_WORDS[course].forEach(({ obstacle }) => expect(files).toEqual(expect.arrayContaining([`/run/${obstacle}.webp`, ...trophyFiles(obstacle)])));
      expect(new Set(files).size).toBe(files.length);
    }
  });
});
