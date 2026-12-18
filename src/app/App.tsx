import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { analytics } from '../analytics/track';
import { FunnelScreen } from '../screens/FunnelScreen';
import { IntroScreen } from '../screens/IntroScreen';
import type { Challenge } from '../share/challenge';
import { parseRoute, routeToHash, type Route } from './routes';

// The camera test (MediaPipe, ~2/3 of the JS) loads on demand; the intro starts fetching it right away.
const loadTestFlow = () => import('../screens/test/TestFlow');
const TestFlow = lazy(() => loadTestFlow().then((m) => ({ default: m.TestFlow })));

function useHashRoute(): readonly [Route, (route: Route) => void] {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onChange = (): void => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  const navigate = useCallback((next: Route) => {
    window.location.hash = routeToHash(next);
  }, []);
  return [route, navigate] as const;
}

export function App() {
  const [route, navigate] = useHashRoute();
  // A challenge opened from a friend's link follows the learner into the test and onto the final report.
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const trackedRoute = useRef<Route | null>(null);

  useEffect(() => {
    if (trackedRoute.current === route) return; // StrictMode runs effects twice in development
    trackedRoute.current = route;
    if (route.name === 'challenge') {
      setChallenge(route.challenge);
      analytics.track('challenge_opened', { from: route.challenge.name || 'anonymous', score: route.challenge.score });
    }
    if (route.name === 'home' || route.name === 'challenge') analytics.track('intro_view');
  }, [route]);

  const start = useCallback(() => {
    analytics.track('start_click', { challenge: challenge !== null });
    navigate({ name: 'test' });
  }, [challenge, navigate]);

  const goHome = useCallback(() => navigate({ name: 'home' }), [navigate]);

  useEffect(() => {
    void loadTestFlow(); // warm the chunk while the learner reads the intro
  }, []);

  return (
    <main className="device">
      {route.name === 'test' ? (
        <Suspense fallback={<div className="stage" aria-busy="true" />}>
          <TestFlow challenge={challenge} onExit={goHome} />
        </Suspense>
      ) : route.name === 'funnel' ? (
        <FunnelScreen onBack={goHome} />
      ) : (
        <IntroScreen challenge={route.name === 'challenge' ? route.challenge : challenge} onStart={start} />
      )}
    </main>
  );
}
