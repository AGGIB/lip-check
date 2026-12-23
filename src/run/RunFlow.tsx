import { useCallback, useEffect, useRef, useState } from 'react';
import { analytics } from '../analytics/track';
import type { CameraError } from '../app/flowReducer';
import { glide, glideOver, type Glide } from '../app/glide';
import type { Course, Sound } from '../drills/drills';
import { useI18n } from '../i18n/I18n';
import { PermissionScreen } from '../screens/test/PermissionScreen';
import { inTrouble, SessionTrouble } from '../screens/test/SessionTrouble';
import { soundScores } from '../screens/test/verdict';
import { challengeUrl, type Challenge } from '../share/challenge';
import { cameraAlreadyAllowed, cameraProbablyAllowed } from '../tracking/cameraAlreadyAllowed';
import { cameraSupport } from '../tracking/cameraSupport';
import { useCamera, type CameraStatus } from '../tracking/useCamera';
import { useLipSession, type LipSession } from '../tracking/useLipSession';
import { useWakeCamera } from '../tracking/useWakeCamera';
import { loadVoiceModel } from '../voice/model';
import type { SoundModel } from '../voice/soundModel';
import { DAWN_ART } from './art/stageArt';
import { DawnStage } from './DawnStage';
import { RunFinal } from './final/RunFinal';
import { prepareRunPicture } from './final/runPicture';
import { RunStage } from './RunStage';
import { runResults, runScore } from './runState';
import { RUN_WORDS } from './runWords';
import { wakeSound } from './sfx';
import { useArtReady } from './useArt';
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

/** Whether to ask with a screen of our own first. Null: that is not clear yet. */
function firstGuess(missing: CameraError | null): boolean | null {
  if (missing) return true;
  return justTapped() ? false : null;
}

/** What keeps the run from going on, with the way to try again. Both ears are downloads, too. */
function troubleOf(session: LipSession, hearing: Hearing, deaf: boolean, listen: () => void): LipSession | null {
  if (inTrouble(session)) return session;
  if (deaf) return { ...session, status: 'offline', retry: listen };
  return hearing === 'broken' ? { ...session, status: 'offline' } : null;
}

/** The stage becomes the picture of the report. Without a single word that was understood there is no picture. */
const lookOf = ({ state }: Run): Glide => (runScore(state) === null ? 'fade' : 'frame');

/** Camera → dawn → run → report. */
export function RunFlow({ course, challenge, onScores, onPractice, onExit }: RunFlowProps) {
  const { t } = useI18n();
  const words = RUN_WORDS[course]!;
  const camera = useCamera();
  const session = useLipSession(camera.stream);
  const { status, start, stop } = camera;
  const [missing] = useState(() => cameraSupport());
  const [invited, setInvited] = useState(() => firstGuess(missing));
  /** The browser opens the camera without a question: there is nothing to announce. */
  const [allowed, setAllowed] = useState(cameraProbablyAllowed);
  /** What the camera answered last time, until it lets us in. The question stays on screen with it while it is asked again. */
  const [refused, setRefused] = useState<CameraError | null>(null);
  const [voice, setVoice] = useState<SoundModel | null>(null);
  const [deaf, setDeaf] = useState(false);
  const [report, setReport] = useState<Run | null>(null);
  const [round, setRound] = useState(0);
  /** The camera has worked: from here on nothing may take the run away from the learner. */
  const [opened, setOpened] = useState(false);
  const here = useRef(false);
  const hearing = useHearing(session.meter);
  const dressed = useArtReady(DAWN_ART);
  useWakeCamera(camera.stream, stop, session);

  const listen = useCallback(async (): Promise<void> => {
    setDeaf(false);
    const model = await loadVoiceModel();
    setVoice(model);
    setDeaf(model === null);
  }, []);

  const open = useCallback(async (): Promise<boolean> => {
    const next = await start();
    if (next === 'ready' && !opened) analytics.track('camera_granted');
    const refusal = failure(next);
    if (refusal) {
      analytics.track('camera_denied', { reason: refusal });
      setRefused(refusal);
    }
    return next === 'ready';
  }, [start, opened]);

  const error = missing ?? failure(status) ?? refused;
  const asks = Boolean(invited || error);
  // Not as soon as the camera answers: a question that is still on screen leaves as a whole screen, with its curtain.
  useEffect(() => {
    if (status === 'ready' && !asks) setOpened(true);
  }, [status, asks]);

  useEffect(() => {
    if (missing) return undefined;
    let left = false;
    void listen();
    void cameraAlreadyAllowed().then((already) => {
      if (left) return;
      setAllowed(already);
      setInvited(!already && !justTapped());
    });
    return () => {
      left = true;
    };
  }, [missing, listen]);

  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  // The camera is off on the report (the light goes out) and comes back for the next run, or after a phone call.
  useEffect(() => {
    if (!report) {
      if (invited === false && status === 'idle') void open();
      return undefined;
    }
    let back = false;
    void glideOver().then(() => {
      if (!back) stop();
    });
    return () => {
      back = true;
    };
  }, [report, invited, status, stop, open]);

  const done = async (run: Run): Promise<void> => {
    const results = runResults(run.state);
    const drills = words.map((w) => w.drill);
    onScores(soundScores(drills, results));
    await prepareRunPicture(run, course, words, t);
    if (here.current) glide(lookOf(run), () => setReport(run));
  };

  /** The curtain that takes the flow away comes a few frames later: a report drawn in the meantime would cut it off. */
  const leave = (): void => {
    here.current = false;
    onExit();
  };

  if (report) {
    const again = (): void =>
      glide(lookOf(report), () => {
        setRefused(null); // it was about a camera that has been switched off since
        setReport(null);
        setRound((n) => n + 1);
      });
    return <RunFinal course={course} words={words} run={report} challenge={challenge} onAgain={again} onPractice={onPractice} />;
  }

  if (invited === null || !(dressed || invited || error)) return <div className="run" aria-busy="true" />; // the stage comes in whole
  const question = asks ? (
    <PermissionScreen
      error={error}
      link={challenge ? challengeUrl(window.location.href, challenge) : window.location.href}
      busy={status === 'asking' || status === 'ready'}
      onAllow={() => {
        wakeSound();
        if (error) {
          // It may refuse again, and later than a curtain can start: nothing moves until it has answered.
          void open().then((ready) => {
            if (!ready || !here.current) return; // gone back in the meantime: that curtain is not to be cut off
            glide('curtain', () => {
              setRefused(null);
              setInvited(false);
            });
          });
          return;
        }
        glide('curtain', () => setInvited(false)); // the browser asks its question over the run that waits behind
        void open();
      }}
      onBack={leave}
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
        asking={status === 'asking' && !allowed && !opened}
        awake={hearing === 'awake'}
        onReopen={stop}
        onDone={(run) => void done(run)}
        onExit={leave}
      />
      {question ? <div className="run__question">{question}</div> : null}
      {trouble && !question ? (
        <div className="run__trouble">
          <SessionTrouble session={trouble} onBack={leave} look="sun" />
        </div>
      ) : null}
    </>
  );
}
