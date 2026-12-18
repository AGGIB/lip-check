import { describe, expect, it } from 'vitest';
import { INITIAL_PRESENCE, PRESENCE, stepPresence, type Presence } from './presence';

const run = (start: Presence, faces: readonly boolean[]): Presence => faces.reduce(stepPresence, start);
const misses = (n: number): boolean[] => Array.from({ length: n }, () => false);
const hits = (n: number): boolean[] => Array.from({ length: n }, () => true);

describe('stepPresence', () => {
  it('tolerates a few dropped frames before saying the lips are gone', () => {
    expect(run(INITIAL_PRESENCE, misses(PRESENCE.lostAfter - 1)).lost).toBe(false);
    expect(run(INITIAL_PRESENCE, misses(PRESENCE.lostAfter)).lost).toBe(true);
  });

  it('needs the face back for a couple of frames before clearing the warning', () => {
    const lost = run(INITIAL_PRESENCE, misses(PRESENCE.lostAfter));
    expect(run(lost, hits(PRESENCE.foundAfter - 1)).lost).toBe(true);
    expect(run(lost, hits(PRESENCE.foundAfter)).lost).toBe(false);
  });

  it('resets the miss count whenever the face shows up', () => {
    const flicker = [...misses(PRESENCE.lostAfter - 1), true, ...misses(PRESENCE.lostAfter - 1)];
    expect(run(INITIAL_PRESENCE, flicker).lost).toBe(false);
  });
});
