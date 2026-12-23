import { useEffect, useState, useSyncExternalStore } from 'react';
import { analytics } from '../analytics/track';
import { useLatest } from '../app/useLatest';
import { misheard, wordParts } from '../drills/drills';
import { useI18n } from '../i18n/I18n';
import type { CalibrationHint } from '../lips/calibration';
import type { Baseline } from '../lips/types';
import { CALIBRATION_STEPS, useCalibration } from '../screens/test/useCalibration';
import type { Challenge } from '../share/challenge';
import { cameraFiles } from '../tracking/cameraFiles';
import type { LipSession } from '../tracking/useLipSession';
import { useShapeMatch } from '../tracking/useShapeMatch';
import type { SoundModel } from '../voice/soundModel';
import { captionFor, type Caption } from './caption';
import { CaptionBubble } from './CaptionBubble';
import { readyShape } from './readyShape';
import { RunHud } from './RunHud';
import type { OutcomeKind } from './runState';
import type { RunWord } from './runWords';
import { Scene } from './scene/Scene';
import type { SceneMotion } from './scene/SceneMotion';
import { playFinish, wakeSound } from './sfx';
import { CameraFace } from './sun/CameraFace';
import { Sun, type SunTone } from './sun/Sun';
import { useArt } from './useArt';
import { useOnScreen } from './useOnScreen';
import { useRun, type Run } from './useRun';
import { WordSign } from './WordSign';

interface RunStageProps {
  readonly words: readonly RunWord[];
  readonly session: LipSession;
  readonly voice: SoundModel | null;
  readonly challenge: Challenge | null;
  /** The browser is asking about the camera right now, or will in a moment. */
  readonly asking: boolean;
  /** Sound is coming in. */
  readonly awake: boolean;
  /** Asks for the camera and the microphone once more. */
  readonly onReopen: () => void;
  readonly onDone: (run: Run) => void;
  readonly onExit: () => void;
}

/** Height the run was laid out for: see run.css. */
const DESIGN_HEIGHT = 640;
/** Somebody without a face in the picture should not be stuck. */
const FACELESS_AFTER_MS = 6000;
const GOOD_MORNING_MS = 1000;
const HINT: Readonly<Record<CalibrationHint, Caption>> = {
  searching: { key: 'run.look', tone: 'plain' },
  closer: { key: 'run.closer', tone: 'plain' },
  hold: { key: 'run.hold', tone: 'plain' },
  ready: { key: 'run.ready', tone: 'good' },
};
const TONE: Readonly<Record<OutcomeKind, SunTone>> = { fly: 'good', clip: 'almost', crash: 'bad', again: 'plain', late: 'plain' };

/** Dawn, while the camera wakes up and learns the resting lips; then the run itself. */
export function RunStage({ words, session, voice, challenge, asking, awake, onReopen, onDone, onExit }: RunStageProps) {
  const { t, locale } = useI18n();
  const [motion, setMotion] = useState<SceneMotion | null>(null);
  const [baseline, setBaseline] = useState<Baseline | null>(null);
  const [part, setPart] = useState<'dawn' | 'morning' | 'run'>('dawn');
  const [slow, setSlow] = useState(false);
  const percent = useSyncExternalStore(cameraFiles.subscribe, cameraFiles.percent);
  const onScreen = useOnScreen();
  const ready = session.status === 'ready' && voice !== null;
  const deaf = session.status === 'ready' && session.meter === null;
  useArt(words);

  const wakeUp = (next: Baseline | null): void => {
    setBaseline(next);
    setPart('morning');
    analytics.track('calibrated', { face: next !== null });
  };
  const { hint, step } = useCalibration(part === 'dawn' && ready ? session.tracker : null, session.video, wakeUp, 0); // the cat jumping up is the sign that it worked

  const run = useRun({ words, session, baseline, voice, motion, active: part === 'run' && ready && awake && onScreen });
  const { state } = run;
  const { drill, obstacle, trap } = words[state.index]!;
  const inShape = useShapeMatch(session.tracker, baseline, part === 'run' && state.phase === 'approach' ? readyShape(drill) : null);

  useEffect(() => motion?.charge(inShape), [motion, inShape]);

  useEffect(() => {
    if (!motion) return undefined;
    if (part === 'dawn') motion.pose('sleep');
    if (part !== 'morning') return undefined;
    motion.wake();
    const timer = window.setTimeout(() => setPart('run'), GOOD_MORNING_MS);
    return () => window.clearTimeout(timer);
  }, [motion, part]);

  useEffect(() => {
    if (part !== 'dawn' || !ready) return undefined;
    const timer = window.setTimeout(() => setSlow(true), FACELESS_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [part, ready]);

  const finish = useLatest(() => {
    playFinish(run.outfits.length === 0);
    onDone(run);
  });
  const done = state.phase === 'done';
  useEffect(() => {
    if (done) finish.current();
  }, [done, finish]);

  const caption = (): Caption => {
    if (asking) return { key: 'run.ask', tone: 'plain' };
    if (deaf) return { key: 'run.noMic', tone: 'bad', tip: 'run.noMicTip' };
    if (!ready) return { key: 'run.wake', tone: 'plain' }; // in the middle of the run, too: nobody would hear the word
    if (part === 'run') return captionFor(state, drill, locale);
    return part === 'morning' ? HINT.ready : HINT[hint];
  };
  const tone = state.outcome ? TONE[state.outcome.kind] : 'plain';
  const loading = !asking && !ready && !deaf;

  return (
    <Scene
      className="run"
      designHeight={DESIGN_HEIGHT}
      obstacle={obstacle}
      sign={misheard(drill, trap).word.toUpperCase()}
      lang={drill.course}
      sound={wordParts(drill).sound.toUpperCase()}
      outfits={run.outfits}
      light={part === 'dawn' ? 'dawn' : 'day'}
      sun={
        <Sun tone={tone} filled={part === 'dawn' ? step / CALIBRATION_STEPS : null} spectrum={() => session.meter?.spectrum() ?? []} risen={ready}>
          <CameraFace session={session} baseline={baseline} motion={motion} />
        </Sun>
      }
      onMotion={setMotion}
    >
      <RunHud state={part === 'run' ? state : null} challenge={challenge} onExit={onExit} />
      {part === 'run' ? <WordSign index={state.index} drill={drill} said={state.phase === 'air'} tone={tone} result={state.outcome?.result ?? null} /> : null}
      <CaptionBubble caption={caption()} word={ready && part === 'run' && state.phase === 'approach' ? drill.word : null} lang={drill.course}>
        {loading && percent < 100 ? (
          <progress className="says__load" max={100} value={percent} aria-label={t('cal.downloading')} />
        ) : null}
        {deaf && !asking ? (
          <button type="button" className="btn btn--sun" onClick={onReopen}>
            {t('perm.retry')}
          </button>
        ) : null}
        {part === 'dawn' && ready && slow && !deaf ? (
          <button type="button" className="btn btn--sun" onClick={() => wakeUp(null)}>
            {t('run.faceless')}
          </button>
        ) : null}
        {part === 'run' && ready && !awake ? (
          <button
            type="button"
            className="btn btn--sun"
            onClick={() => {
              void session.meter?.resume();
              wakeSound();
            }}
          >
            {t('run.unmute')}
          </button>
        ) : null}
      </CaptionBubble>
    </Scene>
  );
}
