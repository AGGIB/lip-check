import { expect, test } from 'vitest';
import { SOUNDS } from '../drills/drills';
import { EAR } from '../voice/liveEar';
import { airTime, clipSpan } from './airTime';

test('a sound at the start of the word is judged while it is still being said', () => {
  for (const sound of [...SOUNDS.en, 'B', 'H'] as const) expect(airTime(sound), sound).toEqual({ wholeWord: false, lostMs: 1600 });
});

test('a sound at the end of the word is heard out, and nobody is called back to the ground before that', () => {
  const { wholeWord, lostMs } = airTime('O');
  expect(wholeWord).toBe(true);
  // From the voice on: the longest word, and time for a slow phone to notice it and to think about it.
  expect(lostMs - EAR.longestMs).toBeGreaterThanOrEqual(600);
});

test('the take of a word starts just before the voice and holds the whole word', () => {
  expect(clipSpan('W', 10_000, 10_350)).toEqual([9_850, 11_100]);
  expect(clipSpan('H', 10_000, 10_350)).toEqual([9_850, 11_100]);
});

test('a word that is heard out is kept to its end, however slowly it was said', () => {
  const judgedAt = 10_000 + EAR.longestMs + 40;
  expect(clipSpan('O', 10_000, judgedAt)).toEqual([9_850, judgedAt]);
  expect(clipSpan('O', 10_000, 10_700), 'a quick word is not cut any closer than the others').toEqual([9_850, 11_100]);
});
