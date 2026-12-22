import { en } from './en';
import { es } from './es';
import { ru, type StringKey } from './ru';

export type { StringKey };
export type Locale = 'ru' | 'en' | 'es';
export const LOCALES: readonly Locale[] = ['ru', 'en', 'es'];

export const STRINGS: Readonly<Record<Locale, Readonly<Record<StringKey, string>>>> = { ru, en, es };

export function isLocale(value: unknown): value is Locale {
  return (LOCALES as readonly unknown[]).includes(value);
}

export function format(template: string, vars: Readonly<Record<string, string | number>> = {}): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

/** Browser languages in order of preference → the closest interface language. */
export function detectLocale(languages: readonly string[]): Locale {
  if (languages.some((l) => /^(ru|kk|ky|uz|tg|tk|be|uk)\b/i.test(l))) return 'ru';
  return /^es\b/i.test(languages[0] ?? '') ? 'es' : 'en';
}
