import { describe, expect, it } from 'vitest';
import { COURSES, drillById, misheard, PRACTICE, SOUNDS, SUBSTITUTE, TEST_DRILLS, wordParts, type Drill, type MistakeKind } from './drills';

function get(id: string): Drill {
  const drill = drillById(id);
  if (!drill) throw new Error(`no drill ${id}`);
  return drill;
}

const ALL = Object.values(PRACTICE).flat();

describe('misheard', () => {
  it('shows what a native speaker hears', () => {
    expect(misheard(get('en-well'), 'wAsV').word).toBe('vell');
    expect(misheard(get('en-very'), 'vAsW').word).toBe('wery');
    expect(misheard(get('en-think'), 'thAsS')).toMatchObject({ word: 'sink', meaning: { ru: 'тонуть' } });
    expect(misheard(get('es-amigo'), 'oAsA')).toMatchObject({ word: 'amiga', meaning: { ru: 'подруга' } });
  });

  it('keeps the word when the sound was only almost right', () => {
    expect(misheard(get('en-well'), 'notEnough')).toEqual({ word: 'well' });
  });
});

describe('wordParts', () => {
  it('marks the judged letters at the start or at the end', () => {
    expect(wordParts(get('en-think'))).toEqual({ before: '', sound: 'th', after: 'ink' });
    expect(wordParts(get('es-amigo'))).toEqual({ before: 'amig', sound: 'o', after: '' });
  });
});

describe('courses', () => {
  it('test one word per sound, the best-known mistake first', () => {
    expect(TEST_DRILLS.en.map((d) => d.word)).toEqual(['well', 'think', 'very']);
    expect(TEST_DRILLS.es.map((d) => d.word)).toEqual(['vino', 'hola', 'amigo']);
    for (const course of COURSES) expect(TEST_DRILLS[course].map((d) => d.sound)).toEqual(SOUNDS[course]);
  });

  it('give every sound five different practice words that really contain it', () => {
    for (const [sound, drills] of Object.entries(PRACTICE)) {
      expect(new Set(drills.map((d) => d.word)).size, sound).toBe(5);
      for (const d of drills) expect(d.sound).toBe(sound);
    }
    expect(PRACTICE.TH.every((d) => wordParts(d).sound === 'th')).toBe(true);
    expect(PRACTICE.B.every((d) => wordParts(d).sound === 'v')).toBe(true);
    expect(PRACTICE.O.every((d) => wordParts(d).sound === 'o')).toBe(true);
  });

  it('use unique ids and explain every mistake the lips can show', () => {
    expect(new Set(ALL.map((d) => d.id)).size).toBe(ALL.length);
    for (const d of ALL) for (const kind of Object.values(d.errors)) expect(d.heard[kind], `${d.id} ${kind}`).toBeDefined();
  });

  it('name each substitution with the letter it sounds like', () => {
    for (const d of ALL) {
      for (const kind of Object.keys(d.heard) as MistakeKind[]) expect(SUBSTITUTE[kind], kind).toMatch(/^[a-z]$/);
    }
  });
});

describe('words of the run alone', () => {
  it('are found by their id, but nobody practises them', () => {
    const own = ['es-helado', 'es-hoya', 'es-vaso', 'es-volcán', 'es-puerto', 'es-caballo', 'es-rato'].map(get);
    expect(own.map((d) => d.sound).join('')).toBe('HHBBOOO');
    for (const d of own) expect(PRACTICE[d.sound], d.id).not.toContain(d);
  });

  it('turn into other real words where Spanish has them', () => {
    expect(misheard(get('es-caballo'), 'oAsA')).toMatchObject({ word: 'caballa', meaning: { ru: 'скумбрия' } });
    expect(misheard(get('es-hoya'), 'hAsX')).toMatchObject({ word: 'joya', meaning: { ru: 'драгоценность' } });
    expect(misheard(get('es-volcán'), 'bAsV')).toEqual({ word: 'v-v-volcán' });
  });
});

it('returns undefined for unknown ids', () => {
  expect(drillById('nope')).toBeUndefined();
});
