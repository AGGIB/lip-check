import { describe, expect, it } from 'vitest';
import { EMPTY_PROGRESS, loadProgress, nextSound, recordScores, saveProgress, streak } from './progress';

function memoryStorage(initial?: string): Pick<Storage, 'getItem' | 'setItem'> {
  let value: string | null = initial ?? null;
  return { getItem: () => value, setItem: (_k, v) => void (value = v) };
}

describe('recordScores', () => {
  it('remembers the first, last and best result of each sound', () => {
    const one = recordScores(EMPTY_PROGRESS, { W: 38, TH: 90 }, '2026-12-22');
    const two = recordScores(one, { W: 81 }, '2026-12-22');
    const three = recordScores(two, { W: 60 }, '2026-12-23');
    expect(three.sounds.W).toEqual({ first: 38, last: 60, best: 81, rounds: 3 });
    expect(three.sounds.TH).toEqual({ first: 90, last: 90, best: 90, rounds: 1 });
    expect(three.days).toEqual(['2026-12-22', '2026-12-23']);
    expect(EMPTY_PROGRESS.sounds).toEqual({});
  });

  it('does not count a day on which nothing was judged', () => {
    expect(recordScores(EMPTY_PROGRESS, {}, '2026-12-22').days).toEqual([]);
  });
});

describe('streak', () => {
  it('counts days in a row up to today, or yesterday while today is still open', () => {
    const days = ['2026-12-18', '2026-12-20', '2026-12-21', '2026-12-22'];
    expect(streak(days, '2026-12-22')).toBe(3);
    expect(streak(days, '2026-12-23')).toBe(3);
    expect(streak(days, '2026-12-24')).toBe(0);
    expect(streak([], '2026-12-22')).toBe(0);
  });

  it('crosses months', () => {
    expect(streak(['2026-11-30', '2026-12-01'], '2026-12-01')).toBe(2);
  });
});

describe('storage', () => {
  it('survives a reload', () => {
    const storage = memoryStorage();
    const p = recordScores(EMPTY_PROGRESS, { B: 55 }, '2026-12-22');
    saveProgress(p, storage);
    expect(loadProgress(storage)).toEqual(p);
  });

  it.each(['not json', '{}', '{"v":1,"sounds":{"W":{"first":900}},"days":[]}', '{"v":1,"sounds":{"Q":{}},"days":["x"]}', 'null'])(
    'starts clean when the stored value is broken: %s',
    (raw) => {
      const p = loadProgress(memoryStorage(raw));
      expect(p.sounds).toEqual({});
      expect(p.days).toEqual([]);
    },
  );

  it('works without storage at all', () => {
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(loadProgress(blocked)).toEqual(EMPTY_PROGRESS);
    expect(() => saveProgress(EMPTY_PROGRESS, blocked)).not.toThrow();
  });
});

describe('nextSound', () => {
  it('offers the weakest sound of the course that is not clean yet', () => {
    const p = recordScores(EMPTY_PROGRESS, { W: 40, TH: 20, V: 95, B: 10 }, '2026-12-22');
    expect(nextSound(p, 'en')).toBe('TH');
    expect(nextSound(p, 'en', 'TH')).toBe('W');
    expect(nextSound(recordScores(EMPTY_PROGRESS, { W: 90, TH: 90, V: 95 }, '2026-12-22'), 'en')).toBeNull();
  });
});
