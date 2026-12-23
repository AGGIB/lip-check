import { describe, expect, test } from 'vitest';
import { COURSES, SOUNDS, type Drill, type Sound } from '../drills/drills';
import { readyShape } from './readyShape';
import { RUN_WORDS } from './runWords';

const drills = COURSES.flatMap((course) => RUN_WORDS[course].map((word) => word.drill));
const shapeOf = (sound: Sound) => readyShape(drills.find((drill) => drill.sound === sound) as Drill);

describe('the lips the cat waits for before the word', () => {
  test('English sounds are seen on the lips before the voice starts', () => {
    expect(shapeOf('W')).toBe('round');
    expect(shapeOf('V')).toBe('lipTeeth');
    expect(shapeOf('TH')).toBe('dental');
  });

  test('closed lips look like resting ones: he would charge before the learner does anything', () => {
    expect(shapeOf('B')).toBeNull();
  });

  test('a silent H has no shape of its own', () => {
    expect(shapeOf('H')).toBeNull();
  });

  test('nobody rounds the lips for the last O of a word that early', () => {
    expect(shapeOf('O')).toBeNull();
  });

  test('every sound of the run has been thought about', () => {
    for (const course of COURSES) for (const sound of SOUNDS[course]) expect(drills.some((drill) => drill.sound === sound), sound).toBe(true);
  });
});
