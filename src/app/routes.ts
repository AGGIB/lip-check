import { COURSES, SOUNDS, type Course, type Sound } from '../drills/drills';
import { decodeChallenge, encodeChallenge, type Challenge } from '../share/challenge';

export type Route =
  | { readonly name: 'home' }
  | { readonly name: 'test'; readonly course: Course }
  | { readonly name: 'practice'; readonly sound: Sound }
  | { readonly name: 'challenge'; readonly challenge: Challenge }
  | { readonly name: 'funnel' };

const HOME: Route = { name: 'home' };

/** Hash routing keeps the app a static site and the challenge state shareable. Unknown/broken → home. */
export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '') || '/';
  if (path === '/') return HOME;
  if (path === '/test') return { name: 'test', course: 'en' };
  const course = COURSES.find((c) => path === `/test/${c}`);
  if (course) return { name: 'test', course };
  const sound = Object.values(SOUNDS).flat().find((s) => path === `/practice/${s}`);
  if (sound) return { name: 'practice', sound };
  if (path === '/funnel') return { name: 'funnel' };
  const match = /^\/c\/([^/?#]+)$/.exec(path);
  if (match?.[1]) {
    const challenge = decodeChallenge(match[1]);
    return challenge ? { name: 'challenge', challenge } : HOME;
  }
  return HOME;
}

export function routeToHash(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/';
    case 'test':
      return `#/test/${route.course}`;
    case 'practice':
      return `#/practice/${route.sound}`;
    case 'funnel':
      return '#/funnel';
    case 'challenge':
      return `#/c/${encodeChallenge(route.challenge)}`;
  }
}
