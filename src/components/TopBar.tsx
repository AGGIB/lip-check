import type { ReactNode } from 'react';
import { useI18n } from '../i18n/I18n';
import { isLocale, LOCALES, type Locale } from '../i18n/strings';
import './top-bar.css';

interface TopBarProps {
  /** Colour of the text: ink on posters and paper, light on the camera. */
  readonly tone?: 'ink' | 'night';
  readonly children?: ReactNode;
}

/** Languages name themselves, so a person who opened the wrong one can still find theirs. */
const LOCALE_NAME: Readonly<Record<Locale, string>> = { ru: 'Русский', en: 'English', es: 'Español' };

export function LangSelect() {
  const { locale, setLocale, t } = useI18n();
  return (
    <select
      className="lang"
      aria-label={t('lang.label')}
      value={locale}
      onChange={(event) => {
        if (isLocale(event.target.value)) setLocale(event.target.value);
      }}
    >
      {LOCALES.map((l) => (
        <option key={l} value={l}>
          {LOCALE_NAME[l]}
        </option>
      ))}
    </select>
  );
}

export function TopBar({ tone = 'ink', children }: TopBarProps) {
  const { t } = useI18n();
  return (
    <header className={`topbar topbar--${tone}`}>
      <span className="wordmark">
        Lip Check <span className="wordmark__by">{t('brand.by')}</span>
      </span>
      {children ?? <LangSelect />}
    </header>
  );
}
