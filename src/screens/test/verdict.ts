import { misheard, SOUND_LABEL, SUBSTITUTE, wordParts, type Course, type Drill, type Meaning, type MistakeKind, type Sound } from '../../drills/drills';
import type { StringKey } from '../../i18n/strings';
import type { TakeResult, UnclearReason } from '../../lips/analyzeTake';
import type { ArticulationClass } from '../../lips/types';

export type VerdictTone = 'good' | 'almost' | 'bad' | 'neutral';

/** Teacher's correction mark: the wrong letters struck out, the right ones written above. */
export interface Correction {
  readonly before: string;
  readonly wrong: string;
  /** Empty when the letter should simply not sound (Spanish H). */
  readonly fix: string;
  readonly rest: string;
}

/** Everything the result sheet says about one attempt, as copy keys — so the wording is testable without React. */
export interface Verdict {
  readonly tone: VerdictTone;
  readonly title: StringKey;
  readonly body: StringKey;
  readonly bodyVars: Readonly<Record<string, string>>;
  readonly tip: StringKey | null;
  /** Lip shape to outline on the evidence still: what the verdict is about. */
  readonly focus: ArticulationClass | null;
  readonly correction: Correction | null;
  /** Set when the mistake turned the word into another real word. */
  readonly means: { readonly word: string; readonly meaning: Meaning } | null;
}

export interface RowLabel {
  readonly key: StringKey;
  readonly vars: Readonly<Record<string, string>>;
}

const UNCLEAR_BODY: Readonly<Record<UnclearReason, StringKey>> = {
  noFace: 'res.unclear.noFace',
  noSpeech: 'res.unclear.noSpeech',
  otherWord: 'res.unclear.otherWord',
  lowConfidence: 'res.unclear.lowConfidence',
  notJudged: 'res.unclear.notJudged',
  notLoaded: 'res.unclear.notLoaded',
};

/** What to write above the struck letter. Spanish V is said like B, and H is not said at all. */
function fixFor(drill: Drill): string {
  if (drill.sound === 'H') return '';
  return drill.sound === 'B' ? 'B' : wordParts(drill).sound.toUpperCase();
}

function correctionFor(drill: Drill, kind: MistakeKind): Correction {
  const { before, after } = wordParts(drill);
  return { before: before.toUpperCase(), wrong: SUBSTITUTE[kind].toUpperCase(), fix: fixFor(drill), rest: after.toUpperCase() };
}

function errorShape(drill: Drill, kind: MistakeKind): ArticulationClass | null {
  return (Object.keys(drill.errors) as ArticulationClass[]).find((shape) => drill.errors[shape] === kind) ?? null;
}

export function describeVerdict(drill: Drill, result: TakeResult): Verdict {
  const base = { bodyVars: {}, tip: null, correction: null, means: null } as const;
  const { sound } = drill;
  const focus = drill.target === 'other' ? null : drill.target;
  if (result.status === 'ok') {
    const byEar = result.lipsShowIt === false;
    return { ...base, tone: 'good', title: 'res.ok.title', body: byEar ? 'res.ok.byEar' : `res.ok.${sound}`, bodyVars: byEar ? { sound: SOUND_LABEL[sound] } : {}, focus };
  }
  if (result.status === 'unclear') {
    return { ...base, tone: 'neutral', title: 'res.unclear.title', body: UNCLEAR_BODY[result.reason ?? 'lowConfidence'], bodyVars: { word: drill.word }, focus: null };
  }
  const kind = result.errorKind ?? 'notEnough';
  if (kind === 'notEnough') return { ...base, tone: 'almost', title: 'res.almost.title', body: `res.almost.${sound}`, tip: `res.tip.${sound}`, focus };
  const { word, meaning } = misheard(drill, kind);
  return {
    ...base,
    tone: 'bad',
    title: 'res.heard',
    body: `res.${kind}`,
    tip: `res.tip.${sound}`,
    focus: errorShape(drill, kind),
    correction: correctionFor(drill, kind),
    means: meaning ? { word, meaning } : null,
  };
}

/** One line of the final report: "clean", "heard sink", … */
export function rowLabel(drill: Drill, result: TakeResult | null): RowLabel {
  if (!result || result.status === 'unclear') return { key: 'final.row.unclear', vars: {} };
  if (result.status === 'ok') return { key: 'final.row.ok', vars: {} };
  const kind = result.errorKind ?? 'notEnough';
  if (kind === 'notEnough') return { key: 'final.row.notEnough', vars: {} };
  return { key: 'final.row.mistake', vars: { as: misheard(drill, kind).word } };
}

type Results = readonly (TakeResult | null)[];

/** Per-sound scores of the judged words (their average when a sound has several), as saved and sent in a challenge. */
export function soundScores(drills: readonly Drill[], results: Results): Partial<Record<Sound, number>> {
  const judged = drills.flatMap((drill, i) => {
    const r = results[i];
    return r && r.status !== 'unclear' ? [{ sound: drill.sound, score: r.score }] : [];
  });
  const sounds = [...new Set(judged.map((j) => j.sound))];
  return Object.fromEntries(
    sounds.map((sound) => {
      const scores = judged.filter((j) => j.sound === sound).map((j) => j.score);
      return [sound, Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)];
    }),
  );
}

/** The sound to fix first: the lowest-scoring word that was not clean, or null when every judged word was. */
export function weakestSound(drills: readonly Drill[], results: Results): Sound | null {
  const missed = drills.flatMap((drill, i) => {
    const r = results[i];
    return r?.status === 'mistake' ? [{ sound: drill.sound, score: r.score }] : [];
  });
  return missed.reduce<(typeof missed)[number] | null>((a, b) => (a === null || b.score < a.score ? b : a), null)?.sound ?? null;
}

/** What to train next: the weakest sound, else one that could not be judged, else (all clean) the lowest score. */
export function soundToTrain(drills: readonly Drill[], results: Results): Sound | null {
  const unjudged = drills.find((_, i) => !results[i] || results[i]?.status === 'unclear');
  const lowest = drills.reduce<number>((a, _, i) => ((results[i]?.score ?? 0) < (results[a]?.score ?? 0) ? i : a), 0);
  return weakestSound(drills, results) ?? unjudged?.sound ?? drills[lowest]?.sound ?? null;
}

export interface Persona {
  readonly name: StringKey;
  /** What such an accent sounds like: shown in the language being learned, never translated. */
  readonly quote: string;
}

const QUOTES: Readonly<Record<Sound, string>> = {
  W: 'Vell, vell, vell…',
  V: 'Wery nice to meet you!',
  TH: 'I am sinking about you',
  B: 'Un vvvino, por favor',
  H: '¡Jola, jola!',
  O: 'Soy tu amiga',
};
const CLEAN_QUOTE: Readonly<Record<Course, string>> = { en: 'And now, the weather', es: '¿Qué tal, tío?' };
const ALMOST_QUOTE: Readonly<Record<Course, string>> = { en: 'Almost there, mate', es: 'Casi, casi…' };

/** The character on the card: named after the accent's most telling mistake. */
export function personaFor(course: Course, drills: readonly Drill[], results: Results): Persona {
  const weak = weakestSound(drills, results);
  // Nobody is called a native speaker on the strength of one word out of three.
  const allClean = results.length === drills.length && results.every((r) => r?.status === 'ok');
  if (allClean) return { name: `persona.clean.${course}`, quote: CLEAN_QUOTE[course] };
  if (weak === null) return { name: 'persona.almost', quote: ALMOST_QUOTE[course] };
  const substituted = drills.some((d, i) => d.sound === weak && results[i]?.errorKind !== 'notEnough');
  return substituted ? { name: `persona.${weak}`, quote: QUOTES[weak] } : { name: 'persona.almost', quote: ALMOST_QUOTE[course] };
}
