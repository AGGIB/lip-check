import { describe, expect, test } from 'vitest';
import type { TakeResult } from '../lips/analyzeTake';
import { approachMs, initialRun, pointsSoFar, runReducer, runResults, runScore, type RunEvent, type RunState } from './runState';

const result = (status: TakeResult['status'], score: number, errorKind?: TakeResult['errorKind']): TakeResult => ({
  drillId: 'en-think',
  status,
  score,
  ...(errorKind ? { errorKind } : {}),
  expected: 'dental',
  produced: null,
  pExpected: score / 100,
  pError: 1 - score / 100,
  keyFrameIndex: -1,
  onset: null,
  window: [0, -1],
});
const good = result('ok', 90);
const wrong = result('mistake', 30, 'thAsS');
const almost = result('mistake', 56, 'notEnough');
const unclear = result('unclear', 0);

const play = (events: readonly RunEvent[], words = 3): RunState => events.reduce(runReducer, initialRun(words));
const say = (r: TakeResult): readonly RunEvent[] => [{ type: 'VOICE' }, { type: 'HEARD', result: r }, { type: 'SETTLED' }];
const silence: readonly RunEvent[] = [{ type: 'REACHED' }, { type: 'SETTLED' }];

describe('one obstacle', () => {
  test('the voice lifts the cat before anybody knows whether it was right', () => {
    const run = play([{ type: 'VOICE' }]);
    expect(run.phase).toBe('air');
    expect(run.outcome).toBeNull();
  });

  test.each([
    [good, 'fly'],
    [almost, 'clip'],
    [wrong, 'crash'],
    [unclear, 'again'],
  ] as const)('the verdict decides how the leap ends', (heard, outcome) => {
    const run = play([{ type: 'VOICE' }, { type: 'HEARD', result: heard }]);
    expect(run.phase).toBe('outcome');
    expect(run.outcome?.kind).toBe(outcome);
  });

  test('a clean word goes on to the next obstacle', () => {
    const run = play(say(good));
    expect([run.phase, run.index, run.combo]).toEqual(['approach', 1, 1]);
  });

  test('a crash gives exactly one second try', () => {
    const once = play(say(wrong));
    expect([once.phase, once.index]).toEqual(['approach', 0]);
    expect(play([...say(wrong), ...say(wrong)]).index).toBe(1);
  });

  test('an unclear word costs nothing, but three of them move on', () => {
    const run = play([...say(unclear), ...say(unclear)]);
    expect([run.index, run.tries[0]]).toEqual([0, []]);
    expect(play([...say(unclear), ...say(unclear), ...say(unclear)]).index).toBe(1);
  });

  test('silence runs into the obstacle, twice at most', () => {
    expect(play([{ type: 'REACHED' }]).outcome?.kind).toBe('late');
    expect(play(silence).index).toBe(0);
    expect(play([...silence, ...silence]).index).toBe(1);
  });

  test('late events of a finished moment change nothing', () => {
    const landed = play([{ type: 'VOICE' }, { type: 'HEARD', result: good }]);
    expect(runReducer(landed, { type: 'REACHED' })).toBe(landed);
    expect(runReducer(landed, { type: 'VOICE' })).toBe(landed);
    const waiting = initialRun(3);
    expect(runReducer(waiting, { type: 'SETTLED' })).toBe(waiting);
    const flying = play([{ type: 'VOICE' }]);
    expect(runReducer(flying, { type: 'REACHED' })).toBe(flying);
  });

  test('every approach is a new round, also when the page comes back from the background', () => {
    const start = initialRun(3);
    expect(runReducer(start, { type: 'RESUME' }).round).toBe(start.round + 1);
    expect(play(say(wrong)).round).toBe(start.round + 1);
    expect(play([{ type: 'VOICE' }, { type: 'RESUME' }]).phase).toBe('approach');
  });
});

describe('the whole run', () => {
  test('ends after the last obstacle', () => {
    expect(play([...say(good), ...say(good), ...say(good)]).phase).toBe('done');
  });

  test('leaves the stage as it was after the last word, for the report grows out of that picture', () => {
    expect(play([...say(good), ...say(good), ...say(almost)]).outcome).toEqual({ kind: 'clip', result: almost });
  });

  test('counts clean words in a row', () => {
    const run = play([...say(good), ...say(good), ...say(wrong), ...say(good)]);
    expect([run.combo, run.bestCombo]).toEqual([1, 2]);
    expect(play([...say(good), ...say(almost)]).combo).toBe(1);
  });

  test('a word scores the mean of its tries, silence nothing, an unclear word does not count', () => {
    const run = play([...say(wrong), ...say(good), ...silence, ...say(good), ...silence, ...silence]);
    expect(run.phase).toBe('done');
    expect(runScore(run)).toBe(50); // (60 + 90 + 0) / 3
    expect(runScore(play([...say(good), ...say(unclear), ...say(unclear), ...say(unclear)]))).toBe(90);
    expect(runScore(initialRun(3))).toBeNull();
  });

  test('reports the first try of each word with the score of the word', () => {
    const run = play([...say(wrong), ...say(good), ...say(good), ...silence, ...silence]);
    const [first, second, third] = runResults(run);
    expect([first?.status, first?.errorKind, first?.score]).toEqual(['mistake', 'thAsS', 60]);
    expect(second?.status).toBe('ok');
    expect(third).toBeNull();
  });
});

describe('points', () => {
  test('climb word by word to the final score', () => {
    const [one, two, three] = [say(good), say(wrong), say(wrong)];
    expect([play(one), play([...one, ...two, ...three]), play([...one, ...two, ...three, ...one])].map(pointsSoFar)).toEqual([30, 40, 70]);
    const done = play([...one, ...two, ...three, ...one]);
    expect(pointsSoFar(done)).toBe(runScore(done));
  });

  test('leave out a word that was never understood, like the final score', () => {
    const skipped = [...say(unclear), ...say(unclear), ...say(unclear)];
    expect(pointsSoFar(play(skipped))).toBe(0);
    const done = play([...say(good), ...skipped, ...say(good)]);
    expect(done.phase).toBe('done');
    expect([pointsSoFar(done), runScore(done)]).toEqual([90, 90]);
  });
});

describe('pace', () => {
  test('the first obstacle waits, the following ones come faster and faster', () => {
    expect(approachMs(0, 0, 9)).toBeNull();
    expect(approachMs(0, 1, 9)).toBeGreaterThan(4000);
    const times = [1, 4, 8].map((i) => approachMs(i, 0, 9)!);
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(times[2]).toBeGreaterThanOrEqual(2800);
  });
});
