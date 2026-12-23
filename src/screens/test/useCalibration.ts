import { useEffect, useState } from 'react';
import { useLatest } from '../../app/useLatest';
import { CALIBRATION, initialCalibration, mouthFraction, stepCalibration, type CalibrationHint } from '../../lips/calibration';
import type { Baseline } from '../../lips/types';
import type { LipTracker } from '../../tracking/lipTracker';

/** Pause on "lips locked in" so the learner sees it worked before the first word appears. */
const READY_PAUSE_MS = 700;
const PROGRESS_STEPS = 12;

export interface CalibrationView {
  readonly hint: CalibrationHint;
  /** 0..PROGRESS_STEPS still frames collected (quantised so React re-renders a dozen times, not 30× a second). */
  readonly step: number;
}

export function useCalibration(
  tracker: LipTracker | null,
  video: HTMLVideoElement | null,
  onCalibrated: (baseline: Baseline) => void,
  pauseMs = READY_PAUSE_MS,
): CalibrationView {
  const [view, setView] = useState<CalibrationView>({ hint: 'searching', step: 0 });
  const onCalibratedRef = useLatest(onCalibrated);

  useEffect(() => {
    if (!tracker || !video) return undefined;
    let state = initialCalibration();
    let timer: number | undefined;
    const unsubscribe = tracker.subscribe((frame) => {
      if (state.baseline) return;
      const fraction = frame.points ? mouthFraction(frame.points, video.videoWidth) : 0;
      state = stepCalibration(state, { features: frame.features, mouthFraction: fraction });
      const step = Math.round((state.samples.length / CALIBRATION.frames) * PROGRESS_STEPS);
      const hint = state.hint;
      setView((v) => (v.hint === hint && v.step === step ? v : { hint, step }));
      const baseline = state.baseline;
      if (baseline) timer = window.setTimeout(() => onCalibratedRef.current(baseline), pauseMs);
    });
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
    };
  }, [tracker, video, onCalibratedRef, pauseMs]);

  return view;
}

export const CALIBRATION_STEPS = PROGRESS_STEPS;
