import { describe, expect, it } from 'vitest';
import type { TakeResult } from '../lips/analyzeTake';
import { flowReducer, initialFlow, type FlowAction, type FlowState } from './flowReducer';

const result = (status: TakeResult['status'], drillId = 'well'): TakeResult => ({
  status,
  drillId,
  expected: 'round',
  produced: 'round',
  pExpected: 0.9,
  pError: 0,
  score: status === 'ok' ? 90 : 30,
  keyFrameIndex: 3,
  onset: { t: 100, source: 'audio' },
  window: [0, 10],
});

function run(actions: readonly FlowAction[], from: FlowState = initialFlow(3)): FlowState {
  return actions.reduce(flowReducer, from);
}

describe('flowReducer', () => {
  it('walks permission → calibration → first word', () => {
    expect(run([]).phase).toBe('permission');
    expect(run([{ type: 'CAMERA_READY' }]).phase).toBe('calibrating');
    expect(run([{ type: 'CAMERA_READY' }, { type: 'CALIBRATED' }])).toMatchObject({ phase: 'word', wordIndex: 0 });
  });

  it('keeps the camera error on the permission screen and clears it on retry', () => {
    const failed = run([{ type: 'CAMERA_FAILED', error: 'denied' }]);
    expect(failed).toMatchObject({ phase: 'permission', cameraError: 'denied' });
    expect(run([{ type: 'CAMERA_READY' }], failed).cameraError).toBeNull();
  });

  it('stores the take, allows retries and counts attempts', () => {
    const afterTake = run([{ type: 'CAMERA_READY' }, { type: 'CALIBRATED' }, { type: 'TAKE_DONE', result: result('mistake') }]);
    expect(afterTake.phase).toBe('result');
    expect(afterTake.results[0]?.status).toBe('mistake');
    const retried = run([{ type: 'RETRY' }, { type: 'TAKE_DONE', result: result('ok') }], afterTake);
    expect(retried.results[0]?.status).toBe('ok');
    expect(retried.attempts[0]).toBe(2);
  });

  it('moves through every word and ends on the final report', () => {
    const word = [{ type: 'TAKE_DONE', result: result('ok') }, { type: 'NEXT' }] as const;
    const s = run([{ type: 'CAMERA_READY' }, { type: 'CALIBRATED' }, ...word, ...word]);
    expect(s).toMatchObject({ phase: 'word', wordIndex: 2 });
    expect(run(word, s).phase).toBe('final');
  });

  it('ignores actions that do not belong to the current phase', () => {
    const s = initialFlow(3);
    expect(flowReducer(s, { type: 'TAKE_DONE', result: result('ok') })).toBe(s);
    expect(flowReducer(s, { type: 'NEXT' })).toBe(s);
    expect(flowReducer(s, { type: 'CALIBRATED' })).toBe(s);
  });

  it('restarts from calibration and forgets results', () => {
    const done = run([{ type: 'CAMERA_READY' }, { type: 'CALIBRATED' }, { type: 'TAKE_DONE', result: result('ok') }]);
    const restarted = flowReducer(done, { type: 'RESTART' });
    expect(restarted).toMatchObject({ phase: 'calibrating', wordIndex: 0 });
    expect(restarted.results.every((r) => r === null)).toBe(true);
  });

  it('recalibrates without losing progress', () => {
    const s = run([{ type: 'CAMERA_READY' }, { type: 'CALIBRATED' }, { type: 'TAKE_DONE', result: result('ok') }, { type: 'NEXT' }]);
    const r = run([{ type: 'RECALIBRATE' }, { type: 'CALIBRATED' }], s);
    expect(r).toMatchObject({ phase: 'word', wordIndex: 1 });
    expect(r.results[0]?.status).toBe('ok');
  });

  it('never mutates the previous state', () => {
    const s = initialFlow(3);
    const frozen = Object.freeze({ ...s, results: Object.freeze([...s.results]), attempts: Object.freeze([...s.attempts]) });
    expect(() => run([{ type: 'CAMERA_READY' }, { type: 'CALIBRATED' }, { type: 'TAKE_DONE', result: result('ok') }], frozen)).not.toThrow();
  });
});
