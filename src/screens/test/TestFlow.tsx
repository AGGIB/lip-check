import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { analytics } from '../../analytics/track';
import { flowReducer, initialFlow, type CameraError, type FlowPhase } from '../../app/flowReducer';
import { PRACTICE, TEST_DRILLS, type Course, type Drill, type Sound } from '../../drills/drills';
import { DEFAULT_TUNING } from '../../judge/decide';
import { judgeWord } from '../../judge/judgeWord';
import { LIP_MODEL } from '../../lips/model';
import type { Baseline } from '../../lips/types';
import type { Progress } from '../../progress/progress';
import { challengeUrl, type Challenge } from '../../share/challenge';
import { cameraAlreadyAllowed } from '../../tracking/cameraAlreadyAllowed';
import { pruneTake, releaseTake, type RecordedTake } from '../../tracking/takeRecorder';
import { cameraSupport } from '../../tracking/cameraSupport';
import { useCamera } from '../../tracking/useCamera';
import { useLipSession } from '../../tracking/useLipSession';
import { useTakeRecorder } from '../../tracking/useTakeRecorder';
import { useWakeCamera } from '../../tracking/useWakeCamera';
import { loadVoiceModel } from '../../voice/model';
import type { SoundModel } from '../../voice/soundModel';
import { hush } from '../../voice/speaker';
import { FinalScreen } from '../final/FinalScreen';
import { PracticeDone } from '../final/PracticeDone';
import { CalibrationPanel } from './CalibrationPanel';
import { CameraStage } from './CameraStage';
import { PermissionScreen } from './PermissionScreen';
import { ResultSheet } from './ResultSheet';
import { inTrouble, SessionTrouble } from './SessionTrouble';
import { useTakeStore } from './useTakeStore';
import { soundScores } from './verdict';
import { WordPanel } from './WordPanel';

interface TestFlowProps {
  readonly course: Course;
  /** A sound to train with five words; null = the accent check with one word per sound. */
  readonly practice: Sound | null;
  readonly challenge: Challenge | null;
  readonly progress: Progress;
  readonly onScores: (scores: Readonly<Partial<Record<Sound, number>>>) => void;
  readonly onPractice: (sound: Sound) => void;
  readonly onExit: () => void;
}

/** Close-ups kept around the analysed window, for the evidence still and the share clip. */
const KEEP_MARGIN_FRAMES = 6;
const CAMERA_PHASES: ReadonlySet<FlowPhase> = new Set<FlowPhase>(['calibrating', 'word', 'result']);

function drillAt(drills: readonly Drill[], index: number): Drill {
  const drill = drills[index];
  if (!drill) throw new Error(`no word at index ${index}`);
  return drill;
}

function keepRange(window: readonly [number, number]): readonly [number, number] {
  return window[1] < window[0] ? [0, -1] : [Math.max(0, window[0] - KEEP_MARGIN_FRAMES), window[1] + KEEP_MARGIN_FRAMES];
}

/** Camera → resting lips → words → report. The same loop runs the accent check and the practice of one sound. */
export function TestFlow({ course, practice, challenge, progress, onScores, onPractice, onExit }: TestFlowProps) {
  const drills = practice ? PRACTICE[practice] : TEST_DRILLS[course];
  const [flow, dispatch] = useReducer(flowReducer, drills.length, initialFlow);
  const camera = useCamera();
  const session = useLipSession(camera.stream);
  const takes = useTakeStore();
  const [baseline, setBaseline] = useState<Baseline | null>(null);
  const [asked, setAsked] = useState(false);
  /** The browser opens the camera without a question: there is nothing to explain. */
  const [allowed, setAllowed] = useState(false);
  /** Said right away, not after a tap that cannot work. */
  const [missing] = useState(() => cameraSupport());
  const voice = useRef<SoundModel | null>(null);
  const alive = useRef(false);
  const [before, setBefore] = useState(practice ? (progress.sounds[practice]?.last ?? null) : null);
  const inCamera = CAMERA_PHASES.has(flow.phase);
  const drill = drillAt(drills, flow.wordIndex);
  const { start: startCamera, stop: stopCamera } = camera;
  useWakeCamera(camera.stream, stopCamera, session);

  const allowCamera = async (): Promise<void> => {
    const status = await startCamera();
    if (status === 'ready') {
      analytics.track('camera_granted');
      dispatch({ type: 'CAMERA_READY' });
    } else if (status !== 'idle' && status !== 'asking') {
      analytics.track('camera_denied', { reason: status });
      dispatch({ type: 'CAMERA_FAILED', error: status });
    }
  };

  // Someone who already said yes to the camera should not be asked by us again.
  useEffect(() => {
    let cancelled = false;
    alive.current = true;
    if (missing) {
      setAsked(true);
      return undefined;
    }
    void loadVoiceModel().then((model) => (voice.current = model));
    void cameraAlreadyAllowed().then((already) => {
      if (cancelled) return;
      setAsked(true);
      setAllowed(already);
      if (already) void allowCamera();
    });
    return () => {
      cancelled = true;
      alive.current = false;
    };
    // Runs once per visit to the camera: the flow is remounted for every new test or practice round.
  }, []);

  // The camera is off on the report (the light goes out), and comes back for another round.
  useEffect(() => {
    if (flow.phase === 'final') stopCamera();
  }, [flow.phase, stopCamera]);
  useEffect(() => {
    if (inCamera && camera.status === 'idle') void startCamera();
  }, [inCamera, camera.status, startCamera]);

  const handleTake = async (take: RecordedTake): Promise<void> => {
    voice.current ??= await loadVoiceModel(); // on a slow network the first word can be faster than the model
    if (!baseline || !alive.current) {
      releaseTake(take);
      return;
    }
    const models = { lips: LIP_MODEL, voice: voice.current, tuning: DEFAULT_TUNING };
    const result = judgeWord({ frames: take.frames, baseline }, take.audio, drill, models);
    takes.put(flow.wordIndex, pruneTake(take, keepRange(result.window)));
    analytics.track('take_recorded', { word: drill.word, status: result.status, score: result.score });
    dispatch({ type: 'TAKE_DONE', result });
  };
  const recorder = useTakeRecorder(session, flow.phase === 'word', handleTake);

  const calibrated = (next: Baseline): void => {
    setBaseline(next);
    analytics.track('calibrated');
    dispatch({ type: 'CALIBRATED' });
  };

  const next = (): void => {
    if (flow.wordIndex + 1 >= flow.wordCount) onScores(soundScores(drills, flow.results));
    dispatch({ type: 'NEXT' });
  };

  const restart = (): void => {
    if (practice) setBefore(progress.sounds[practice]?.last ?? null);
    takes.clear();
    setBaseline(null);
    dispatch({ type: 'RESTART' });
  };

  const record = (): void => {
    hush();
    void session.meter?.resume(); // audio contexts start suspended until a tap
    recorder.begin();
  };

  const snapshot = useMemo(() => (flow.phase === 'final' ? takes.snapshot() : null), [flow.phase, takes]);

  const cameraError: CameraError | null = camera.status === 'idle' || camera.status === 'asking' || camera.status === 'ready' ? null : camera.status;
  const error = flow.cameraError ?? cameraError ?? missing;
  /** The camera is opening, and its stage is the place to wait for it. */
  const opening = flow.phase === 'permission' && allowed && !error;
  if (!asked) return <div className="stage" aria-busy="true" />;
  if (!opening && (flow.phase === 'permission' || (inCamera && cameraError))) {
    return (
      <PermissionScreen
        error={error}
        link={challenge ? challengeUrl(window.location.href, challenge) : window.location.href}
        busy={camera.status === 'asking'}
        onAllow={() => void allowCamera()}
        onBack={onExit}
      />
    );
  }

  if (snapshot) {
    const report = { drills, results: flow.results, takes: snapshot, onPractice };
    return practice ? (
      <PracticeDone {...report} sound={practice} before={before} progress={progress} onAgain={restart} onHome={onExit} />
    ) : (
      <FinalScreen {...report} course={course} challenge={challenge} onRestart={restart} />
    );
  }

  const result = flow.results[flow.wordIndex] ?? null;
  const resting = opening || flow.phase === 'calibrating';
  return (
    <CameraStage
      session={session}
      drill={resting ? null : drill}
      baseline={baseline}
      recording={recorder.recording}
      dimmed={flow.phase === 'result'}
      onExit={onExit}
      overlay={
        flow.phase === 'result' && result ? (
          <ResultSheet
            drill={drill}
            result={result}
            take={takes.get(flow.wordIndex)}
            isLast={flow.wordIndex + 1 >= flow.wordCount}
            onRetry={() => dispatch({ type: 'RETRY' })}
            onNext={next}
          />
        ) : null
      }
    >
      {inTrouble(session) ? (
        <SessionTrouble session={session} onBack={onExit} />
      ) : resting ? (
        <CalibrationPanel session={session} onCalibrated={calibrated} />
      ) : (
        <WordPanel
          drill={drill}
          index={flow.wordIndex}
          count={flow.wordCount}
          recording={recorder.recording}
          active={flow.phase === 'word'}
          ready={flow.phase === 'word' && session.status === 'ready' && baseline !== null}
          onRecord={record}
          onStop={recorder.stop}
          onRecalibrate={() => dispatch({ type: 'RECALIBRATE' })}
        />
      )}
    </CameraStage>
  );
}
