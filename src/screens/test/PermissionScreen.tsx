import type { ReactNode } from 'react';
import type { CameraError } from '../../app/flowReducer';
import { CopyLink } from '../../components/CopyLink';
import { CameraIcon, LockIcon, MicIcon } from '../../components/icons';
import { TopBar } from '../../components/TopBar';
import { useI18n } from '../../i18n/I18n';
import type { StringKey } from '../../i18n/strings';
import { LivingLips } from '../../render/LivingLips';
import { SPEECH_OF } from '../../render/speaking';
import './permission.css';

interface Dress {
  readonly stage: ReactNode;
  readonly title: StringKey;
  readonly camera: StringKey;
  readonly mic: StringKey;
}

interface PermissionScreenProps {
  readonly error: CameraError | null;
  readonly busy: boolean;
  /** What to open in a real browser when this one keeps the camera to itself. */
  readonly link: string;
  readonly onAllow: () => void;
  readonly onBack: () => void;
  /** The run asks in its own words, in front of its own world. */
  readonly dress?: Dress;
}

const EXPLANATION: Readonly<Record<CameraError, StringKey>> = {
  denied: 'perm.denied',
  unavailable: 'perm.unavailable',
  hidden: 'perm.hidden',
  outdated: 'perm.outdated',
};

export function PermissionScreen({ error, busy, link, onAllow, onBack, dress }: PermissionScreenProps) {
  const { t } = useI18n();
  const question = (
    <>
      <section className="perm__body" aria-labelledby="perm-title">
        <h1 id="perm-title" className="perm__title">
          {t(dress?.title ?? 'perm.title')}
        </h1>
        <ul className="perm__list">
          <li>
            <CameraIcon className="perm__icon" />
            {t(dress?.camera ?? 'perm.camera')}
          </li>
          <li>
            <MicIcon className="perm__icon" />
            {t(dress?.mic ?? 'perm.mic')}
          </li>
          <li className="perm__privacy">
            <LockIcon size={20} className="perm__icon" />
            {t('perm.privacy')}
          </li>
        </ul>
      </section>
      <footer className="perm__actions">
        {error ? (
          <p className="perm__error" role="alert">
            {t(EXPLANATION[error])}
          </p>
        ) : null}
        {error !== 'hidden' && error !== 'outdated' ? (
          <button type="button" className={`btn ${dress ? 'btn--sun' : 'btn--ink'}`} onClick={onAllow} disabled={busy}>
            {t(error ? 'perm.retry' : 'perm.allow')}
          </button>
        ) : null}
        {error === 'hidden' || error === 'denied' ? <CopyLink link={link} look={error === 'hidden' ? 'ink' : 'ghost'} /> : null}
        <button type="button" className="btn btn--quiet" onClick={onBack}>
          {t('perm.back')}
        </button>
      </footer>
    </>
  );
  return (
    <div className={`perm ${dress ? 'perm--dressed' : ''} ${error ? `perm--failed perm--${error}` : ''}`}>
      <TopBar />
      {dress ? dress.stage : <LivingLips speech={SPEECH_OF.O} line="#1c1612" size={0.42} ripples={16} gap={0.11} lineWidth={2.2} className="perm__lips" />}
      {dress ? <div className="perm__sheet">{question}</div> : question}
    </div>
  );
}
