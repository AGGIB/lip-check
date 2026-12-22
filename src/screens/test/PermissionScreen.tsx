import type { CameraError } from '../../app/flowReducer';
import { CameraIcon, LockIcon, MicIcon } from '../../components/icons';
import { TopBar } from '../../components/TopBar';
import { useI18n } from '../../i18n/I18n';
import { LivingLips } from '../../render/LivingLips';
import { SPEECH_OF } from '../../render/speaking';
import './permission.css';

interface PermissionScreenProps {
  readonly error: CameraError | null;
  readonly busy: boolean;
  readonly onAllow: () => void;
  readonly onBack: () => void;
}

export function PermissionScreen({ error, busy, onAllow, onBack }: PermissionScreenProps) {
  const { t } = useI18n();
  return (
    <div className="perm">
      <TopBar />
      <LivingLips speech={SPEECH_OF.O} line="#1c1612" size={0.42} ripples={16} gap={0.11} lineWidth={2.2} className="perm__lips" />
      <section className="perm__body" aria-labelledby="perm-title">
        <h1 id="perm-title" className="perm__title">
          {t('perm.title')}
        </h1>
        <ul className="perm__list">
          <li>
            <CameraIcon className="perm__icon" />
            {t('perm.camera')}
          </li>
          <li>
            <MicIcon className="perm__icon" />
            {t('perm.mic')}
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
            {t(error === 'denied' ? 'perm.denied' : 'perm.unavailable')}
          </p>
        ) : null}
        <button type="button" className="btn btn--ink" onClick={onAllow} disabled={busy}>
          {t(error ? 'perm.retry' : 'perm.allow')}
        </button>
        <button type="button" className="btn btn--quiet" onClick={onBack}>
          {t('perm.back')}
        </button>
      </footer>
    </div>
  );
}
