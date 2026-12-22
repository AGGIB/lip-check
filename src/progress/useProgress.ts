import { useCallback, useState } from 'react';
import type { Sound } from '../drills/drills';
import { dayOf, loadProgress, recordScores, saveProgress, type Progress } from './progress';

export interface ProgressStore {
  readonly progress: Progress;
  readonly record: (scores: Readonly<Partial<Record<Sound, number>>>) => void;
}

/** The learner's history on this device, saved after every finished round. */
export function useProgress(): ProgressStore {
  const [progress, setProgress] = useState<Progress>(() => loadProgress());
  const record = useCallback((scores: Readonly<Partial<Record<Sound, number>>>) => {
    // Read again rather than trust the state: another tab may have saved a round meanwhile.
    const next = recordScores(loadProgress(), scores, dayOf(new Date()));
    saveProgress(next);
    setProgress(next);
  }, []);
  return { progress, record };
}
