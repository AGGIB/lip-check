import { useEffect, useReducer, useState } from 'react';
import { analytics } from '../../analytics/track';
import { flowReducer, initialFlow, type CameraError, type FlowPhase } from '../../app/flowReducer';
import { TEST_DRILLS, type Drill } from '../../drills/drills';
import { analyzeTake } from '../../lips/analyzeTake';
import { LIP_MODEL } from '../../lips/model';
import type { Baseline } from '../../lips/types';
import type { Challenge } from '../../share/challenge';
import { pruneTake, releaseTake, type RecordedTake } from '../../tracking/takeRecorder';
import { useCamera } from '../../tracking/useCamera';
import { useLipSession } from '../../tracking/useLipSession';
import { useTakeRecorder } from '../../tracking/useTakeRecorder';
import { FinalScreen } from '../final/FinalScreen';
import { CalibrationPanel } from './CalibrationPanel';
import { CameraStage } from './CameraStage';
import { PermissionScreen } from './PermissionScreen';
import { ResultSheet } from './ResultSheet';
import { useTakeStore } from './useTakeStore';
import { WordPanel } from './WordPanel';

interface TestFlowProps {
  readonly challenge: Challenge | null;
  readonly onExit: () => void;
}

/** Close-ups kept around the analysed window, for the evidence still and the share clip. */
const KEEP_MARGIN_FRAMES = 6;
const CAMERA_PHASES: ReadonlySet<FlowPhase> = new Set<FlowPhase>(['calibrating', 'word', 'result']);

function drillAt(index: number): Drill {
  const drill = TEST_DRILLS[index];
  if (!drill) throw new Error(`no test word at index ${index}`);
  return drill;
}

function keepRange(window: readonly [number, number]): readonly [number, number] {
  return window[1] < window[0] ? [0, -1] : [Math.max(0, window[0] - KEEP_MARGIN_FRAMES), window[1] + KEEP_MARGIN_FRAMES];
}

/** The 30-second accent check: permission → calibration → three words → report. Owns the camera and the takes. */
export function TestFlow({ challenge, onExit }: TestFlowProps) {
  const [flow, dispatch] = useReducer(flowReducer, TEST_DRILLS.length, initialFlow);
  const camera = useCamera();
  const session = useLipSession(camera.stream);
  const takes = useTakeStore();
  const [baseline, setBaseline] = useState<Baseline | null>(null);
  const inCamera = CAMERA_PHASES.has(flow.phase);
  const drill = drillAt(flow.wordIndex);
  const { start: startCamera, stop: stopCamera } = camera;

  // The camera is off on the report (the light goes out), and comes back for "take it again".
  useEffect(() => {
    if (flow.phase === 'final') stopCamera();
  }, [flow.phase, stopCamera]);
  useEffect(() => {
    if (inCamera && camera.status === 'idle') void startCamera();
  }, [inCamera, camera.status, startCamera]);

  const handleTake = (take: RecordedTake): void => {
    if (!baseline) {
      releaseTake(take);
      return;
    }
    const result = analyzeTake({ frames: take.frames, baseline }, drill, LIP_MODEL);
    takes.put(flow.wordIndex, pruneTake(take, keepRange(result.window)));
    analytics.track('take_recorded', { word: drill.word, status: result.status, score: result.score });
    dispatch({ type: 'TAKE_DONE', result });
  };
  const recorder = useTakeRecorder(session.tracker, session.video, flow.phase === 'word', handleTake);

  const allowCamera = async (): Promise<void> => {
    const status = await startCamera();
    if (status === 'ready') {
      analytics.track('camera_granted');
      dispatch({ type: 'CAMERA_READY' });
    } else if (status === 'denied' || status === 'unavailable') {
      analytics.track('camera_denied', { reason: status });
      dispatch({ type: 'CAMERA_FAILED', error: status });
    }
  };

  const calibrated = (next: Baseline): void => {
    setBaseline(next);
    analytics.track('calibrated');
    dispatch({ type: 'CALIBRATED' });
  };

  const restart = (): void => {
    takes.clear();
    setBaseline(null);
    dispatch({ type: 'RESTART' });
  };

  const record = (): void => {
    void session.meter?.resume(); // audio contexts start suspended until a tap
    recorder.begin();
  };

  const cameraError: CameraError | null = camera.status === 'denied' || camera.status === 'unavailable' ? camera.status : null;
  if (flow.phase === 'permission' || (inCamera && cameraError)) {
    return (
      <PermissionScreen
        error={flow.cameraError ?? cameraError}
        busy={camera.status === 'asking'}
        onAllow={() => void allowCamera()}
        onBack={onExit}
      />
    );
  }

  if (flow.phase === 'final') {
    return <FinalScreen drills={TEST_DRILLS} results={flow.results} takes={takes.snapshot()} challenge={challenge} onRestart={restart} />;
  }

  const result = flow.results[flow.wordIndex] ?? null;
  return (
    <CameraStage
      session={session}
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
            onNext={() => dispatch({ type: 'NEXT' })}
          />
        ) : null
      }
    >
      {flow.phase === 'calibrating' ? (
        <CalibrationPanel session={session} onCalibrated={calibrated} onBack={onExit} />
      ) : (
        <WordPanel
          drill={drill}
          index={flow.wordIndex}
          count={flow.wordCount}
          recording={recorder.recording}
          ready={flow.phase === 'word' && session.status === 'ready' && baseline !== null}
          onRecord={record}
          onStop={recorder.stop}
          onRecalibrate={() => dispatch({ type: 'RECALIBRATE' })}
        />
      )}
    </CameraStage>
  );
}
