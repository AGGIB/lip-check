import type { CameraError } from '../../app/flowReducer';
import { CameraIcon, LockIcon, MicIcon } from '../../components/icons';
import { TopBar } from '../../components/TopBar';
import { useI18n } from '../../i18n/I18n';
import { MouthDiagram } from '../../render/MouthDiagram';
import './permission.css';

interface PermissionScreenProps {
  readonly error: CameraError | null;
  readonly busy: boolean;
  readonly onAllow: () => void;
  readonly onBack: () => void;
}

/** Landmark dots around the lips, like the live tracker draws them. */
const DOTS = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2;
  return { cx: 80 + Math.cos(a) * 36, cy: 50 + Math.sin(a) * 31 };
});

function LipScan() {
  return (
    <div className="scan" aria-hidden="true">
      <MouthDiagram shape="round" title="" className="scan__mouth" />
      <svg className="scan__marks" viewBox="0 0 160 100">
        <ellipse cx="80" cy="50" rx="36" ry="31" fill="none" stroke="#FF6A13" strokeWidth="1.6" />
        {DOTS.map((d) => (
          <circle key={`${d.cx}-${d.cy}`} cx={d.cx} cy={d.cy} r="2.3" fill="#FF6A13" />
        ))}
      </svg>
      <span className="scan__line" />
    </div>
  );
}

export function PermissionScreen({ error, busy, onAllow, onBack }: PermissionScreenProps) {
  const { t } = useI18n();
  return (
    <div className="perm">
      <TopBar />
      <section className="perm__body" aria-labelledby="perm-title">
        <LipScan />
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
        <button type="button" className="btn btn--primary" onClick={onAllow} disabled={busy}>
          {t(error ? 'perm.retry' : 'perm.allow')}
        </button>
        <button type="button" className="btn btn--quiet" onClick={onBack}>
          {t('perm.back')}
        </button>
      </footer>
    </div>
  );
}
