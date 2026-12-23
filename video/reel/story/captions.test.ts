import { describe, expect, it } from 'vitest';
import { CAPTIONS, VOICE, type Caption } from './captions';
import { DURATION, SINK, VET, WHALE } from './cues';

/** Letters per second that viewers of subtitles still keep up with (Szarkowska and Gerber-Morón, 2018). */
const READING_SPEED = 20;
/** Texts closer than this stand on top of each other. */
const ROOM = 200;

const words = ({ html }: Caption): string => html.replace(/<br>/g, ' ').replace(/<[^>]+>/g, '').trim();
const end = ({ to }: Caption): number => Math.min(to, DURATION);
const all = [...CAPTIONS, ...VOICE].sort((a, b) => a.from - b.from);

describe('what is written over the reel', () => {
  it.each(CAPTIONS.map((c) => [words(c), c] as const))('stays long enough to be read: %s', (text, caption) => {
    expect(end(caption) - caption.from).toBeGreaterThanOrEqual(text.length / READING_SPEED);
  });

  it('never puts two texts on one place', () => {
    for (const [i, a] of all.entries()) {
      for (const b of all.slice(i + 1).filter((other) => other.from < end(a))) {
        expect(Math.abs(a.y - b.y), `${words(a)} | ${words(b)}`).toBeGreaterThan(ROOM);
      }
    }
  });

  it('keeps off the places where the apps put their own text and buttons', () => {
    for (const caption of all) {
      expect(caption.y, words(caption)).toBeGreaterThan(260);
      expect(caption.y, words(caption)).toBeLessThan(1450);
    }
  });
});

describe('the subtitles of the voice', () => {
  it('bring every word in turn', () => {
    for (const { from, words: starts = [] } of VOICE) {
      expect(starts[0]).toBe(from);
      expect([...starts].sort((a, b) => a - b)).toEqual(starts);
    }
  });

  it('are gone before the blow lands', () => {
    const before = [SINK.hit, VET.hit, WHALE.hit];
    for (const { from, to } of VOICE) expect(before.some((hit) => from < hit && to > hit), `${from} to ${to}`).toBe(false);
  });
});
