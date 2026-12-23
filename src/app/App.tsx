import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { analytics } from '../analytics/track';
import { FunnelScreen } from '../screens/FunnelScreen';
import { IntroScreen } from '../screens/IntroScreen';
import type { Challenge } from '../share/challenge';
import { SOUND_SPEC, type Course, type Sound } from '../drills/drills';
import { useProgress } from '../progress/useProgress';
import { RunHome } from '../run/home/RunHome';
import { RUN_WORDS } from '../run/runWords';
import { cameraFiles } from '../tracking/cameraFiles';
import { cameraSupport } from '../tracking/cameraSupport';
import { gpuWarmUp } from '../tracking/gpuWarmUp';
import { loadVoiceModel } from '../voice/model';
import { ErrorBoundary } from './ErrorBoundary';
import { reportError } from './reportError';
import { parseRoute, routeToHash, type Route } from './routes';
import { useCourse } from './useCourse';

// The camera test (MediaPipe, ~2/3 of the JS) loads on demand; the intro starts fetching it right away.
const loadTestFlow = () => import('../screens/test/TestFlow');
const TestFlow = lazy(() => loadTestFlow().then((m) => ({ default: m.TestFlow })));
const loadRunFlow = () => import('../run/RunFlow');
const RunFlow = lazy(() => loadRunFlow().then((m) => ({ default: m.RunFlow })));

const savesTraffic = (): boolean => (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true;

/** Fetches the camera test, lightest part first, so that it is ready by the time the learner has read the intro. */
async function warmUp(course: Course): Promise<void> {
  try {
    await (RUN_WORDS[course] ? loadRunFlow() : loadTestFlow());
    if (savesTraffic() || cameraSupport()) return;
    await loadVoiceModel();
    await gpuWarmUp.start(await cameraFiles.load());
  } catch (error: unknown) {
    reportError('loading the camera test early', error); // the test tries again when it opens
  }
}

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

function courseFor(route: Route, invited: Challenge | null, saved: Course): Course {
  if (route.name === 'test') return route.course;
  if (route.name === 'practice') return SOUND_SPEC[route.sound].course;
  return invited?.course ?? saved;
}

export function App() {
  const [route, navigate] = useHashRoute();
  const [savedCourse, setCourse] = useCourse();
  const { progress, record } = useProgress();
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

  // On the intro an open challenge decides the language: the friend's score only means something in the same test.
  const invited = route.name === 'challenge' ? route.challenge : challenge;
  const course = courseFor(route, invited, savedCourse);

  const start = useCallback(() => {
    analytics.track('start_click', { course, challenge: invited !== null });
    navigate({ name: 'test', course });
  }, [course, invited, navigate]);

  const practice = useCallback(
    (sound: Sound) => {
      analytics.track('practice_start', { sound });
      navigate({ name: 'practice', sound });
    },
    [navigate],
  );

  const goHome = useCallback(() => {
    setChallenge(null);
    navigate({ name: 'home' });
  }, [navigate]);

  useEffect(() => {
    if (route.name !== 'funnel') void warmUp(course); // downloads each part once, however often the learner comes back
  }, [route.name, course]);

  const Home = RUN_WORDS[course] ? RunHome : IntroScreen;
  return (
    <main className="device" data-course={course}>
      <ErrorBoundary key={route.name}>
        {route.name === 'test' && RUN_WORDS[course] ? (
          <Suspense fallback={<div className="stage" aria-busy="true" />}>
            <RunFlow course={course} challenge={invited?.course === course ? invited : null} onScores={record} onPractice={practice} onExit={goHome} />
          </Suspense>
        ) : route.name === 'test' || route.name === 'practice' ? (
          <Suspense fallback={<div className="stage" aria-busy="true" />}>
            <TestFlow
              key={routeToHash(route)}
              course={course}
              practice={route.name === 'practice' ? route.sound : null}
              challenge={route.name === 'test' && invited?.course === course ? invited : null}
              progress={progress}
              onScores={record}
              onPractice={practice}
              onExit={goHome}
            />
          </Suspense>
        ) : route.name === 'funnel' ? (
          <FunnelScreen onBack={goHome} />
        ) : (
          <Home course={course} progress={progress} challenge={invited} onCourse={setCourse} onStart={start} onPractice={practice} />
        )}
      </ErrorBoundary>
    </main>
  );
}
