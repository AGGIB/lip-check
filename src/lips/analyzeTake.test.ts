import { describe, expect, it } from 'vitest';
import { drillById, TEST_DRILLS, type Drill } from '../drills/drills';
import { analyzeTake } from './analyzeTake';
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
    const r = analyze('well', word(SHAPES.round));
    expect(r.status).toBe('ok');
    expect(r.produced).toBe('round');
    expect(r.score).toBeGreaterThanOrEqual(70);
  });

  it('catches the Russian "vell": lower lip on the teeth instead of rounding', () => {
    const r = analyze('well', word(SHAPES.lipTeeth));
    expect(r.status).toBe('mistake');
    expect(r.errorKind).toBe('wAsV');
    expect(r.score).toBeLessThan(50);
    expect(r.keyFrameIndex).toBeGreaterThanOrEqual(10);
    expect(r.keyFrameIndex).toBeLessThan(15);
  });

  it('catches the over-corrected "wery"', () => {
    expect(analyze('very', word(SHAPES.round)).errorKind).toBe('vAsW');
    expect(analyze('very', word(SHAPES.lipTeeth)).status).toBe('ok');
  });

  it('tells "think" from "sink" and "fink"', () => {
    expect(analyze('think', word(SHAPES.dental)).status).toBe('ok');
    expect(analyze('think', word(SHAPES.spread)).errorKind).toBe('thAsS');
    expect(analyze('think', word(SHAPES.lipTeeth)).errorKind).toBe('thAsF');
  });

  it('flags a W with no lip movement as "notEnough"', () => {
    const r = analyze('well', word(SHAPES.rest));
    expect(r.status).toBe('mistake');
    expect(r.errorKind).toBe('notEnough');
  });

  it('refuses to judge when the face is lost around the sound', () => {
    const r = analyze('well', [
      { frames: 10, ...SHAPES.rest },
      { frames: 10, noFace: true, level: SPEECH },
      { frames: 6, ...SHAPES.rest },
    ]);
    expect(r).toMatchObject({ status: 'unclear', reason: 'noFace', keyFrameIndex: -1 });
  });

  it('refuses to judge silence with still lips', () => {
    expect(analyze('well', [{ frames: 30, ...SHAPES.rest, level: 0 }])).toMatchObject({ status: 'unclear', reason: 'noSpeech' });
  });

  it('keeps the window inside the take', () => {
    const r = analyze('well', word(SHAPES.round));
    expect(r.window[0]).toBeGreaterThanOrEqual(0);
    expect(r.window[1]).toBeLessThan(33);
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
    expect(TEST_DRILLS.map((d) => d.sound)).toEqual(['W', 'TH', 'V']);
  });
});
