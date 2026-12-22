import { useCallback, useEffect, useRef, useState } from 'react';
import { reportError } from '../app/reportError';
import { useLatest } from '../app/useLatest';
import { quietSince } from '../voice/speaker';
import { RECORDING, TakeRecorder, type RecordedTake } from './takeRecorder';
import type { LipSession } from './useLipSession';

export interface TakeRecording {
  readonly recording: boolean;
  readonly begin: () => void;
  readonly stop: () => void;
}

/**
 * Buffers tracked frames while `enabled` (the word screen is open). `begin` marks the tap; the take ends on its own
 * after the word (speech, then a pause) or at the time limit, and is handed to `onTake` together with its sound. The caller owns its bitmaps.
 */
export function useTakeRecorder(
  { tracker, video, meter }: Pick<LipSession, 'tracker' | 'video' | 'meter'>,
  enabled: boolean,
  onTake: (take: RecordedTake) => Promise<void>,
): TakeRecording {
  const recorderRef = useRef<TakeRecorder | null>(null);
  const finishing = useRef(false);
  const onTakeRef = useLatest(onTake);
  const [recording, setRecording] = useState(false);

  const finish = useCallback(async (): Promise<void> => {
    const recorder = recorderRef.current;
    if (!recorder?.isRecording || finishing.current) return;
    finishing.current = true;
    try {
      const take = await recorder.finish();
      const from = Math.max(take.startedAt - RECORDING.preRollMs, quietSince());
      const audio = meter?.recorded(from, performance.now()) ?? null;
      await onTakeRef.current({ ...take, audio });
    } catch (error: unknown) {
      reportError('finishing a take', error);
    } finally {
      finishing.current = false;
      setRecording(false);
    }
  }, [meter, onTakeRef]);

  useEffect(() => {
    if (!tracker || !video || !enabled) return undefined;
    const recorder = new TakeRecorder();
    recorderRef.current = recorder;
    const unsubscribe = tracker.subscribe((frame) => {
      recorder.push(frame, video);
      if (recorder.shouldStop()) void finish();
    });
    return () => {
      unsubscribe();
      recorder.dispose();
      recorderRef.current = null;
      setRecording(false);
    };
  }, [tracker, video, enabled, finish]);

  const begin = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.isRecording) return;
    recorder.begin(performance.now());
    setRecording(true);
  }, []);

  const stop = useCallback(() => void finish(), [finish]);

  return { recording, begin, stop };
}
