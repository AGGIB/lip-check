import { PRACTICE, TEST_DRILLS, type Course, type Drill, type ErrorKind } from '../../src/drills/drills';
import { STRINGS, format, type StringKey } from '../../src/i18n/strings';
import type { TakeResult } from '../../src/lips/analyzeTake';
import { accentScore } from '../../src/lips/scoring';
import { buildClipContent } from '../../src/screens/final/clipContent';
import { describeVerdict, personaFor, weakestSound, type Verdict } from '../../src/screens/test/verdict';
import { cardPrint, cardWords, type CardContent } from '../../src/share/cardContent';
import { clipScenes, type ClipScene } from '../../src/share/clipTimeline';
import type { ClipContent } from '../../src/share/drawClip';
import type { RecordedTake } from '../../src/tracking/takeRecorder';
import type { Lang } from './copy';
import type { Footage } from './footage';
import type { Voice } from './voice';

/**
 * The staged session the video shows. The verdicts are scripted (the demo is staged, see the README), but every word on
 * screen comes from the app's own code: describeVerdict, personaFor, the card and the share-clip renderers.
 *
 * The lips are real GRID frames picked to match each verdict: the "v" of "with v" for a W said as V, the "th" of "three"
 * for TH, the "v" of "by v" for a clean V, the "w" of "white" for a clean W, the "oo" of "soon" for a round O.
 */
export const FOOTAGE_IDS = ['s1_srwv3a', 's1_swbv3s', 's1_pwwy3s'] as const;
type FootageId = (typeof FOOTAGE_IDS)[number];

interface StagedTake {
  readonly footage: FootageId;
  readonly key: number;
  readonly score: number;
  /** Missing = said right. */
  readonly errorKind?: ErrorKind;
}

const V_FOR_W: StagedTake = { footage: 's1_srwv3a', key: 31, score: 24, errorKind: 'wAsV' };

/** The learner: VELL, SINK, a clean VERY. */
const LEARNER: readonly StagedTake[] = [
  V_FOR_W,
  { footage: 's1_srwv3a', key: 36, score: 38, errorKind: 'thAsS' },
  { footage: 's1_swbv3s', key: 33, score: 88 },
];

/** The friend who opens the challenge: a clean W, a near miss on TH, a clean V. */
const FRIEND: readonly StagedTake[] = [
  { footage: 's1_pwwy3s', key: 23, score: 92 },
  { footage: 's1_pwwy3s', key: 37, score: 58, errorKind: 'notEnough' },
  { footage: 's1_swbv3s', key: 33, score: 84 },
];

/** The same learner in Spanish: a clean VINO, JOLA, AMIGA. */
const SPANISH: readonly StagedTake[] = [
  { footage: 's1_swbv3s', key: 28, score: 90 },
  { footage: 's1_pwwy3s', key: 46, score: 31, errorKind: 'hAsX' },
  { footage: 's1_srwv3a', key: 44, score: 36, errorKind: 'oAsA' },
];

/** Five words of W after the check: it comes back word by word. */
const ROUND: readonly StagedTake[] = [
  { footage: 's1_pwwy3s', key: 22, score: 52, errorKind: 'notEnough' },
  { footage: 's1_pwwy3s', key: 22, score: 64, errorKind: 'notEnough' },
  { footage: 's1_pwwy3s', key: 23, score: 84 },
  { footage: 's1_pwwy3s', key: 23, score: 91 },
  { footage: 's1_pwwy3s', key: 23, score: 95 },
];

/** Frames around the judged moment that the share clip replays. */
const WINDOW = { before: 7, after: 4 } as const;
/** Where the product lives; the page that renders the video runs on localhost. */
const HOST = 'lip-check.vercel.app';

export interface SessionWord {
  readonly drill: Drill;
  readonly result: TakeResult;
  readonly verdict: Verdict;
  readonly take: RecordedTake;
  readonly footage: Footage;
}

export interface Round {
  readonly words: readonly SessionWord[];
  readonly card: CardContent;
}

export interface Session {
  readonly voice: Voice;
  readonly footage: ReadonlyMap<string, Footage>;
  readonly learner: Round;
  readonly friend: Round;
  readonly spanish: Round;
  readonly practice: Round;
  readonly clip: ClipContent;
  readonly clipScenes: readonly ClipScene[];
}

function resultFor(drill: Drill, { key, score, errorKind }: StagedTake): TakeResult {
  const ok = errorKind === undefined;
  return {
    status: ok ? 'ok' : 'mistake',
    drillId: drill.id,
    expected: drill.target,
    produced: ok ? drill.target : null,
    pExpected: ok ? 0.97 : 0.12,
    pError: ok ? 0.03 : 0.88,
    ...(ok ? {} : { errorKind }),
    score,
    keyFrameIndex: key,
    onset: null,
    window: [key - WINDOW.before, key + WINDOW.after],
  };
}

const averageScore = (staged: readonly StagedTake[]): number => Math.round(staged.reduce((sum, s) => sum + s.score, 0) / staged.length);

export function buildSession(lang: Lang, footage: ReadonlyMap<string, Footage>, voice: Voice): Session {
  const t = (key: StringKey, vars?: Readonly<Record<string, string | number>>): string => format(STRINGS[lang][key], vars);

  const judge = (drills: readonly Drill[], staged: readonly StagedTake[]): readonly SessionWord[] =>
    drills.map((drill, i) => {
      const take = staged[i];
      const clip = take ? footage.get(take.footage) : undefined;
      if (!take || !clip) throw new Error(`no staged take for ${drill.word}`);
      const result = resultFor(drill, take);
      return { drill, result, verdict: describeVerdict(drill, result), take: { frames: clip.frames, startedAt: 0, audio: voice.audio }, footage: clip };
    });
  const takesOf = (words: readonly SessionWord[]): ReadonlyMap<number, RecordedTake> => new Map(words.map((w, i) => [i, w.take]));

  const check = (course: Course, staged: readonly StagedTake[]): Round => {
    const drills = TEST_DRILLS[course];
    const words = judge(drills, staged);
    const results = words.map((w) => w.result);
    const persona = personaFor(course, drills, results);
    const weak = drills.findIndex((d) => d.sound === weakestSound(drills, results));
    return {
      words,
      card: {
        course,
        score: accentScore(results).score,
        before: null,
        headline: t(persona.name),
        quote: persona.quote,
        words: cardWords(drills, results),
        print: cardPrint(drills, results, takesOf(words), weak),
        brand: t('clip.brand'),
        courseName: t(`course.${course}`),
        host: HOST,
      },
    };
  };

  const practice = (): Round => {
    const drills = PRACTICE.W;
    const words = judge(drills, ROUND);
    const results = words.map((w) => w.result);
    return {
      words,
      card: {
        course: 'en',
        score: averageScore(ROUND),
        before: V_FOR_W.score,
        headline: t('done.title.up'),
        quote: '',
        words: cardWords(drills, results),
        print: cardPrint(drills, results, takesOf(words), drills.length - 1),
        brand: t('clip.brand'),
        courseName: `${t('course.en')}, W`,
        host: HOST,
      },
    };
  };

  const learner = check('en', LEARNER);
  const labels = { title: t('clip.title'), cta: t('clip.cta'), store: t('clip.store') };
  const clip = buildClipContent(TEST_DRILLS.en, learner.words.map((w) => w.result), takesOf(learner.words), learner.card, labels, (label) => t(label.key, label.vars));
  return {
    voice,
    footage,
    learner,
    friend: check('en', FRIEND),
    spanish: check('es', SPANISH),
    practice: practice(),
    clip,
    clipScenes: clipScenes(TEST_DRILLS.en.length),
  };
}
