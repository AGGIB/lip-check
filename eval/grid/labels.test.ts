import { describe, expect, it } from 'vitest';
import type { AlignedWord } from './align';
import { GRID_VOCABULARY, GRID_WORDS, labelFrames, restFrameIndices } from './labels';

const FPS = 25; // frame i is centred at 40·i + 20 ms
const sil = (start: number, end: number): AlignedWord => ({ word: 'sil', start, end });
const word = (w: string, start: number, end: number): AlignedWord => ({ word: w, start, end });

describe('GRID_WORDS', () => {
  it('describes every word of the GRID grammar', () => {
    expect(GRID_VOCABULARY).toHaveLength(51);
    for (const w of GRID_VOCABULARY) expect(GRID_WORDS[w], w).toBeDefined();
  });

  it('labels the sounds Lip Check judges', () => {
    expect(GRID_WORDS.white?.onset).toBe('round');
    expect(GRID_WORDS.with?.offset).toBe('dental');
    expect(GRID_WORDS.three?.onset).toBe('dental');
    expect(GRID_WORDS.five).toMatchObject({ onset: 'lipTeeth', offset: 'lipTeeth' });
    expect(GRID_WORDS.six?.onset).toBe('spread');
    expect(GRID_WORDS.soon?.onset).toBe('skip'); // /s/ before /uː/ is already rounded
    expect(GRID_WORDS.four?.onset).toBe('skip'); // so is /f/ before /ɔː/: it looks like W, not like the V of "very"
  });
});

describe('labelFrames', () => {
  const clip = [sil(0, 400), word('with', 400, 720), sil(720, 3000)];
  const labels = labelFrames(clip, 75, FPS);

  it('marks the onset window with the first sound and the offset window with the last', () => {
    expect(labels.slice(9, 12)).toEqual(['round', 'round', 'round']); // centres 380–460 ms
    expect(labels.slice(16, 19)).toEqual(['dental', 'dental', 'dental']); // centres 660–740 ms
  });

  it('keeps the middle of the word as ordinary speech, with a one-frame guard around labelled sounds', () => {
    expect(labels.slice(12, 16)).toEqual([null, 'other', 'other', null]);
  });

  it('skips silence right before and after speech, and keeps every third resting frame', () => {
    expect(labels.slice(7, 9)).toEqual([null, null]); // anticipation
    expect(labels.slice(19, 21)).toEqual([null, null]); // lips relaxing
    expect(labels.slice(0, 7)).toEqual(['other', null, null, 'other', null, null, 'other']);
    expect(labels[21]).toBe('other');
    expect(labels[22]).toBeNull();
  });

  it('drops frames where two different sounds overlap (very short words)', () => {
    const short = labelFrames([sil(0, 400), word('with', 400, 460), sil(460, 3000)], 75, FPS);
    expect(short.slice(10, 12)).toEqual([null, null]);
  });

  it('never uses words it does not know', () => {
    const odd = labelFrames([sil(0, 400), word('hello', 400, 800), sil(800, 3000)], 75, FPS);
    expect(odd.slice(9, 20).every((l) => l === null)).toBe(true);
  });
});

describe('restFrameIndices', () => {
  it('returns leading-silence frames that end well before the first word', () => {
    expect(restFrameIndices([sil(0, 400), word('bin', 400, 700)], 75, FPS)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('returns nothing when speech starts at once', () => {
    expect(restFrameIndices([word('bin', 0, 300)], 75, FPS)).toEqual([]);
  });

  it('adds the trailing silence when the leading one is too short', () => {
    const rest = restFrameIndices([sil(0, 200), word('bin', 200, 500), sil(500, 3000)], 75, FPS, 5);
    expect(rest.slice(0, 3)).toEqual([0, 1, 15]); // 20, 60 ms, then from 620 ms (500 + 120)
    expect(rest).toHaveLength(2 + 60);
  });
});
