import { describe, expect, it } from 'vitest';
import { drillById, PRACTICE, TEST_DRILLS, type Drill, type MistakeKind } from '../../drills/drills';
import { STRINGS } from '../../i18n/strings';
import type { TakeResult } from '../../lips/analyzeTake';
import { describeVerdict, personaFor, rowLabel, soundScores, soundToTrain, weakestSound } from './verdict';

const get = (id: string): Drill => {
  const d = drillById(id);
  if (!d) throw new Error(`no drill ${id}`);
  return d;
};

const result = (over: Partial<TakeResult>): TakeResult => ({
  status: 'ok', drillId: 'en-well', expected: 'round', produced: 'round', pExpected: 0.9, pError: 0.1,
  score: 90, keyFrameIndex: 3, onset: null, window: [0, 6], ...over,
});

const mistake = (errorKind: TakeResult['errorKind'], score = 25): TakeResult => result({ status: 'mistake', score, ...(errorKind ? { errorKind } : {}) });

describe('describeVerdict', () => {
  it('shows what a native hears and what that word means', () => {
    const v = describeVerdict(get('en-think'), mistake('thAsS'));
    expect(v).toMatchObject({ tone: 'bad', title: 'res.heard', body: 'res.thAsS', tip: 'res.tip.TH', focus: 'spread' });
    expect(v.correction).toEqual({ before: '', wrong: 'S', fix: 'TH', rest: 'INK' });
    expect(v.means).toMatchObject({ word: 'sink', meaning: { ru: 'тонуть' } });
  });

  it('claims no meaning when the misheard word is not a real one', () => {
    expect(describeVerdict(get('en-well'), mistake('wAsV')).means).toBeNull();
  });

  it('marks the end of a Spanish word, writes B over V and nothing over H', () => {
    expect(describeVerdict(get('es-amigo'), mistake('oAsA')).correction).toEqual({ before: 'AMIG', wrong: 'A', fix: 'O', rest: '' });
    expect(describeVerdict(get('es-vino'), mistake('bAsV')).correction).toEqual({ before: '', wrong: 'V', fix: 'B', rest: 'INO' });
    expect(describeVerdict(get('es-hola'), mistake('hAsX')).correction).toEqual({ before: '', wrong: 'J', fix: '', rest: 'OLA' });
  });

  it('separates "almost" from a mistake', () => {
    expect(describeVerdict(get('en-very'), mistake('notEnough', 55))).toMatchObject({ tone: 'almost', title: 'res.almost.title', body: 'res.almost.V', correction: null });
  });

  it('praises a clean word and says why it was clean', () => {
    expect(describeVerdict(get('en-well'), result({}))).toMatchObject({ tone: 'good', body: 'res.ok.W', focus: 'round', tip: null });
  });

  it('does not praise lips that did not show the shape', () => {
    expect(describeVerdict(get('es-vino'), result({ lipsShowIt: false }))).toMatchObject({ tone: 'good', body: 'res.ok.byEar', bodyVars: { sound: 'V' } });
  });

  it('tells the learner what to do when nothing could be judged', () => {
    const v = describeVerdict(get('es-hola'), result({ status: 'unclear', reason: 'otherWord', score: 0 }));
    expect(v).toMatchObject({ tone: 'neutral', body: 'res.unclear.otherWord', bodyVars: { word: 'hola' } });
  });

  it('has text in every language for every verdict any word can get', () => {
    for (const drill of Object.values(PRACTICE).flat()) {
      const kinds = [...(Object.keys(drill.heard) as MistakeKind[]), 'notEnough' as const];
      const verdicts = [describeVerdict(drill, result({})), ...kinds.map((k) => describeVerdict(drill, mistake(k)))];
      for (const v of verdicts) for (const key of [v.title, v.body, ...(v.tip ? [v.tip] : [])]) for (const table of Object.values(STRINGS)) expect(table[key], key).toBeTruthy();
    }
  });
});

describe('final report', () => {
  const drills = TEST_DRILLS.en;

  it('labels each row', () => {
    expect(rowLabel(get('en-think'), mistake('thAsS'))).toEqual({ key: 'final.row.mistake', vars: { as: 'sink' } });
    expect(rowLabel(get('en-think'), mistake('notEnough')).key).toBe('final.row.notEnough');
    expect(rowLabel(get('en-think'), null).key).toBe('final.row.unclear');
    expect(rowLabel(get('en-think'), result({})).key).toBe('final.row.ok');
  });

  it('finds the sound to fix first', () => {
    expect(weakestSound(drills, [mistake('wAsV', 30), mistake('thAsS', 14), result({})])).toBe('TH');
    expect(weakestSound(drills, [result({}), null, result({ status: 'unclear', score: 0 })])).toBeNull();
  });

  it('averages the words of a practice round and leaves out unclear ones', () => {
    const results = [result({ score: 80 }), result({ score: 60 }), null, result({ status: 'unclear', score: 0 }), null];
    expect(soundScores(PRACTICE.W, results)).toEqual({ W: 70 });
    expect(soundScores(drills, [result({ score: 90 }), null, mistake('vAsW', 40)])).toEqual({ W: 90, V: 40 });
  });

  it('always has a sound to train: weakest, else not judged, else the lowest score', () => {
    expect(soundToTrain(drills, [result({}), mistake('thAsS', 14), null])).toBe('TH');
    expect(soundToTrain(drills, [result({}), result({}), result({ status: 'unclear', score: 0 })])).toBe('V');
    expect(soundToTrain(drills, [result({ score: 95 }), result({ score: 80 }), result({ score: 90 })])).toBe('TH');
  });

  it('does not call anyone a native speaker until every word was judged', () => {
    expect(personaFor('es', TEST_DRILLS.es, [null, result({}), null]).name).toBe('persona.almost');
  });

  it('names a character after the most telling mistake', () => {
    expect(personaFor('en', drills, [mistake('wAsV', 20), result({}), result({})])).toMatchObject({ name: 'persona.W' });
    expect(personaFor('en', drills, [mistake('notEnough', 55), result({}), result({})]).name).toBe('persona.almost');
    expect(personaFor('en', drills, [result({}), result({}), result({})]).name).toBe('persona.clean.en');
    expect(personaFor('es', TEST_DRILLS.es, [result({}), result({}), mistake('oAsA', 20)])).toEqual({ name: 'persona.O', quote: 'Soy tu amiga' });
  });
});
