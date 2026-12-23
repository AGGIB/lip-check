import { describe, expect, test } from 'vitest';
import { drillById, type Drill } from '../drills/drills';
import type { TakeResult } from '../lips/analyzeTake';
import { captionFor, type Caption } from './caption';
import { initialRun, runReducer, type RunEvent, type RunState } from './runState';

const west = drillById('en-west') as Drill;
const heard = (status: TakeResult['status'], errorKind?: TakeResult['errorKind']): RunEvent => ({
  type: 'HEARD',
  result: { drillId: west.id, status, score: 50, ...(errorKind ? { errorKind } : {}), expected: 'round', produced: null, pExpected: 0.5, pError: 0.5, keyFrameIndex: -1, onset: null, window: [0, -1] },
});
const [ok, asV] = [heard('ok'), heard('mistake', 'wAsV')];
const play = (...events: readonly RunEvent[]): RunState => events.reduce(runReducer, initialRun(3));
const says = (...events: readonly RunEvent[]): Caption | null => captionFor(play(...events), west, 'ru');
const next: RunEvent = { type: 'SETTLED' };

describe('before the leap', () => {
  test('the very first obstacle explains the game, with the word and what to do', () => {
    expect(says()).toEqual({ key: 'run.first', vars: { word: 'WEST' }, tone: 'plain', tip: 'run.tip.W' });
  });

  test('later there is only time for what to do with the mouth', () => {
    expect(says(ok, next)).toEqual({ key: 'run.tip.W', tone: 'plain' });
    expect(says(asV, next)?.key).toBe('run.tip.W');
    expect(says(heard('unclear'), next)?.key).toBe('run.tip.W');
  });
});

describe('after the leap', () => {
  test('a crash says what came out, what that means, and how to do better', () => {
    expect(says(asV)).toEqual({ key: 'run.heardMeans', vars: { word: 'VEST', meaning: 'жилет' }, tone: 'bad', tip: 'run.tip.W' });
    expect(captionFor(play(asV), west, 'en')?.vars).toEqual({ word: 'VEST', meaning: west.heard.wAsV?.meaning?.en });
  });

  test('a mistake that makes no other word is shown as it sounds', () => {
    const think = drillById('en-think') as Drill;
    expect(captionFor(play(heard('mistake', 'thAsF')), think, 'ru')).toMatchObject({ key: 'run.heard', tone: 'bad' });
  });

  test('in Spanish a mistake that makes no word says what it sounds like, as the picture shows it', () => {
    const [hola, vaca, hoya] = ['es-hola', 'es-vaca', 'es-hoya'].map((id) => drillById(id) as Drill) as [Drill, Drill, Drill];
    expect(captionFor(play(heard('mistake', 'hAsX')), hola, 'ru')).toEqual({ key: 'run.heard.H', vars: { word: 'JOLA' }, tone: 'bad', tip: 'run.tip.H' });
    expect(captionFor(play(heard('mistake', 'bAsV')), vaca, 'ru')).toEqual({ key: 'run.heard.B', vars: { word: 'V-V-VACA' }, tone: 'bad', tip: 'run.tip.B' });
    expect(captionFor(play(heard('mistake', 'hAsX')), hoya, 'ru'), 'a real word says what it means').toMatchObject({ key: 'run.heardMeans', vars: { word: 'JOYA', meaning: 'драгоценность' } });
  });

  test('a crash without a known mistake falls back to the tip', () => {
    expect(says(heard('mistake'))).toEqual({ key: 'run.tip.W', tone: 'bad' });
  });

  test('clean words in a row are counted aloud', () => {
    expect(says(ok)).toEqual({ key: 'run.clean', tone: 'good' });
    expect(says(ok, next, ok)).toEqual({ key: 'run.combo', vars: { n: 2 }, tone: 'good' });
  });

  test('a near miss, a mumble and silence each get their own line', () => {
    expect(says(heard('mistake', 'notEnough'))).toEqual({ key: 'run.almost', tone: 'almost', tip: 'run.tip.W' });
    expect(says(heard('unclear'))?.key).toBe('run.again');
    expect(says({ type: 'REACHED' })?.key).toBe('run.late');
  });
});

test('keeps the last line when the run is over: the report grows out of that picture', () => {
  const last = runReducer(initialRun(1), ok);
  expect(captionFor(runReducer(last, next), west, 'ru')).toEqual(captionFor(last, west, 'ru'));
});
