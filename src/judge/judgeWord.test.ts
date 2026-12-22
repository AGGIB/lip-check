import { describe, expect, it } from 'vitest';
import { drillById, type Drill } from '../drills/drills';
import { LIP_MODEL } from '../lips/model';
import { FRAME_MS, makeTakeFrames, REST_BASELINE, SHAPES } from '../lips/testing/takeFixture';
import { encodeWeights, validateSoundModel, type SoundModel } from '../voice/soundModel';
import { DEFAULT_TUNING } from './decide';
import { judgeWord, type TakeAudio } from './judgeWord';

const RATE = 16000;
const get = (id: string): Drill => drillById(id)!;

/** A network that always gives the same answer: these tests are about what is done with it. */
function always(onset: Readonly<Record<string, number>>, ending: Readonly<Record<string, number>> = { O: 1, A: 0 }): SoundModel {
  const zeros = (n: number): string => encodeWeights(new Float32Array(n));
  const head = (answer: Readonly<Record<string, number>>) => ({
    classes: Object.keys(answer),
    lead: 8,
    widths: [16, 32, 48],
    hidden: 64,
    c1w: zeros(16 * 9), c1b: zeros(16),
    c2w: zeros(32 * 9 * 16), c2b: zeros(32),
    c3w: zeros(48 * 9 * 32), c3b: zeros(48),
    d1w: zeros(960 * 64), d1b: zeros(64),
    d2w: zeros(64 * Object.keys(answer).length),
    d2b: encodeWeights(Float32Array.from(Object.values(answer), (p) => Math.log(p + 0.001))),
  });
  return validateSoundModel({ version: 1, source: 'test', heads: { onset: head(onset), ending: head(ending) } });
}

/** A buzz between two moments (ms), quiet elsewhere. */
function audio(from: number, to: number, total = 1500): TakeAudio {
  const pcm = Float32Array.from({ length: (RATE * total) / 1000 }, (_, i) => {
    const ms = (i * 1000) / RATE;
    return ms >= from && ms < to ? 0.3 * Math.sin((2 * Math.PI * 220 * i) / RATE) : 0.0005 * Math.sin(i * 12.9898);
  });
  return { pcm, rate: RATE, startedAt: 0 };
}

/** Rest for 0.5 s, then the shape for 0.4 s, then a vowel. */
const take = (shape: keyof typeof SHAPES) => ({
  baseline: REST_BASELINE,
  frames: makeTakeFrames([
    { frames: 15, ...SHAPES.rest },
    { frames: 12, ...SHAPES[shape], level: 0.2 },
    { frames: 12, ...SHAPES.vowel, level: 0.2 },
  ]),
});

const models = (voice: SoundModel | null) => ({ lips: LIP_MODEL, voice, tuning: DEFAULT_TUNING });

describe('judgeWord', () => {
  it('passes a word that sounds right and points at the frame where it was said', () => {
    const r = judgeWord(take('round'), audio(500, 1200), get('en-well'), models(always({ W: 0.9, V: 0.05, OTHER: 0.05 })));
    expect(r).toMatchObject({ status: 'ok', produced: 'round' });
    expect(r.score).toBeGreaterThanOrEqual(72);
    expect(r.onset?.t).toBeGreaterThan(420);
    expect(r.onset?.t).toBeLessThan(580);
    expect(r.keyFrameIndex * FRAME_MS).toBeGreaterThan(200);
    expect(r.keyFrameIndex * FRAME_MS).toBeLessThan(900);
  });

  it('names the mistake it heard', () => {
    const r = judgeWord(take('spread'), audio(500, 1200), get('en-think'), models(always({ TH: 0.05, S: 0.9, F: 0.02, T: 0.03 })));
    expect(r).toMatchObject({ status: 'mistake', errorKind: 'thAsS', produced: 'spread' });
  });

  it('judges the end of the word for a Spanish final O', () => {
    const r = judgeWord(take('vowel'), audio(500, 1200), get('es-amigo'), models(always({ W: 1 }, { O: 0.05, A: 0.9 })));
    expect(r).toMatchObject({ status: 'mistake', errorKind: 'oAsA' });
    expect(r.onset?.t).toBeGreaterThan(1000);
  });

  it('still judges by ear when the face left the frame', () => {
    const blind = { baseline: REST_BASELINE, frames: makeTakeFrames([{ frames: 45, noFace: true }]) };
    const r = judgeWord(blind, audio(500, 1200), get('en-well'), models(always({ W: 0.95, V: 0.05 })));
    expect(r).toMatchObject({ status: 'ok', keyFrameIndex: -1 });
  });

  it('notices when a word sounds right but the lips do not show it', () => {
    const well = models(always({ W: 0.97, V: 0.01, OTHER: 0.02 }));
    expect(judgeWord(take('round'), audio(500, 1200), get('en-well'), well)).toMatchObject({ status: 'ok', lipsShowIt: true });
    expect(judgeWord(take('lipTeeth'), audio(500, 1200), get('en-well'), well)).toMatchObject({ status: 'ok', lipsShowIt: false });
    const blind = { baseline: REST_BASELINE, frames: makeTakeFrames([{ frames: 45, noFace: true }]) };
    expect(judgeWord(blind, audio(500, 1200), get('en-well'), well)).toMatchObject({ status: 'ok', lipsShowIt: false });
  });

  it('says it heard nothing, or another word, instead of guessing', () => {
    const voice = always({ W: 0.05, V: 0.05, OTHER: 0.9 });
    expect(judgeWord(take('round'), audio(0, 0), get('en-well'), models(voice))).toMatchObject({ status: 'unclear', reason: 'noSpeech' });
    expect(judgeWord(take('round'), audio(500, 1200), get('en-well'), models(voice))).toMatchObject({ status: 'unclear', reason: 'otherWord' });
  });

  it('falls back to the lips without a microphone or a listening model', () => {
    const heardV = always({ W: 0.02, V: 0.95 });
    const noMic = judgeWord(take('round'), null, get('en-well'), models(heardV));
    const noModel = judgeWord(take('round'), audio(500, 1200), get('en-well'), models(null));
    expect(noMic.errorKind).not.toBe('wAsV');
    expect(noModel).toEqual(noMic);
  });

  it('says that the listening model is missing instead of blaming the microphone', () => {
    const r = judgeWord(take('dental'), audio(500, 1200), get('en-think'), models(null));
    expect(r).toMatchObject({ status: 'unclear', reason: 'notLoaded' });
    expect(judgeWord(take('dental'), null, get('en-think'), models(null)).reason).toBe('notJudged');
  });
});
