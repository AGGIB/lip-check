import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { detectLocale, format, isLocale, STRINGS, type Locale, type StringKey } from './strings';

export type Translate = (key: StringKey, vars?: Readonly<Record<string, string | number>>) => string;

interface I18nValue {
  readonly locale: Locale;
  readonly setLocale: (locale: Locale) => void;
  readonly t: Translate;
}

const STORAGE_KEY = 'lipcheck.locale';
const I18nContext = createContext<I18nValue | null>(null);

function initialLocale(): Locale {
  const fromUrl = new URLSearchParams(window.location.search).get('lang');
  if (isLocale(fromUrl)) return fromUrl;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (isLocale(saved)) return saved;
  } catch {
    // storage blocked (private mode) — fall back to the browser language
  }
  return detectLocale(navigator.languages ?? [navigator.language]);
}

export function I18nProvider({ children }: { readonly children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // not persisted; the choice still applies for this session
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale; // screen readers pick their voice by it
  }, [locale]);

  const t = useCallback<Translate>((key, vars) => format(STRINGS[locale][key], vars), [locale]);
  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside <I18nProvider>');
  return value;
}
