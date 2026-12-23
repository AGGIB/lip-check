import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEMO } from '../home/useDemo';
import { RUN_WORDS } from '../runWords';
import { CAT_FILES, SLEEPING } from './catParts';
import { DAWN_ART, DEMO_ART, HOME_ART, runArt } from './stageArt';
import { trophyFiles } from './worn';

describe('what a stage is made of', () => {
  it('names only pictures that exist', () => {
    const files = [...HOME_ART, ...DEMO_ART, ...DAWN_ART, ...runArt(RUN_WORDS.en!)];
    expect(files.filter((file) => !existsSync(`public${file}`))).toEqual([]);
  });

  it('makes nobody wait for what the first look does not show', () => {
    expect(HOME_ART.filter((file) => DEMO_ART.includes(file))).toEqual([]);
    expect(HOME_ART).not.toContain('/cat/sleeping.webp');
    expect(DAWN_ART).toContain('/cat/sleeping.webp');
  });

  // the demo waits for these two and nothing else before he first jumps
  it('has all the demo shows: the cat in every mood, what he runs into and what it leaves on him', () => {
    const shown = [...CAT_FILES.filter((file) => file !== SLEEPING.file), '/run/bang.webp', ...DEMO.flatMap(({ obstacle }) => [`/run/${obstacle}.webp`, ...trophyFiles(obstacle)])];
    expect([...HOME_ART, ...DEMO_ART]).toEqual(expect.arrayContaining(shown));
  });

  it('has everything the run can show: the cat in every mood, each obstacle and what it leaves on him', () => {
    const files = runArt(RUN_WORDS.en!);
    expect(files).toEqual(expect.arrayContaining([...CAT_FILES, '/run/bang.webp', '/run/road.webp']));
    RUN_WORDS.en!.forEach(({ obstacle }) => expect(files).toEqual(expect.arrayContaining([`/run/${obstacle}.webp`, ...trophyFiles(obstacle)])));
    expect(new Set(files).size).toBe(files.length);
  });
});
