import type { ArticulationClass } from '../lips/types';

/** Sounds Lip Check can judge from the lips alone — the ones that give away a Russian / Kazakh accent. */
export type Sound = 'W' | 'V' | 'TH';

export type ErrorKind = 'wAsV' | 'vAsW' | 'thAsS' | 'thAsF' | 'notEnough';

/** A real substitution (the learner made a different sound), as opposed to lips that barely moved. */
export type MistakeKind = Exclude<ErrorKind, 'notEnough'>;

/** What each substitution sounds like. */
export const SUBSTITUTE: Readonly<Record<MistakeKind, string>> = { wAsV: 'v', vAsW: 'w', thAsS: 's', thAsF: 'f' };

export interface Drill {
  readonly id: string;
  /** Lower-case word the learner says. */
  readonly word: string;
  readonly sound: Sound;
  /** Number of leading letters that spell the target sound (highlighted in the prompt). */
  readonly soundLetters: number;
  /** Lip shape the target sound needs at the start of the word. */
  readonly target: ArticulationClass;
  /** Lip shapes that mean a typical substitution, and what that mistake is called. */
  readonly errors: Readonly<Partial<Record<ArticulationClass, ErrorKind>>>;
}

const W_ERRORS = { lipTeeth: 'wAsV' } as const;
const V_ERRORS = { round: 'vAsW' } as const;
const TH_ERRORS = { spread: 'thAsS', lipTeeth: 'thAsF' } as const;

function drill(word: string, sound: Sound): Drill {
  const bySound = {
    W: { target: 'round', errors: W_ERRORS, soundLetters: 1 },
    V: { target: 'lipTeeth', errors: V_ERRORS, soundLetters: 1 },
    TH: { target: 'dental', errors: TH_ERRORS, soundLetters: 2 },
  } as const;
  return { id: word, word, sound, ...bySound[sound] };
}

/** The 30-second accent check: one word per sound, ordered so the classic "vell" mistake comes first. */
export const TEST_DRILLS: readonly Drill[] = [drill('well', 'W'), drill('think', 'TH'), drill('very', 'V')];

export const PRACTICE: Readonly<Record<Sound, readonly Drill[]>> = {
  W: ['well', 'west', 'window', 'word', 'white'].map((w) => drill(w, 'W')),
  V: ['very', 'voice', 'video', 'vine', 'van'].map((w) => drill(w, 'V')),
  TH: ['think', 'three', 'thank', 'thing', 'thumb'].map((w) => drill(w, 'TH')),
};

const ALL: readonly Drill[] = [...TEST_DRILLS, ...PRACTICE.W, ...PRACTICE.V, ...PRACTICE.TH];

export function drillById(id: string): Drill | undefined {
  return ALL.find((d) => d.id === id);
}

/** The word as a native speaker would hear it: "well" said with a V is "vell". */
export function misheard(drill: Drill, kind: ErrorKind): string {
  if (kind === 'notEnough') return drill.word;
  return SUBSTITUTE[kind] + drill.word.slice(drill.soundLetters);
}
