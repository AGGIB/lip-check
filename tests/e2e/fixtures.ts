import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const FIXTURE_DIR = join(ROOT, 'tests/e2e/.fixtures');

/** Inputs for Chrome's fake camera and microphone, built by fixtures.setup.ts. */
export const FIXTURES = {
  /** A GRID speaker (CC BY 4.0): two still seconds to calibrate on, then the spoken sentence. Loops. */
  face: join(FIXTURE_DIR, 'face.y4m'),
  /** Quiet, a short voiced burst, quiet again: one "word" per loop for the onset detector. */
  voice: join(FIXTURE_DIR, 'voice.wav'),
} as const;
