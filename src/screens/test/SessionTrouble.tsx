import { useI18n } from '../../i18n/I18n';
import type { StringKey } from '../../i18n/strings';
import type { LipSession, SessionStatus } from '../../tracking/useLipSession';
import './session-trouble.css';

interface SessionTroubleProps {
  readonly session: LipSession;
  readonly onBack: () => void;
  /** The main button of the flow it stands in. */
  readonly look?: 'primary' | 'sun';
}

const TROUBLE: Readonly<Partial<Record<SessionStatus, StringKey>>> = {
  offline: 'cal.offline',
  broken: 'cal.broken',
  error: 'cal.modelError',
};

export const inTrouble = ({ status }: LipSession): boolean => status in TROUBLE;

/** Face tracking did not start, or broke during a word: says why and offers the way on. The words so far are kept. */
export function SessionTrouble({ session, onBack, look = 'primary' }: SessionTroubleProps) {
  const { t } = useI18n();
  const hopeless = session.status === 'error';
  return (
    <div className="trouble">
      <p className="trouble__text" role="alert">
        {t(TROUBLE[session.status] ?? 'cal.modelError')}
      </p>
      {hopeless ? null : (
        <button type="button" className={`btn btn--${look} trouble__retry`} onClick={session.retry}>
          {t('cal.retry')}
        </button>
      )}
      <button type="button" className={`btn ${hopeless ? 'btn--ghost' : 'btn--quiet'}`} onClick={onBack}>
        {t('perm.back')}
      </button>
    </div>
  );
}
