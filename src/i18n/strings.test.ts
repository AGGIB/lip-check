import { describe, expect, it } from 'vitest';
import { detectLocale, format, isLocale, LOCALES, STRINGS, type StringKey } from './strings';

const keys = Object.keys(STRINGS.ru) as StringKey[];
const placeholders = (s: string): string[] => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? '').sort();

describe('strings', () => {
  it('exist in every language with the same placeholders', () => {
    for (const locale of LOCALES) {
      expect(Object.keys(STRINGS[locale]).sort(), locale).toEqual([...keys].sort());
      for (const key of keys) expect(placeholders(STRINGS[locale][key]), `${locale} ${key}`).toEqual(placeholders(STRINGS.ru[key]));
    }
  });

  it('avoid long dashes', () => {
    for (const locale of LOCALES) for (const key of keys) expect(STRINGS[locale][key], `${locale} ${key}`).not.toMatch(/—/);
  });
});

describe('detectLocale', () => {
  it('picks Russian for CIS languages, Spanish and English otherwise', () => {
    expect(detectLocale(['kk-KZ', 'en'])).toBe('ru');
    expect(detectLocale(['es-MX', 'en'])).toBe('es');
    expect(detectLocale(['fr-FR'])).toBe('en');
    expect(detectLocale([])).toBe('en');
  });
});

it('formats placeholders and leaves unknown ones alone', () => {
  expect(format('{a} of {b}', { a: 1 })).toBe('1 of {b}');
  expect([isLocale('es'), isLocale('de')]).toEqual([true, false]);
});
