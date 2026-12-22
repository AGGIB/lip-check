import { describe, expect, it } from 'vitest';
import { challengeUrl, decodeChallenge, encodeChallenge, sanitizeName, type Challenge } from './challenge';

const sample: Challenge = { v: 1, name: 'Айдос', course: 'en', score: 64, sounds: { W: 31, TH: 72, V: 89 } };

describe('challenge links', () => {
  it('round-trips through the URL-safe token', () => {
    const token = encodeChallenge(sample);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeChallenge(token)).toEqual(sample);
  });

  it('builds a shareable URL with the token in the hash', () => {
    const url = challengeUrl('https://oki.app/lips/', sample);
    expect(url.startsWith('https://oki.app/lips/#/c/')).toBe(true);
    expect(decodeChallenge(url.split('#/c/')[1] ?? '')).toEqual(sample);
  });

  it.each([
    ['garbage', '%%%'],
    ['truncated', encodeChallenge(sample).slice(0, 10)],
    ['empty', ''],
    ['oversized', 'A'.repeat(2000)],
  ])('rejects a %s token', (_label, token) => {
    expect(decodeChallenge(token)).toBeNull();
  });

  it.each([
    ['score above 100', { ...sample, score: 101 }],
    ['fractional score', { ...sample, score: 50.5 }],
    ['unknown version', { ...sample, v: 2 }],
    ['unknown sound', { ...sample, sounds: { R: 10 } }],
    ['bad sound score', { ...sample, sounds: { W: -1 } }],
    ['a sound from the other language', { ...sample, course: 'es' }],
    ['unknown course', { ...sample, course: 'fr' }],
    ['name not a string', { ...sample, name: 42 }],
  ])('rejects a payload with %s', (_label, payload) => {
    const token = encodeChallenge(payload as unknown as Challenge);
    expect(decodeChallenge(token)).toBeNull();
  });

  it('opens links made before Spanish was added as English', () => {
    const { course: _course, ...old } = sample;
    expect(decodeChallenge(encodeChallenge(old as Challenge))).toEqual(sample);
  });

  it('carries Spanish results', () => {
    const es: Challenge = { v: 1, name: 'Dana', course: 'es', score: 80, sounds: { B: 70, H: 90, O: 80 } };
    expect(decodeChallenge(encodeChallenge(es))).toEqual(es);
  });

  it('sanitises the name instead of trusting it', () => {
    const token = encodeChallenge({ ...sample, name: '<img src=x onerror=alert(1)> Bob' });
    expect(decodeChallenge(token)?.name).toBe('img srcx onerroralert1 Bob'.slice(0, 24));
  });

  it('keeps unicode names and trims to 24 characters', () => {
    expect(sanitizeName('  Әсел   Нұрова  ')).toBe('Әсел Нұрова');
    expect(sanitizeName('x'.repeat(40))).toHaveLength(24);
  });
});
