import { describe, expect, it } from 'vitest';
import { createTracker, memoryStore } from './track';

describe('analytics tracker', () => {
  it('counts events into a persisted funnel', () => {
    const store = memoryStore();
    const tracker = createTracker(store, () => 1000);
    tracker.track('intro_view');
    tracker.track('start_click');
    tracker.track('start_click');
    expect(tracker.readFunnel()).toMatchObject({ intro_view: 1, start_click: 2 });
    expect(createTracker(store).readFunnel().start_click).toBe(2);
  });

  it('keeps an immutable event log with props and timestamps', () => {
    const tracker = createTracker(memoryStore(), () => 42);
    tracker.track('take_recorded', { word: 'well', status: 'mistake', score: 31 });
    const log = tracker.entries();
    expect(log).toEqual([{ event: 'take_recorded', at: 42, props: { word: 'well', status: 'mistake', score: 31 } }]);
    expect(Object.isFrozen(log)).toBe(true);
  });

  it('survives a corrupted store', () => {
    const store = memoryStore();
    store.setItem('lipcheck.funnel.v1', '{not json');
    const tracker = createTracker(store);
    tracker.track('intro_view');
    expect(tracker.readFunnel().intro_view).toBe(1);
  });

  it('survives a store that throws (private mode / quota)', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    const tracker = createTracker(broken);
    expect(() => tracker.track('intro_view')).not.toThrow();
    expect(tracker.readFunnel().intro_view).toBe(1);
  });
});
