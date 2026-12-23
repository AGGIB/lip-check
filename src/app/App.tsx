import { useCallback, useEffect, useRef, useState } from 'react';
import { analytics } from '../analytics/track';
import { FunnelScreen } from '../screens/FunnelScreen';
import { IntroScreen } from '../screens/IntroScreen';
import type { Challenge } from '../share/challenge';
import { SOUND_SPEC, type Course, type Sound } from '../drills/drills';
import { useProgress } from '../progress/useProgress';
import { DAWN_ART, DEMO_ART, HOME_ART } from '../run/art/stageArt';
import { RunHome } from '../run/home/RunHome';
import { RUN_WORDS } from '../run/runWords';
import { artReady } from '../run/useArt';
import { cameraAlreadyAllowed } from '../tracking/cameraAlreadyAllowed';
import { cameraFiles } from '../tracking/cameraFiles';
import { cameraSupport } from '../tracking/cameraSupport';
import { faceWorker } from '../tracking/workerEngine';
import { loadVoiceModel } from '../voice/model';
import { ErrorBoundary } from './ErrorBoundary';
import { glide, type Glide } from './glide';
import { inOnePiece } from './inOnePiece';
import { reportError } from './reportError';
import { parseRoute, routeToHash, type Route } from './routes';
import { useCourse } from './useCourse';

// The camera test (MediaPipe, ~2/3 of the JS) loads on demand; the intro starts fetching it right away.
const loadTestFlow = () => import('../screens/test/TestFlow');
const TestFlow = inOnePiece(() => loadTestFlow().then((m) => m.TestFlow), <div className="stage" aria-busy="true" />);
const loadRunFlow = () => import('../run/RunFlow');
const RunFlow = inOnePiece(() => loadRunFlow().then((m) => m.RunFlow), <div className="stage stage--dawn" aria-busy="true" />);

const savesTraffic = (): boolean => (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true;

/** Fetches the camera test, lightest part first, so that it is ready by the time the learner has read the intro. */
async function warmUp(course: Course): Promise<void> {
  try {
    await (RUN_WORDS[course] ? loadRunFlow() : loadTestFlow());
    if (savesTraffic() || cameraSupport()) return;
    await loadVoiceModel();
    faceWorker.warmUp(await cameraFiles.load());
  } catch (error: unknown) {
    reportError('loading the camera test early', error); // the test tries again when it opens
  }
}

/**
 * What the screen in front of the learner shows, then what one tap leads to. On a slow line everything that is fetched
 * at the same time takes a share from the first picture, so the big downloads come after this.
 */
async function firstThings(screen: Route['name'], course: Course): Promise<void> {
  const next = RUN_WORDS[course] && screen !== 'practice' ? RunFlow : TestFlow;
  if (next === RunFlow && screen !== 'test') {
    await artReady(HOME_ART);
    await artReady(DEMO_ART);
  }
  await next.preload().catch(() => undefined); // the warm-up asks for the code once more, and says what is wrong
  if (next === RunFlow) await artReady(DAWN_ART);
}

const isFrontDoor = ({ name }: Route): boolean => name === 'home' || name === 'challenge';

/** The home screen and the run have the cat's world in common. */
const lookOf = (from: Route, to: Route): Glide => ((isFrontDoor(from) && to.name === 'test') || (from.name === 'test' && isFrontDoor(to)) ? 'curtain' : 'fade');

function useHashRoute(): readonly [Route, (route: Route) => void] {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  const shown = useRef(route);
  /** Going back with a swipe is a movement already, the browser's own. */
  const ours = useRef(false);
  useEffect(() => {
    const onChange = (): void => {
      const next = parseRoute(window.location.hash);
      const look = lookOf(shown.current, next);
      const animated = ours.current;
      [shown.current, ours.current] = [next, false];
      // The screen changes a few frames later, and a swipe back in between is there at once: it shows the address as it is then.
      if (animated) glide(look, () => setRoute(shown.current));
      else setRoute(next);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  const navigate = useCallback((next: Route) => {
    const hash = routeToHash(next);
    ours.current = hash !== window.location.hash;
    window.location.hash = hash;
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

  const learn = useCallback((next: Course) => glide('fade', () => setCourse(next)), [setCourse]);

  useEffect(() => {
    if (route.name === 'funnel') return;
    void cameraAlreadyAllowed(); // the run knows from its first frame whether there will be a question
    void firstThings(route.name, course).then(() => warmUp(course)); // downloads each part once, however often the learner comes back
  }, [route.name, course]);

  const Home = RUN_WORDS[course] ? RunHome : IntroScreen;
  return (
    <main className="device" data-course={course}>
      <ErrorBoundary key={route.name}>
        {route.name === 'test' && RUN_WORDS[course] ? (
          <RunFlow course={course} challenge={invited?.course === course ? invited : null} onScores={record} onPractice={practice} onExit={goHome} />
        ) : route.name === 'test' || route.name === 'practice' ? (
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
        ) : route.name === 'funnel' ? (
          <FunnelScreen onBack={goHome} />
        ) : (
          <Home course={course} progress={progress} challenge={invited} onCourse={learn} onStart={start} onPractice={practice} />
        )}
      </ErrorBoundary>
    </main>
  );
}
