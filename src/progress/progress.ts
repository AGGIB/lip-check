import { SOUNDS, type Course, type Sound } from '../drills/drills';

export interface SoundProgress {
  readonly first: number;
  readonly last: number;
  readonly best: number;
  readonly rounds: number;
}

/** What the learner has achieved on this device. There is no account: it lives in localStorage. */
export interface Progress {
  readonly v: 1;
  readonly sounds: Readonly<Partial<Record<Sound, SoundProgress>>>;
  /** Days with at least one judged word, oldest first (YYYY-MM-DD, local time). */
  readonly days: readonly string[];
}

export const EMPTY_PROGRESS: Progress = { v: 1, sounds: {}, days: [] };
/** From this score a sound counts as clean. */
export const CLEAN_SCORE = 72;

const STORAGE_KEY = 'lipcheck.progress';
const MAX_DAYS = 400;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ALL_SOUNDS: readonly Sound[] = Object.values(SOUNDS).flat();

type ProgressStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function dayOf(date: Date): string {
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

function previousDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return dayOf(new Date(y ?? 0, (m ?? 1) - 1, (d ?? 1) - 1));
}

export function recordScores(progress: Progress, scores: Readonly<Partial<Record<Sound, number>>>, today: string): Progress {
  const entries = Object.entries(scores) as [Sound, number][];
  if (entries.length === 0) return progress;
  const updated = entries.map(([sound, score]) => {
    const old = progress.sounds[sound];
    return [sound, { first: old?.first ?? score, last: score, best: Math.max(old?.best ?? 0, score), rounds: (old?.rounds ?? 0) + 1 }] as const;
  });
  const days = progress.days.includes(today) ? progress.days : [...progress.days, today].slice(-MAX_DAYS);
  return { v: 1, sounds: { ...progress.sounds, ...Object.fromEntries(updated) }, days };
}

export function streak(days: readonly string[], today: string): number {
  const practised = new Set(days);
  const count = (day: string): number => (practised.has(day) ? 1 + count(previousDay(day)) : 0);
  return practised.has(today) ? count(today) : count(previousDay(today));
}

/** The weakest sound of the course that is not clean yet, skipping the one just practised. */
export function nextSound(progress: Progress, course: Course, except?: Sound): Sound | null {
  const open = SOUNDS[course].filter((s) => s !== except && (progress.sounds[s]?.last ?? 0) < CLEAN_SCORE);
  return open.reduce<Sound | null>((a, b) => (a === null || (progress.sounds[b]?.last ?? 0) < (progress.sounds[a]?.last ?? 0) ? b : a), null);
}

const isScore = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 100;

function parseSound(raw: unknown): SoundProgress | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { first, last, best, rounds } = raw as Record<string, unknown>;
  if (!isScore(first) || !isScore(last) || !isScore(best) || typeof rounds !== 'number' || rounds < 1) return null;
  return { first, last, best, rounds };
}

function parseProgress(raw: unknown): Progress {
  if (typeof raw !== 'object' || raw === null || (raw as { v?: unknown }).v !== 1) return EMPTY_PROGRESS;
  const { sounds, days } = raw as { sounds?: Record<string, unknown>; days?: unknown };
  const valid = ALL_SOUNDS.flatMap((s) => {
    const p = parseSound(sounds?.[s]);
    return p ? [[s, p] as const] : [];
  });
  return {
    v: 1,
    sounds: Object.fromEntries(valid),
    days: Array.isArray(days) ? days.filter((d): d is string => typeof d === 'string' && DAY.test(d)) : [],
  };
}

const defaultStorage = (): ProgressStorage => window.localStorage;

export function loadProgress(storage?: ProgressStorage): Progress {
  try {
    return parseProgress(JSON.parse((storage ?? defaultStorage()).getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return EMPTY_PROGRESS; // storage blocked or corrupted: start clean rather than break the app
  }
}

export function saveProgress(progress: Progress, storage?: ProgressStorage): void {
  try {
    (storage ?? defaultStorage()).setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // private mode: the session still works, only the history is lost
  }
}
