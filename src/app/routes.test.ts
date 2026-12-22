import { describe, expect, it } from 'vitest';
import { encodeChallenge } from '../share/challenge';
import { parseRoute, routeToHash } from './routes';

const challenge = { v: 1 as const, name: 'Dana', course: 'en' as const, score: 70, sounds: { W: 70 } };

describe('routes', () => {
  it('parses the known screens', () => {
    expect(parseRoute('')).toEqual({ name: 'home' });
    expect(parseRoute('#/')).toEqual({ name: 'home' });
    expect(parseRoute('#/test')).toEqual({ name: 'test', course: 'en' });
    expect(parseRoute('#/test/es')).toEqual({ name: 'test', course: 'es' });
    expect(parseRoute('#/practice/TH')).toEqual({ name: 'practice', sound: 'TH' });
    expect(parseRoute('#/funnel')).toEqual({ name: 'funnel' });
  });

  it('parses a challenge link', () => {
    expect(parseRoute(`#/c/${encodeChallenge(challenge)}`)).toEqual({ name: 'challenge', challenge });
  });

  it('falls back to home for unknown or broken links', () => {
    expect(parseRoute('#/nope')).toEqual({ name: 'home' });
    expect(parseRoute('#/practice/Q')).toEqual({ name: 'home' });
    expect(parseRoute('#/test/fr')).toEqual({ name: 'home' });
    expect(parseRoute('#/c/not-a-token')).toEqual({ name: 'home' });
  });

  it('serialises back to a hash', () => {
    expect(routeToHash({ name: 'home' })).toBe('#/');
    expect(routeToHash({ name: 'test', course: 'es' })).toBe('#/test/es');
    expect(routeToHash({ name: 'practice', sound: 'B' })).toBe('#/practice/B');
    expect(parseRoute(routeToHash({ name: 'challenge', challenge }))).toEqual({ name: 'challenge', challenge });
  });
});
