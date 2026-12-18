import { useI18n } from '../../i18n/I18n';
import type { StringKey } from '../../i18n/strings';
import type { CalibrationHint } from '../../lips/calibration';
import type { Baseline } from '../../lips/types';
import type { LipSession } from '../../tracking/useLipSession';
import { CALIBRATION_STEPS, useCalibration } from './useCalibration';

interface CalibrationPanelProps {
  readonly session: LipSession;
  readonly onCalibrated: (baseline: Baseline) => void;
  readonly onBack: () => void;
}

const HINT: Readonly<Record<CalibrationHint, StringKey>> = {
  searching: 'cal.searching',
  closer: 'cal.closer',
  hold: 'cal.hold',
  ready: 'cal.ready',
};

const STEPS = Array.from({ length: CALIBRATION_STEPS }, (_, i) => i);

/** Learns the learner's resting lips: every later verdict is measured against them, not against an average face. */
export function CalibrationPanel({ session, onCalibrated, onBack }: CalibrationPanelProps) {
  const { t } = useI18n();
  const { hint, step } = useCalibration(session.tracker, session.video, onCalibrated);

  if (session.status === 'error') {
    return (
      <div className="calib">
        <p className="calib__status" role="alert">
          {t('cal.modelError')}
        </p>
        <button type="button" className="btn btn--ghost" onClick={onBack}>
          {t('perm.back')}
        </button>
      </div>
    );
  }

  const loading = session.status !== 'ready';
  const done = hint === 'ready';
  return (
    <div className={`calib ${done ? 'calib--done' : ''}`}>
      <div className="calib__meter" aria-hidden="true">
        {STEPS.map((i) => (
          <span key={i} className={!loading && i < step ? 'is-on' : ''} />
        ))}
      </div>
      <p className="calib__status" aria-live="polite" data-testid="calibration-status">
        {t(loading ? 'cal.loading' : HINT[hint])}
      </p>
    </div>
  );
}
