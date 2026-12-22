import { TEST_DRILLS, type Drill, type MistakeKind } from '../../src/drills/drills';
import { ANALYSIS, judgeAtOnset, type TakeResult } from '../../src/lips/analyzeTake';
import type { SoftmaxModel } from '../../src/lips/classifier';
import type { Take } from '../../src/lips/onset';
import type { ArticulationClass } from '../../src/lips/types';
import type { AlignedWord } from '../grid/align';
import { GRID_WORDS, LABELING, type FrameLabel } from '../grid/labels';

/**
 * Decision-level evaluation: GRID speakers are native, so their words stand in for learners.
 * A word that starts with the drill's own sound should pass ("white" for "well"); a word that starts with the
 * typical substitute is what the learner's mistake looks like ("five" for "well" said as "vell").
 */
/** Mistakes the lips alone can show in the English test words; the others need the microphone. */
export type LipMistake = Extract<MistakeKind, 'wAsV' | 'vAsW' | 'thAsS' | 'thAsF'>;
export type Expectation = 'ok' | LipMistake;
export type Outcome = 'ok' | LipMistake | 'notEnough' | 'unclear';

export const OUTCOMES: readonly Outcome[] = ['ok', 'wAsV', 'vAsW', 'thAsS', 'thAsF', 'notEnough', 'unclear'];

export interface DrillCase {
  readonly drillId: string;
  readonly expect: Expectation;
  readonly word: string;
  readonly onsetMs: number;
  /**
   * In connected speech the previous word can already show a shape this drill looks for (the /ð/ of "with"
   * right before "three"). An isolated word in the app has silence there instead, so such cases are reported apart.
   */
  readonly contaminated: boolean;
}

interface CaseTemplate {
  readonly drillId: string;
  readonly expect: Expectation;
}

const CASES_BY_ONSET: Partial<Record<ArticulationClass, readonly CaseTemplate[]>> = {
  round: [
    { drillId: 'en-well', expect: 'ok' },
    { drillId: 'en-very', expect: 'vAsW' },
  ],
  lipTeeth: [
    { drillId: 'en-very', expect: 'ok' },
    { drillId: 'en-well', expect: 'wAsV' },
    { drillId: 'en-think', expect: 'thAsF' },
  ],
  dental: [{ drillId: 'en-think', expect: 'ok' }],
  spread: [{ drillId: 'en-think', expect: 'thAsS' }],
};

export function drillFor(id: string): Drill {
  const d = TEST_DRILLS.en.find((x) => x.id === id);
  if (!d) throw new Error(`no test drill "${id}"`);
  return d;
}

function watchedClasses(drill: Drill): ReadonlySet<ArticulationClass> {
  return new Set([drill.target, ...(Object.keys(drill.errors) as ArticulationClass[])]);
}

export function drillCases(words: readonly AlignedWord[], labels: readonly FrameLabel[], fps: number): DrillCase[] {
  return words.flatMap((w) => {
    const onset = GRID_WORDS[w.word]?.onset;
    const templates = onset && onset !== 'skip' ? (CASES_BY_ONSET[onset] ?? []) : [];
    return templates.map((t) => {
      const watched = watchedClasses(drillFor(t.drillId));
      const from = w.start - ANALYSIS.preMs;
      const to = w.start - LABELING.onsetPreMs;
      const contaminated = labels.some((label, i) => {
        const centre = ((i + 0.5) * 1000) / fps;
        return label !== null && centre >= from && centre < to && watched.has(label);
      });
      return { drillId: t.drillId, expect: t.expect, word: w.word, onsetMs: w.start, contaminated };
    });
  });
}

export function outcomeOf(result: TakeResult): Outcome {
  if (result.status === 'ok') return 'ok';
  if (result.status === 'unclear') return 'unclear';
  return OUTCOMES.find((o) => o === result.errorKind) ?? 'unclear';
}

/** Runs the app's own verdict logic at the aligned onset (optionally shifted, to mimic a late mic onset). */
export function runCase(take: Take, c: DrillCase, model: SoftmaxModel, shiftMs = 0): Outcome {
  return outcomeOf(judgeAtOnset(take, drillFor(c.drillId), model, { t: c.onsetMs + shiftMs, source: 'audio' }));
}

export interface CaseResult {
  readonly speaker: string;
  readonly drillId: string;
  readonly expect: Expectation;
  readonly outcome: Outcome;
}

export interface CaseGroup {
  readonly drillId: string;
  readonly expect: Expectation;
  readonly n: number;
  readonly counts: Readonly<Record<Outcome, number>>;
  /** Share of cases judged as expected. */
  readonly correct: number;
  /** Share given a confident verdict other than the expected one. "Unclear" (try again) is neither right nor wrong. */
  readonly wrong: number;
}

const EMPTY_COUNTS = Object.fromEntries(OUTCOMES.map((o) => [o, 0])) as Record<Outcome, number>;

export function summarize(results: readonly CaseResult[]): CaseGroup[] {
  const groups = new Map<string, CaseResult[]>();
  for (const r of results) {
    const key = `${r.drillId}:${r.expect}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.values()].map((rs) => {
    const first = rs[0] as CaseResult;
    const counts = rs.reduce((acc, r) => ({ ...acc, [r.outcome]: acc[r.outcome] + 1 }), EMPTY_COUNTS);
    return {
      drillId: first.drillId,
      expect: first.expect,
      n: rs.length,
      counts,
      correct: counts[first.expect] / rs.length,
      wrong: (rs.length - counts[first.expect] - counts.unclear) / rs.length,
    };
  });
}

const meanOf = (groups: readonly CaseGroup[], value: (g: CaseGroup) => number): number =>
  groups.length === 0 ? 0 : groups.reduce((s, g) => s + value(g), 0) / groups.length;

/** Mean share judged right across case groups: every drill/expectation pair counts equally. */
export const verdictScore = (groups: readonly CaseGroup[]): number => meanOf(groups, (g) => g.correct);

/** Mean share of confident verdicts that tell the learner something false. */
export const wrongScore = (groups: readonly CaseGroup[]): number => meanOf(groups, (g) => g.wrong);

/**
 * A wrong verdict costs twice what a right one earns, and "try again" costs nothing. Telling a learner who got it
 * right that they got it wrong costs trust; "try again" costs a second take. So a verdict is only worth showing when
 * it is right more than two times out of three: at exactly two, it is no better than "try again".
 */
export const WRONG_COST = 2;

/** What model selection maximises: right minus WRONG_COST × wrong, per drill/expectation pair. */
export const netVerdictScore = (groups: readonly CaseGroup[]): number =>
  meanOf(groups, (g) => g.correct - WRONG_COST * g.wrong);
