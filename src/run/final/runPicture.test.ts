import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STRINGS, format, type StringKey } from '../../i18n/strings';
import type { TakeResult } from '../../lips/analyzeTake';
import type { Outcome, OutcomeKind } from '../runState';
import { RUN_WORDS, type ObstacleId } from '../runWords';
import type { Run } from '../useRun';
import { cardContent, runPicture } from './runPicture';

const WORDS = RUN_WORDS.en!;
const inRussian = (key: StringKey, vars?: Readonly<Record<string, string | number>>): string => format(STRINGS.ru[key], vars);
const inEnglish = (key: StringKey, vars?: Readonly<Record<string, string | number>>): string => format(STRINGS.en[key], vars);

const outcome = (kind: OutcomeKind, score: number, errorKind?: TakeResult['errorKind']): Outcome => ({
  kind,
  result: { drillId: 'en-think', status: kind === 'fly' ? 'ok' : 'mistake', score, ...(errorKind ? { errorKind } : {}), expected: 'dental', produced: null, pExpected: 0.5, pError: 0.5, keyFrameIndex: -1, onset: null, window: [0, -1] },
});

/** A run in which every word was clean but the ones named here. */
function runWith(crashes: Readonly<Record<number, Outcome>>, outfits: readonly ObstacleId[]): Run {
  const tries = WORDS.map((_, i) => [crashes[i] ?? outcome('fly', 100)]);
  return { state: { phase: 'done', index: WORDS.length - 1, tries, misses: 0, outcome: null, combo: 0, bestCombo: 0, round: 9 }, outfits, clips: new Map() };
}
const clean = runWith({}, []);
const crashed = runWith({ 0: outcome('crash', 10, 'thAsS'), 1: outcome('crash', 0, 'wAsV') }, ['vest', 'sink']);

beforeEach(() => vi.stubGlobal('window', { location: { host: 'lip.check' } }));
afterEach(() => vi.unstubAllGlobals());

describe('what the picture of a run shows', () => {
  it('a clean run: the score, the way there, and every sound he has caught, once', () => {
    const card = cardContent(clean, 'en', WORDS, inRussian);
    expect(card).toMatchObject({ score: 100, title: STRINGS.ru['run.final.clean'], crashes: [], host: 'lip.check' });
    expect(card.sounds).toEqual([...new Set(card.sounds)]);
    expect(card.sounds.length).toBeGreaterThan(1);
  });

  it('a run with crashes: what he ran into, in that order, with the words that came out', () => {
    const card = cardContent(crashed, 'en', WORDS, inRussian);
    expect(card.score).toBe(79);
    expect(card.title).toBe(STRINGS.ru['run.final.title']);
    expect(card.crashes).toEqual([{ obstacle: 'vest', sign: 'VEST' }, { obstacle: 'sink', sign: 'SINK' }]);
  });
});

describe('the picture itself', () => {
  it('is the same one for the same run, so that the report finds it prepared', () => {
    expect(runPicture(crashed, 'en', WORDS, inRussian)).toBe(runPicture(crashed, 'en', WORDS, inRussian));
    expect(runPicture(clean, 'en', WORDS, inRussian)).not.toBe(runPicture(crashed, 'en', WORDS, inRussian));
  });

  it('is another one in another language', () => {
    expect(runPicture(crashed, 'en', WORDS, inEnglish)).not.toBe(runPicture(crashed, 'en', WORDS, inRussian));
  });
});
