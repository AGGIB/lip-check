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
 * 0–100 for one word. Ranges are deliberately separated so the number matches the verdict:
 * correct 60–100, a typical substitution 15–55, "not enough" lip movement 30–40, unclear 0 (not counted).
 */
export function wordScore(status: TakeStatus, errorKind: ErrorKind | undefined, pExpected: number, pError: number): number {
  if (status === 'unclear') return 0;
  if (status === 'ok') return Math.round(clamp(60 + 80 * (pExpected - 0.5)));
  if (errorKind === 'notEnough') return Math.round(clamp(30 + 40 * pExpected, 30, 40));
  return Math.round(clamp(15 + 30 * (1 - pError) + 10 * pExpected, 15, 55));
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
