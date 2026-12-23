import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const FIXTURE_DIR = join(ROOT, 'tests/e2e/.fixtures');

/** Inputs for Chrome's fake camera and microphone, built by fixtures.setup.ts. */
export const FIXTURES = {
  /** A GRID speaker (CC BY 4.0): two still seconds to calibrate on, then the spoken sentence. Loops. */
  face: join(FIXTURE_DIR, 'face.y4m'),
  /** Quiet, a real "white", quiet again: one word per loop. It starts with a true W, whatever word the app asks for. */
  voice: join(FIXTURE_DIR, 'voice.wav'),
  /** The same room with a real "hola" in it: the H is silent, as it should be, and the word ends in an A. */
  voiceEs: join(FIXTURE_DIR, 'voice-es.wav'),
} as const;

/** "white" said by GRID speaker s1 (CC BY 4.0), cut out of a sentence. */
export const SPOKEN_WORD = join(ROOT, 'tests/e2e/media/white.wav');

/** "hola" said by CaroEspinoza for Lingua Libre (CC0): commons.wikimedia.org/wiki/File:LL-Q1321_(spa)-CaroEspinoza-HOLA.wav */
export const SPOKEN_WORD_ES = join(ROOT, 'tests/e2e/media/hola.wav');
