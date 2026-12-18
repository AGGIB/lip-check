import { decodeChallenge, encodeChallenge, type Challenge } from '../share/challenge';

export type Route =
  | { readonly name: 'home' }
  | { readonly name: 'test' }
  | { readonly name: 'challenge'; readonly challenge: Challenge }
  | { readonly name: 'funnel' };

const HOME: Route = { name: 'home' };

/** Hash routing keeps the app a static site and the challenge state shareable. Unknown/broken → home. */
export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '') || '/';
  if (path === '/') return HOME;
  if (path === '/test') return { name: 'test' };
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
      return '#/test';
    case 'funnel':
      return '#/funnel';
    case 'challenge':
      return `#/c/${encodeChallenge(route.challenge)}`;
  }
}
