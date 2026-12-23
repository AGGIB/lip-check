import { useCallback, useEffect, useState } from 'react';
import { analytics } from '../analytics/track';
import type { CameraError } from '../app/flowReducer';
import type { Course, Sound } from '../drills/drills';
import { PermissionScreen } from '../screens/test/PermissionScreen';
import { inTrouble, SessionTrouble } from '../screens/test/SessionTrouble';
import { soundScores } from '../screens/test/verdict';
import { challengeUrl, type Challenge } from '../share/challenge';
import { cameraAlreadyAllowed } from '../tracking/cameraAlreadyAllowed';
import { cameraSupport } from '../tracking/cameraSupport';
import { useCamera, type CameraStatus } from '../tracking/useCamera';
import { useLipSession, type LipSession } from '../tracking/useLipSession';
import { useWakeCamera } from '../tracking/useWakeCamera';
import { loadVoiceModel } from '../voice/model';
import type { SoundModel } from '../voice/soundModel';
import { DawnStage } from './DawnStage';
import { RunFinal } from './final/RunFinal';
import { RunStage } from './RunStage';
import { runResults } from './runState';
import { RUN_WORDS } from './runWords';
import { wakeSound } from './sfx';
import { useHearing, type Hearing } from './useHearing';
import type { Run } from './useRun';
import './run.css';

interface RunFlowProps {
  readonly course: Course;
  readonly challenge: Challenge | null;
  readonly onScores: (scores: Readonly<Partial<Record<Sound, number>>>) => void;
  readonly onPractice: (sound: Sound) => void;
  readonly onExit: () => void;
}

const failure = (status: CameraStatus): CameraError | null => (status === 'idle' || status === 'asking' || status === 'ready' ? null : status);
/** The learner has just tapped "play": the question about the camera explains itself. */
const justTapped = (): boolean => (navigator as Partial<Navigator>).userActivation?.hasBeenActive === true;

/** What keeps the run from going on, with the way to try again. Both ears are downloads, too. */
function troubleOf(session: LipSession, hearing: Hearing, deaf: boolean, listen: () => void): LipSession | null {
  if (inTrouble(session)) return session;
  if (deaf) return { ...session, status: 'offline', retry: listen };
  return hearing === 'broken' ? { ...session, status: 'offline' } : null;
}

/** Camera → dawn → run → report. */
export function RunFlow({ course, challenge, onScores, onPractice, onExit }: RunFlowProps) {
  const words = RUN_WORDS[course]!;
  const camera = useCamera();
  const session = useLipSession(camera.stream);
  const { status, start, stop } = camera;
  const [missing] = useState(() => cameraSupport());
  /** Null until it is clear whether to ask with a screen of our own first. */
  const [invited, setInvited] = useState<boolean | null>(missing ? true : null);
  const [voice, setVoice] = useState<SoundModel | null>(null);
  const [deaf, setDeaf] = useState(false);
  const [report, setReport] = useState<Run | null>(null);
  const [round, setRound] = useState(0);
  /** The camera has worked: from here on nothing may take the run away from the learner. */
  const [opened, setOpened] = useState(false);
  const hearing = useHearing(session.meter);
  useWakeCamera(camera.stream, stop, session);

  const listen = useCallback(async (): Promise<void> => {
    setDeaf(false);
    const model = await loadVoiceModel();
    setVoice(model);
    setDeaf(model === null);
  }, []);

  const open = useCallback(async (): Promise<void> => {
    const next = await start();
    if (next === 'ready' && !opened) analytics.track('camera_granted');
    if (next === 'ready') setOpened(true);
    if (failure(next)) analytics.track('camera_denied', { reason: next });
  }, [start, opened]);

  useEffect(() => {
    if (missing) return undefined;
    let left = false;
    void listen();
    void cameraAlreadyAllowed().then((allowed) => {
      if (!left) setInvited(!allowed && !justTapped());
    });
    return () => {
      left = true;
    };
  }, [missing, listen]);

  // The camera is off on the report (the light goes out) and comes back for the next run, or after a phone call.
  useEffect(() => {
    if (report) stop();
    else if (invited === false && status === 'idle') void open();
  }, [report, invited, status, stop, open]);

  const done = (run: Run): void => {
    const results = runResults(run.state);
    const drills = words.map((w) => w.drill);
    onScores(soundScores(drills, results));
    setReport(run);
  };

  if (report) {
    const again = (): void => {
      setReport(null);
      setRound((n) => n + 1);
    };
    return <RunFinal course={course} words={words} run={report} challenge={challenge} onAgain={again} onPractice={onPractice} />;
  }

  const error = missing ?? failure(status);
  if (invited === null) return <div className="run" aria-busy="true" />;
  const question =
    invited || error ? (
      <PermissionScreen
        error={error}
        link={challenge ? challengeUrl(window.location.href, challenge) : window.location.href}
        busy={status === 'asking'}
        onAllow={() => {
          wakeSound();
          setInvited(false);
          void open();
        }}
        onBack={onExit}
        dress={{ stage: <DawnStage />, title: 'run.perm.title', camera: 'run.perm.camera', mic: 'run.perm.mic' }}
      />
    ) : null;
  if (question && !opened) return question;

  const trouble = troubleOf(session, hearing, deaf, () => void listen());
  return (
    <>
      <RunStage
        key={round}
        words={words}
        session={session}
        voice={voice}
        challenge={challenge}
        asking={status === 'asking'}
        awake={hearing === 'awake'}
        onReopen={stop}
        onDone={done}
        onExit={onExit}
      />
      {question ? <div className="run__question">{question}</div> : null}
      {trouble && !question ? (
        <div className="run__trouble">
          <SessionTrouble session={trouble} onBack={onExit} look="sun" />
        </div>
      ) : null}
    </>
  );
}
