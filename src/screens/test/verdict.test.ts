import { describe, expect, it } from 'vitest';
import { drillById, TEST_DRILLS, type Drill } from '../../drills/drills';
import type { TakeResult } from '../../lips/analyzeTake';
import { describeVerdict, rowLabel, soundScores, weakestSound } from './verdict';

const get = (id: string): Drill => {
  const drill = drillById(id);
  if (!drill) throw new Error(`missing drill ${id}`);
  return drill;
};

function result(overrides: Partial<TakeResult>): TakeResult {
  return {
    status: 'ok',
    drillId: 'well',
    expected: 'round',
    produced: 'round',
    pExpected: 0.8,
    pError: 0.1,
    score: 84,
    keyFrameIndex: 3,
    onset: { t: 100, source: 'audio' },
    window: [0, 10],
    ...overrides,
  };
}

describe('describeVerdict', () => {
  it('says plainly when a sound is not scored yet, and still teaches it', () => {
    const verdict = describeVerdict(get('think'), result({ status: 'unclear', drillId: 'think', expected: 'dental', reason: 'notJudged', score: 0 }));
    expect(verdict).toMatchObject({ tone: 'neutral', title: 'res.notJudged.title', titleVars: { sound: 'TH' }, body: 'res.notJudged.body', tip: 'res.th.tip' });
    expect(rowLabel(result({ status: 'unclear', reason: 'notJudged' }))).toEqual({ key: 'final.row.notJudged', vars: {} });
  });

  it('praises a clean sound and highlights the target lip shape', () => {
    expect(describeVerdict(get('well'), result({}))).toEqual({
      tone: 'good',
      title: 'res.ok.title',
      titleVars: { sound: 'W' },
      body: 'res.ok.W',
      tip: null,
      focus: 'round',
      correction: null,
    });
  });

  it('spells a substitution out with the teacher correction mark', () => {
    const verdict = describeVerdict(get('well'), result({ status: 'mistake', errorKind: 'wAsV', produced: 'lipTeeth', score: 30 }));
    expect(verdict).toMatchObject({ tone: 'bad', title: 'res.wrong.title', titleVars: { wrong: 'vell' }, body: 'res.wAsV.body', tip: 'res.wAsV.tip' });
    expect(verdict.focus).toBe('lipTeeth');
    expect(verdict.correction).toEqual({ wrong: 'V', fix: 'W', rest: 'ELL' });
  });

  it('marks the shape that caused the mistake even when another shape dominated', () => {
    const verdict = describeVerdict(get('think'), result({ status: 'mistake', errorKind: 'thAsS', expected: 'dental', produced: 'closed' }));
    expect(verdict.focus).toBe('spread');
    expect(verdict.correction).toEqual({ wrong: 'S', fix: 'TH', rest: 'INK' });
    expect(verdict.tip).toBe('res.th.tip');
  });

  it('asks for more lip movement when the target shape barely showed', () => {
    const verdict = describeVerdict(get('very'), result({ status: 'mistake', errorKind: 'notEnough', expected: 'lipTeeth' }));
    expect(verdict).toMatchObject({ tone: 'bad', title: 'res.notEnough.title', body: 'res.notEnough.V', tip: 'res.vAsW.tip', focus: 'lipTeeth', correction: null });
  });

  it('explains why an attempt could not be judged', () => {
    const verdict = describeVerdict(get('well'), result({ status: 'unclear', reason: 'noFace', score: 0, keyFrameIndex: -1 }));
    expect(verdict).toMatchObject({ tone: 'neutral', title: 'res.unclear.title', body: 'res.unclear.noFace', tip: null, focus: null });
  });
});

describe('rowLabel', () => {
  it('summarises each word for the final report', () => {
    expect(rowLabel(result({}))).toEqual({ key: 'final.row.ok', vars: {} });
    expect(rowLabel(result({ status: 'mistake', errorKind: 'vAsW' }))).toEqual({ key: 'final.row.mistake', vars: { as: 'W' } });
    expect(rowLabel(result({ status: 'mistake', errorKind: 'notEnough' }))).toEqual({ key: 'final.row.notEnough', vars: {} });
    expect(rowLabel(result({ status: 'unclear', reason: 'noSpeech' }))).toEqual({ key: 'final.row.unclear', vars: {} });
    expect(rowLabel(null)).toEqual({ key: 'final.row.unclear', vars: {} });
  });
});

describe('weakestSound', () => {
  it('picks the sound with the lowest score among mistakes', () => {
    const results = [
      result({ score: 90 }),
      result({ status: 'mistake', errorKind: 'thAsS', score: 25 }),
      result({ status: 'mistake', errorKind: 'vAsW', score: 40 }),
    ];
    expect(weakestSound(TEST_DRILLS, results)).toBe('TH');
  });

  it('is null when every judged word was clean', () => {
    expect(weakestSound(TEST_DRILLS, [result({}), null, result({ status: 'unclear', score: 0 })])).toBeNull();
  });
});

describe('soundScores', () => {
  it('keeps the score of every judged word, by sound', () => {
    const results = [result({ score: 90 }), result({ status: 'unclear', score: 0 }), result({ status: 'mistake', errorKind: 'vAsW', score: 40 })];
    expect(soundScores(TEST_DRILLS, results)).toEqual({ W: 90, V: 40 });
  });
});
