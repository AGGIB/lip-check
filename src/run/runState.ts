import type { TakeResult } from '../lips/analyzeTake';

/** How a leap ended. `again`: not understood. `late`: nobody said anything. */
export type OutcomeKind = 'fly' | 'clip' | 'crash' | 'again' | 'late';

export interface Outcome {
  readonly kind: OutcomeKind;
  readonly result: TakeResult | null;
}

export type RunPhase = 'approach' | 'air' | 'outcome' | 'done';

export interface RunState {
  readonly phase: RunPhase;
  readonly index: number;
  /** Tries that count, per word. */
  readonly tries: readonly (readonly Outcome[])[];
  /** Tries at this word that could not be understood. */
  readonly misses: number;
  /** What the stage is playing right now. After the last word it stays: the report grows out of that picture. */
  readonly outcome: Outcome | null;
  readonly combo: number;
  readonly bestCombo: number;
  /** Grows with every approach, so that the clock and the ear start afresh. */
  readonly round: number;
}

export type RunEvent =
  | { readonly type: 'VOICE' }
  | { readonly type: 'HEARD'; readonly result: TakeResult }
  | { readonly type: 'REACHED' }
  | { readonly type: 'SETTLED' }
  | { readonly type: 'RESUME' };

export const RUN = {
  triesPerWord: 2,
  missesPerWord: 3,
  slowestMs: 4200,
  fastestMs: 3000,
  /** The second try comes right after a tip: there is something to read. */
  secondTryMs: 4600,
} as const;

/** Time until the obstacle reaches the cat. Null: the first one stops and waits, it explains the game. */
export function approachMs(index: number, tries: number, words: number): number | null {
  if (tries > 0) return RUN.secondTryMs;
  if (index === 0) return null;
  return Math.round(RUN.slowestMs + ((RUN.fastestMs - RUN.slowestMs) * (index - 1)) / Math.max(1, words - 2));
}

export function initialRun(words: number): RunState {
  return {
    phase: 'approach',
    index: 0,
    tries: Array.from({ length: words }, () => []),
    misses: 0,
    outcome: null,
    combo: 0,
    bestCombo: 0,
    round: 0,
  };
}

function kindOf({ status, errorKind }: TakeResult): OutcomeKind {
  if (status === 'unclear') return 'again';
  if (status === 'ok') return 'fly';
  return errorKind === 'notEnough' ? 'clip' : 'crash';
}

function comboAfter(combo: number, kind: OutcomeKind): number {
  if (kind === 'fly') return combo + 1;
  return kind === 'crash' || kind === 'late' ? 0 : combo;
}

function land(state: RunState, outcome: Outcome): RunState {
  const counts = outcome.kind !== 'again';
  const combo = comboAfter(state.combo, outcome.kind);
  return {
    ...state,
    phase: 'outcome',
    outcome,
    tries: counts ? state.tries.map((t, i) => (i === state.index ? [...t, outcome] : t)) : state.tries,
    misses: counts ? state.misses : state.misses + 1,
    combo,
    bestCombo: Math.max(state.bestCombo, combo),
  };
}

function wordIsOver({ outcome, tries, misses, index }: RunState): boolean {
  if (outcome?.kind === 'fly' || outcome?.kind === 'clip') return true;
  return (tries[index]?.length ?? 0) >= RUN.triesPerWord || misses >= RUN.missesPerWord;
}

function next(state: RunState): RunState {
  const fresh = { ...state, outcome: null, round: state.round + 1 } as const;
  if (!wordIsOver(state)) return { ...fresh, phase: 'approach' };
  if (state.index + 1 >= state.tries.length) return { ...state, phase: 'done' };
  return { ...fresh, phase: 'approach', index: state.index + 1, misses: 0 };
}

/** The rules of the run. Everything on the stage follows from this state. */
export function runReducer(state: RunState, event: RunEvent): RunState {
  switch (event.type) {
    case 'VOICE':
      return state.phase === 'approach' ? { ...state, phase: 'air' } : state;
    case 'HEARD':
      return state.phase === 'approach' || state.phase === 'air' ? land(state, { kind: kindOf(event.result), result: event.result }) : state;
    case 'REACHED':
      return state.phase === 'approach' ? land(state, { kind: 'late', result: null }) : state;
    case 'SETTLED':
      return state.phase === 'outcome' ? next(state) : state;
    case 'RESUME':
      return state.phase === 'approach' || state.phase === 'air' ? { ...state, phase: 'approach', round: state.round + 1 } : state;
  }
}

/** Mean of the judged tries. Never said: 0. Never understood: null, it does not count. */
export function wordScore(tries: readonly Outcome[]): number | null {
  if (tries.length === 0) return null;
  const scores = tries.flatMap((t) => (t.result ? [t.result.score] : []));
  return scores.length === 0 ? 0 : Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
}

/** 0–100, the same scale as in the challenge links. Null while nothing could be judged. */
export function runScore({ tries }: Pick<RunState, 'tries'>): number | null {
  if (!tries.some((t) => t.some((o) => o.result))) return null;
  const scores = tries.map(wordScore).filter((s): s is number => s !== null);
  return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
}

/** Points shown during the run: they climb to the final score, which leaves out a word that was never understood, too. */
export function pointsSoFar({ tries, index, phase }: Pick<RunState, 'tries' | 'index' | 'phase'>): number {
  const counted = tries.filter((t, i) => t.length > 0 || (phase !== 'done' && i >= index));
  return Math.round(counted.reduce((sum, t) => sum + (wordScore(t) ?? 0), 0) / Math.max(1, counted.length));
}

/** One verdict per word for the report: the first try shows the accent, the score remembers the second one, too. */
export function runResults({ tries }: Pick<RunState, 'tries'>): readonly (TakeResult | null)[] {
  return tries.map((t) => {
    const first = t.find((o) => o.result)?.result;
    return first ? { ...first, score: wordScore(t) ?? first.score } : null;
  });
}
