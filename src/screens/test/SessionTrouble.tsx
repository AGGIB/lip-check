import { useI18n } from '../../i18n/I18n';
import type { StringKey } from '../../i18n/strings';
import type { LipSession, SessionStatus } from '../../tracking/useLipSession';

interface SessionTroubleProps {
  readonly session: LipSession;
  readonly onBack: () => void;
}

const TROUBLE: Readonly<Partial<Record<SessionStatus, StringKey>>> = {
  offline: 'cal.offline',
  broken: 'cal.broken',
  error: 'cal.modelError',
};

export const inTrouble = ({ status }: LipSession): boolean => status in TROUBLE;

/** Face tracking did not start, or broke during a word: says why and offers the way on. The words so far are kept. */
export function SessionTrouble({ session, onBack }: SessionTroubleProps) {
  const { t } = useI18n();
  const hopeless = session.status === 'error';
  return (
    <div className="calib">
      <p className="calib__status" role="alert">
        {t(TROUBLE[session.status] ?? 'cal.modelError')}
      </p>
      {hopeless ? (
        <button type="button" className="btn btn--ghost" onClick={onBack}>
          {t('perm.back')}
        </button>
      ) : (
        <button type="button" className="btn btn--primary" onClick={session.retry}>
          {t('cal.retry')}
        </button>
      )}
    </div>
  );
}
