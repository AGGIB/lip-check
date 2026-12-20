import { TEST_DRILLS, type Drill } from '../../src/drills/drills';
import { STRINGS, format, type StringKey } from '../../src/i18n/strings';
import type { TakeResult } from '../../src/lips/analyzeTake';
import { accentScore, type AccentSummary } from '../../src/lips/scoring';
import { buildClipContent } from '../../src/screens/final/clipContent';
import { describeVerdict, rowLabel, type Verdict } from '../../src/screens/test/verdict';
import { clipScenes, type ClipScene } from '../../src/share/clipTimeline';
import type { ClipContent } from '../../src/share/drawClip';
import type { RecordedTake } from '../../src/tracking/takeRecorder';
import type { Lang } from './copy';
import type { Footage } from './footage';

/**
 * The staged session the video shows. The verdicts are scripted (the demo is staged, see the README), but every
 * word on screen comes from the app's own code: describeVerdict, rowLabel, accentScore and the share-clip renderer.
 *
 * The lips are real GRID frames picked to match each verdict: the "v" of "with v" for a W said as V, and the "v" of
 * "by v" for a clean V. TH gets no verdict, exactly as in the app: the shipped model does not judge it yet.
 */
interface StagedTake {
  readonly footage: string;
  readonly status: TakeResult['status'];
  readonly reason?: TakeResult['reason'];
  readonly errorKind?: TakeResult['errorKind'];
  readonly produced: TakeResult['produced'];
  readonly score: number;
  readonly window: readonly [number, number];
  readonly keyFrameIndex: number;
}

export const FOOTAGE_IDS = ['s1_srwv3a', 's1_swbv3s'] as const;
export type FootageId = (typeof FOOTAGE_IDS)[number];

const STAGED: readonly StagedTake[] = [
  { footage: 's1_srwv3a', status: 'mistake', errorKind: 'wAsV', produced: 'lipTeeth', score: 31, window: [24, 35], keyFrameIndex: 31 },
  { footage: 's1_srwv3a', status: 'unclear', reason: 'notJudged', produced: null, score: 0, window: [32, 42], keyFrameIndex: 37 },
  { footage: 's1_swbv3s', status: 'ok', produced: 'lipTeeth', score: 88, window: [26, 37], keyFrameIndex: 33 },
];

/** The friend who opens the challenge link: a clean W and a W for a V, 74 in total. */
const FRIEND: readonly Pick<StagedTake, 'status' | 'reason' | 'errorKind' | 'produced' | 'score'>[] = [
  { status: 'ok', produced: 'round', score: 92 },
  { status: 'unclear', reason: 'notJudged', produced: null, score: 0 },
  { status: 'mistake', errorKind: 'vAsW', produced: 'round', score: 55 },
];

export interface SessionWord {
  readonly drill: Drill;
  readonly result: TakeResult;
  readonly verdict: Verdict;
  readonly take: RecordedTake;
  readonly footage: Footage;
  /** Short verdict as the final screen prints it: "sounds like vell", "clean". */
  readonly row: string;
}

export interface FriendRow {
  readonly drill: Drill;
  readonly tone: 'good' | 'bad' | 'neutral';
  readonly row: string;
  readonly score: number;
}

export interface Session {
  readonly words: readonly SessionWord[];
  readonly summary: AccentSummary;
  readonly friend: { readonly rows: readonly FriendRow[]; readonly summary: AccentSummary };
  readonly clip: ClipContent;
  readonly clipScenes: readonly ClipScene[];
}

function resultFor(drill: Drill, staged: StagedTake): TakeResult {
  return {
    status: staged.status,
    drillId: drill.id,
    expected: drill.target,
    produced: staged.produced,
    pExpected: staged.status === 'ok' ? 0.97 : 0.12,
    pError: staged.status === 'ok' ? 0.01 : 0.8,
    errorKind: staged.errorKind,
    reason: staged.reason,
    score: staged.score,
    keyFrameIndex: staged.keyFrameIndex,
    onset: null,
    window: staged.window,
  };
}

const TIER_KEY = { native: 'final.tier.native', close: 'final.tier.close', accent: 'final.tier.accent', strong: 'final.tier.strong' } as const;

export function buildSession(lang: Lang, footage: ReadonlyMap<string, Footage>): Session {
  const t = (key: StringKey, vars?: Readonly<Record<string, string | number>>): string => format(STRINGS[lang][key], vars);
  const words = TEST_DRILLS.map((drill, i): SessionWord => {
    const staged = STAGED[i];
    const clip = staged ? footage.get(staged.footage) : undefined;
    if (!staged || !clip) throw new Error(`no staged take for ${drill.word}`);
    const result = resultFor(drill, staged);
    const label = rowLabel(result);
    return {
      drill,
      result,
      verdict: describeVerdict(drill, result),
      take: { frames: clip.frames, startedAt: 0 },
      footage: clip,
      row: t(label.key, label.vars),
    };
  });
  const summary = accentScore(words.map((w) => w.result));
  const clip = buildClipContent(
    TEST_DRILLS,
    words.map((w) => w.result),
    new Map(words.map((w, i) => [i, w.take])),
    summary.score,
    {
      title: t('clip.title'),
      tier: t(TIER_KEY[summary.tier]),
      outOf: t('final.outOf'),
      cta: t('clip.cta'),
      brand: t('final.shareTitle'),
      store: t('clip.store'),
      progress: TEST_DRILLS.map((_, i) => t('word.progress', { i: i + 1, n: TEST_DRILLS.length })),
    },
    (label) => t(label.key, label.vars),
  );
  const friendResults = TEST_DRILLS.map((drill, i) => {
    const staged = FRIEND[i];
    if (!staged) throw new Error(`no friend result for ${drill.word}`);
    return resultFor(drill, { ...staged, footage: '', window: [0, -1], keyFrameIndex: -1 });
  });
  const friend = {
    rows: TEST_DRILLS.map((drill, i): FriendRow => {
      const result = friendResults[i] as TakeResult;
      const label = rowLabel(result);
      const tone = result.status === 'ok' ? 'good' : result.status === 'mistake' ? 'bad' : 'neutral';
      return { drill, tone, row: t(label.key, label.vars), score: result.score };
    }),
    summary: accentScore(friendResults),
  };
  return { words, summary, friend, clip, clipScenes: clipScenes(TEST_DRILLS.length) };
}
