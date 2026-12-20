import { misheard, SUBSTITUTE, type Drill, type MistakeKind, type Sound } from '../../drills/drills';
import type { StringKey } from '../../i18n/strings';
import type { TakeResult, UnclearReason } from '../../lips/analyzeTake';
import type { ArticulationClass } from '../../lips/types';

export type VerdictTone = 'good' | 'bad' | 'neutral';

export interface Correction {
  readonly wrong: string;
  readonly fix: string;
  readonly rest: string;
}

/** Everything the result sheet says about one attempt, as copy keys — so the wording is testable without React. */
export interface Verdict {
  readonly tone: VerdictTone;
  readonly title: StringKey;
  readonly titleVars: Readonly<Record<string, string>>;
  readonly body: StringKey;
  readonly tip: StringKey | null;
  /** Lip shape to outline on the evidence still: what the AI based the verdict on. */
  readonly focus: ArticulationClass | null;
  /** Teacher's correction mark for substitutions: wrong letters struck out, right ones written above. */
  readonly correction: Correction | null;
}

export interface RowLabel {
  readonly key: StringKey;
  readonly vars: Readonly<Record<string, string>>;
}

const OK_BODY: Readonly<Record<Sound, StringKey>> = { W: 'res.ok.W', V: 'res.ok.V', TH: 'res.ok.TH' };
const NOT_ENOUGH_BODY: Readonly<Record<Sound, StringKey>> = { W: 'res.notEnough.W', V: 'res.notEnough.V', TH: 'res.notEnough.TH' };
const SOUND_TIP: Readonly<Record<Sound, StringKey>> = { W: 'res.wAsV.tip', V: 'res.vAsW.tip', TH: 'res.th.tip' };
const MISTAKE_BODY: Readonly<Record<MistakeKind, StringKey>> = {
  wAsV: 'res.wAsV.body',
  vAsW: 'res.vAsW.body',
  thAsS: 'res.thAsS.body',
  thAsF: 'res.thAsF.body',
};
const MISTAKE_TIP: Readonly<Record<MistakeKind, StringKey>> = { wAsV: 'res.wAsV.tip', vAsW: 'res.vAsW.tip', thAsS: 'res.th.tip', thAsF: 'res.th.tip' };
const UNCLEAR_BODY: Readonly<Record<UnclearReason, StringKey>> = {
  noFace: 'res.unclear.noFace',
  noSpeech: 'res.unclear.noSpeech',
  lowConfidence: 'res.unclear.lowConfidence',
  notJudged: 'res.notJudged.body',
};

function errorShape(drill: Drill, kind: MistakeKind): ArticulationClass | null {
  const shapes = Object.keys(drill.errors) as ArticulationClass[];
  return shapes.find((shape) => drill.errors[shape] === kind) ?? null;
}

function substitution(drill: Drill, kind: MistakeKind): Verdict {
  return {
    tone: 'bad',
    title: 'res.wrong.title',
    titleVars: { wrong: misheard(drill, kind) },
    body: MISTAKE_BODY[kind],
    tip: MISTAKE_TIP[kind],
    focus: errorShape(drill, kind),
    correction: {
      wrong: SUBSTITUTE[kind].toUpperCase(),
      fix: drill.word.slice(0, drill.soundLetters).toUpperCase(),
      rest: drill.word.slice(drill.soundLetters).toUpperCase(),
    },
  };
}

export function describeVerdict(drill: Drill, result: TakeResult): Verdict {
  const base = { titleVars: {}, tip: null, correction: null } as const;
  if (result.status === 'ok') {
    return { ...base, tone: 'good', title: 'res.ok.title', titleVars: { sound: drill.sound }, body: OK_BODY[drill.sound], focus: drill.target };
  }
  if (result.status === 'unclear' && result.reason === 'notJudged') {
    // Still a lesson: the learner's lips next to the target shape, and how to make the sound.
    const vars = { sound: drill.sound };
    return { ...base, tone: 'neutral', title: 'res.notJudged.title', titleVars: vars, body: 'res.notJudged.body', tip: SOUND_TIP[drill.sound], focus: null };
  }
  if (result.status === 'unclear') {
    return { ...base, tone: 'neutral', title: 'res.unclear.title', body: UNCLEAR_BODY[result.reason ?? 'lowConfidence'], focus: null };
  }
  const kind = result.errorKind ?? 'notEnough';
  if (kind === 'notEnough') {
    return { ...base, tone: 'bad', title: 'res.notEnough.title', body: NOT_ENOUGH_BODY[drill.sound], tip: SOUND_TIP[drill.sound], focus: drill.target };
  }
  return substitution(drill, kind);
}

/** One line of the final report: "clean", "sounds like V", … */
export function rowLabel(result: TakeResult | null): RowLabel {
  if (result?.reason === 'notJudged') return { key: 'final.row.notJudged', vars: {} };
  if (!result || result.status === 'unclear') return { key: 'final.row.unclear', vars: {} };
  if (result.status === 'ok') return { key: 'final.row.ok', vars: {} };
  const kind = result.errorKind ?? 'notEnough';
  if (kind === 'notEnough') return { key: 'final.row.notEnough', vars: {} };
  return { key: 'final.row.mistake', vars: { as: SUBSTITUTE[kind].toUpperCase() } };
}

/** The sound to fix first (lowest-scoring mistake), or null when every judged word was clean. */
export function weakestSound(drills: readonly Drill[], results: readonly (TakeResult | null)[]): Sound | null {
  const mistakes = drills.flatMap((drill, i) => {
    const r = results[i];
    return r && r.status === 'mistake' ? [{ sound: drill.sound, score: r.score }] : [];
  });
  const worst = mistakes.reduce<(typeof mistakes)[number] | null>((a, b) => (a === null || b.score < a.score ? b : a), null);
  return worst?.sound ?? null;
}

/** Per-sound scores of the judged words — what a challenge link carries. */
export function soundScores(drills: readonly Drill[], results: readonly (TakeResult | null)[]): Partial<Record<Sound, number>> {
  const entries = drills.flatMap((drill, i) => {
    const r = results[i];
    return r && r.status !== 'unclear' ? [[drill.sound, r.score] as const] : [];
  });
  return Object.fromEntries(entries);
}
