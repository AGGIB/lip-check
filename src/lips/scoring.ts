import type { ErrorKind } from '../drills/drills';

export type Tier = 'native' | 'close' | 'accent' | 'strong';
export type TakeStatus = 'ok' | 'mistake' | 'unclear';

export interface AccentSummary {
  readonly score: number;
  readonly tier: Tier;
  /** How many words were actually judged (unclear attempts don't count). */
  readonly judged: number;
}

interface Scored {
  readonly status: TakeStatus;
  readonly score: number;
}

const clamp = (v: number, lo = 0, hi = 100): number => Math.min(hi, Math.max(lo, v));

/**
 * 0–100 for one word judged by the lips alone. Same bands as judge/decide.ts, so the number never contradicts the
 * words: clean 72–100, almost 48–64, a typical substitution 12–40, unclear 0 (not counted).
 */
export function wordScore(status: TakeStatus, errorKind: ErrorKind | undefined, pExpected: number, pError: number): number {
  if (status === 'unclear') return 0;
  if (status === 'ok') return Math.round(clamp(72 + 56 * (pExpected - 0.5), 72));
  if (errorKind === 'notEnough') return Math.round(clamp(48 + 40 * pExpected, 48, 64));
  return Math.round(clamp(12 + 28 * (1 - pError) + 10 * pExpected, 12, 40));
}

export function tierFor(score: number): Tier {
  if (score >= 85) return 'native';
  if (score >= 65) return 'close';
  if (score >= 40) return 'accent';
  return 'strong';
}

export function accentScore(results: readonly Scored[]): AccentSummary {
  const judged = results.filter((r) => r.status !== 'unclear');
  if (judged.length === 0) return { score: 0, tier: 'strong', judged: 0 };
  const score = Math.round(judged.reduce((sum, r) => sum + r.score, 0) / judged.length);
  return { score, tier: tierFor(score), judged: judged.length };
}
