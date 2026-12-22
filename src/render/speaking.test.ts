import { describe, expect, it } from 'vitest';
import type { Sound } from '../drills/drills';
import { mouthShape } from './lipShapes';
import { drawnVoice, POSTER_SPEECH, SPEECH_OF, speakingAt, TARGET_MOUTH } from './speaking';

describe('a drawn mouth saying a word', () => {
  it('shows the target shape at its key moment, for every sound', () => {
    for (const [sound, speech] of Object.entries(SPEECH_OF)) {
      const { mouth } = speakingAt(speech, speech.key);
      const target = mouthShape(TARGET_MOUTH[sound as Sound]);
      mouth.outer.forEach((p, i) => {
        expect(p.x, sound).toBeCloseTo(target.outer[i]!.x, 5);
        expect(p.y, sound).toBeCloseTo(target.outer[i]!.y, 5);
      });
    }
  });

  it('loops without a jump and rests in silence', () => {
    const speech = SPEECH_OF.W;
    expect(speakingAt(speech, speech.length + 500)).toEqual(speakingAt(speech, 500));
    expect(speakingAt(speech, speech.length - 1).voice).toBe(0);
    expect(speakingAt(speech, 0).mouth).toEqual(speakingAt(speech, speech.length - 1).mouth);
  });

  it('opens the poster on a smile, so the first and the still picture read as a mouth', () => {
    for (const speech of Object.values(POSTER_SPEECH)) {
      for (const ms of [0, speech.key, speech.length - 1]) expect(speakingAt(speech, ms).mouth).toEqual(mouthShape('smile'));
      expect(speakingAt(speech, 900).mouth).not.toEqual(mouthShape('smile'));
    }
  });

  it('keeps the drawn voice between silence and the asked loudness', () => {
    expect(drawnVoice(0, 1234).every((v) => v === 0)).toBe(true);
    for (let ms = 0; ms < 2000; ms += 70) expect(drawnVoice(1, ms).every((v) => v >= 0.05 && v <= 1)).toBe(true);
  });
});
