import { describe, expect, it } from 'vitest';
import { drillById, TEST_DRILLS, type Drill } from '../drills/drills';
import { analyzeTake, judgeAtOnset } from './analyzeTake';
import { validateModel } from './classifier';
import bootstrapJson from './model.bootstrap.json';
import { detectOnset } from './onset';
import { accentScore, tierFor } from './scoring';
import { makeTakeFrames, REST_BASELINE, SHAPES, type Segment } from './testing/takeFixture';
import type { TakeResult } from './analyzeTake';

const model = validateModel(bootstrapJson);
const SPEECH = 0.25;

function drill(id: string): Drill {
  const d = drillById(id);
  if (!d) throw new Error(`no drill ${id}`);
  return d;
}

/** 10 silent rest frames, the consonant (silent-ish), then the voiced vowel. */
function word(consonant: Omit<Segment, 'frames'>): Segment[] {
  return [
    { frames: 10, ...SHAPES.rest },
    { frames: 5, ...consonant, level: 0.03 },
    { frames: 12, ...SHAPES.vowel, level: SPEECH },
    { frames: 6, ...SHAPES.rest },
  ];
}

function analyze(id: string, segments: Segment[]): TakeResult {
  return analyzeTake({ frames: makeTakeFrames(segments), baseline: REST_BASELINE }, drill(id), model);
}

describe('detectOnset', () => {
  it('finds the first sustained rise of the mic level', () => {
    const frames = makeTakeFrames([{ frames: 10, level: 0.005 }, { frames: 10, level: 0.2 }]);
    expect(detectOnset(frames, REST_BASELINE)).toEqual({ t: frames[10]!.t, source: 'audio' });
  });

  it('ignores a single click', () => {
    const frames = makeTakeFrames([{ frames: 6, level: 0.005 }, { frames: 1, level: 0.4 }, { frames: 6, level: 0.005 }, { frames: 5, level: 0.3 }]);
    expect(detectOnset(frames, REST_BASELINE)?.t).toBeCloseTo(frames[13]!.t);
  });

  it('falls back to lip motion when the mic is silent', () => {
    const frames = makeTakeFrames([{ frames: 8, level: 0 }, { frames: 6, ...SHAPES.round, level: 0 }]);
    expect(detectOnset(frames, REST_BASELINE)).toEqual({ t: frames[8]!.t, source: 'motion' });
  });

  it('returns null when nothing happens', () => {
    expect(detectOnset(makeTakeFrames([{ frames: 20, level: 0 }]), REST_BASELINE)).toBeNull();
    expect(detectOnset([], REST_BASELINE)).toBeNull();
  });
});

describe('analyzeTake', () => {
  it('accepts a rounded W in "well"', () => {
    const r = analyze('en-well', word(SHAPES.round));
    expect(r.status).toBe('ok');
    expect(r.produced).toBe('round');
    expect(r.score).toBeGreaterThanOrEqual(70);
  });

  it('catches the Russian "vell": lower lip on the teeth instead of rounding', () => {
    const r = analyze('en-well', word(SHAPES.lipTeeth));
    expect(r.status).toBe('mistake');
    expect(r.errorKind).toBe('wAsV');
    expect(r.score).toBeLessThan(50);
    expect(r.keyFrameIndex).toBeGreaterThanOrEqual(10);
    expect(r.keyFrameIndex).toBeLessThan(15);
  });

  it('catches the over-corrected "wery"', () => {
    expect(analyze('en-very', word(SHAPES.round)).errorKind).toBe('vAsW');
    expect(analyze('en-very', word(SHAPES.lipTeeth)).status).toBe('ok');
  });

  it('tells "think" from "sink" and "fink"', () => {
    expect(analyze('en-think', word(SHAPES.dental)).status).toBe('ok');
    expect(analyze('en-think', word(SHAPES.spread)).errorKind).toBe('thAsS');
    expect(analyze('en-think', word(SHAPES.lipTeeth)).errorKind).toBe('thAsF');
  });

  it('flags a W with no lip movement as "notEnough"', () => {
    const r = analyze('en-well', word(SHAPES.rest));
    expect(r.status).toBe('mistake');
    expect(r.errorKind).toBe('notEnough');
  });

  it('refuses to judge when the face is lost around the sound', () => {
    const r = analyze('en-well', [
      { frames: 10, ...SHAPES.rest },
      { frames: 10, noFace: true, level: SPEECH },
      { frames: 6, ...SHAPES.rest },
    ]);
    expect(r).toMatchObject({ status: 'unclear', reason: 'noFace', keyFrameIndex: -1 });
  });

  it('refuses to judge silence with still lips', () => {
    expect(analyze('en-well', [{ frames: 30, ...SHAPES.rest, level: 0 }])).toMatchObject({ status: 'unclear', reason: 'noSpeech' });
  });

  it('keeps the window inside the take', () => {
    const r = analyze('en-well', word(SHAPES.round));
    expect(r.window[0]).toBeGreaterThanOrEqual(0);
    expect(r.window[1]).toBeLessThan(33);
  });
});

describe('judgeAtOnset', () => {
  it("uses the model's own decision thresholds when it ships them", () => {
    const frames = makeTakeFrames(word(SHAPES.round));
    const onset = { t: frames[10]?.t ?? 0, source: 'audio' as const };
    const take = { frames, baseline: REST_BASELINE };
    // Nothing is ever confident enough to pass, and any error evidence counts: a clean W becomes a mistake.
    const strict = { ...model, decision: { okMin: 1, errorMin: 0, notEnoughMax: 0, producedMin: 0.25 } };
    expect(judgeAtOnset(take, drill('en-well'), model, onset).status).toBe('ok');
    expect(judgeAtOnset(take, drill('en-well'), strict, onset)).toMatchObject({ status: 'mistake', errorKind: 'wAsV' });
  });

  it("uses the thresholds for the drill's own sound when the model has them", () => {
    const frames = makeTakeFrames(word(SHAPES.round));
    const onset = { t: frames[10]?.t ?? 0, source: 'audio' as const };
    const take = { frames, baseline: REST_BASELINE };
    const lenient = { okMin: 0.3, errorMin: 0.5, notEnoughMax: 0.1, producedMin: 0.25 };
    const strictW = { okMin: 1, errorMin: 0, notEnoughMax: 0, producedMin: 0.25 };
    const perSound = { ...model, decision: { ...lenient, bySound: { W: strictW } } };
    expect(judgeAtOnset(take, drill('en-well'), perSound, onset)).toMatchObject({ status: 'mistake', errorKind: 'wAsV' });
    const otherSound = { ...model, decision: { ...lenient, bySound: { TH: strictW } } };
    expect(judgeAtOnset(take, drill('en-well'), otherSound, onset).status).toBe('ok');
  });

  it('gives no verdict for a sound the model does not judge, but keeps the lips to compare', () => {
    const frames = makeTakeFrames(word(SHAPES.dental));
    const onset = { t: frames[10]?.t ?? 0, source: 'audio' as const };
    const take = { frames, baseline: REST_BASELINE };
    const abstaining = { ...model, decision: { okMin: 0.3, errorMin: 0.5, notEnoughMax: 0.1, producedMin: 0.25, abstain: ['TH'] } };
    const result = judgeAtOnset(take, drill('en-think'), abstaining, onset);
    expect(result).toMatchObject({ status: 'unclear', reason: 'notJudged', score: 0 });
    expect(result.keyFrameIndex).toBeGreaterThanOrEqual(10);
    // Other sounds are still judged.
    expect(judgeAtOnset({ frames: makeTakeFrames(word(SHAPES.round)), baseline: REST_BASELINE }, drill('en-well'), abstaining, onset).status).toBe('ok');
  });

  it('does not praise a silent H or a final O that only the ear can check', () => {
    const frames = makeTakeFrames(word(SHAPES.rest));
    const onset = { t: frames[10]?.t ?? 0, source: 'audio' as const };
    for (const id of ['es-hola', 'es-amigo']) {
      expect(judgeAtOnset({ frames, baseline: REST_BASELINE }, drill(id), model, onset)).toMatchObject({ status: 'unclear', reason: 'notJudged' });
    }
  });

  it('judges at a given onset even when the mic heard nothing', () => {
    const frames = makeTakeFrames(word(SHAPES.round).map((seg) => ({ ...seg, level: 0 })));
    const onset = { t: frames[10]?.t ?? 0, source: 'audio' as const };
    const result = judgeAtOnset({ frames, baseline: REST_BASELINE }, drill('en-well'), model, onset);
    expect(result.status).toBe('ok');
    expect(result.onset).toEqual(onset);
  });
});

describe('accentScore', () => {
  const result = (score: number, status: TakeResult['status'] = 'ok'): TakeResult => ({
    status,
    drillId: 'well',
    expected: 'round',
    produced: 'round',
    pExpected: 0.5,
    pError: 0,
    score,
    keyFrameIndex: 0,
    onset: null,
    window: [0, 0],
  });

  it('averages judged words and ignores unclear ones', () => {
    expect(accentScore([result(90), result(70), result(10, 'unclear')]).score).toBe(80);
  });

  it('maps scores to tiers at 85 / 65 / 40', () => {
    expect([tierFor(85), tierFor(84), tierFor(65), tierFor(64), tierFor(40), tierFor(39)]).toEqual([
      'native',
      'close',
      'close',
      'accent',
      'accent',
      'strong',
    ]);
  });

  it('scores an all-unclear run as 0', () => {
    expect(accentScore([result(50, 'unclear')])).toEqual({ score: 0, tier: 'strong', judged: 0 });
  });

  it('the test covers one word per sound', () => {
    expect(TEST_DRILLS.en.map((d) => d.sound)).toEqual(['W', 'TH', 'V']);
  });
});
