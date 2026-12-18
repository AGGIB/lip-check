import type { ReactNode } from 'react';
import { useI18n } from '../i18n/I18n';
import './top-bar.css';

interface TopBarProps {
  readonly tone?: 'paper' | 'night';
  readonly children?: ReactNode;
}

export function LangToggle() {
  const { locale, setLocale, t } = useI18n();
  return (
    <button type="button" className="lang" aria-label={t('lang.label')} onClick={() => setLocale(locale === 'ru' ? 'en' : 'ru')}>
      {t('lang.switch')}
    </button>
  );
}

export function TopBar({ tone = 'paper', children }: TopBarProps) {
  const { t } = useI18n();
  return (
    <header className={`topbar topbar--${tone}`}>
      <span className="wordmark">
        Lip Check <span className="wordmark__by">{t('brand.by')}</span>
      </span>
      {children ?? <LangToggle />}
    </header>
  );
}
