import type { CSSProperties } from 'react';
import { CloseIcon } from '../../../src/components/icons';
import { TopBar } from '../../../src/components/TopBar';
import { useI18n } from '../../../src/i18n/I18n';
import { TARGET_MOUTH } from '../../../src/render/speaking';
import '../../../src/screens/final/final.css';
import { WordRows } from '../../../src/screens/final/WordRows';
import { ResultSheet } from '../../../src/screens/test/ResultSheet';
import '../../../src/screens/test/test-flow.css';
import { WordPanel } from '../../../src/screens/test/WordPanel';
import { FaceCamera } from '../canvases';
import { Card } from '../prints';
import type { Session, SessionWord } from '../session';
import { PHONE } from './Phone';

const noop = (): void => undefined;
/** The camera fills the app; its canvas is drawn finer than the screen for a sharp push-in. */
const CAMERA = { box: { w: PHONE.screenW, h: PHONE.screenH - PHONE.statusH }, density: 2, accent: '#FF6A13' } as const;

export interface StageState {
  /** Seconds into the footage shown by the selfie camera. */
  readonly footageAt: number;
  /** The voice heard so far while recording; null = not recording, the shape to copy is shown. */
  readonly voice: Session['voice']['rows'] | null;
  /** 0 = hidden below the screen, 1 = fully up. */
  readonly sheet: number;
  /** Correction mark progress: strike 0..1, then the fix 0..1. */
  readonly strike: number;
  readonly fix: number;
  /** Seconds since recording started, for the blinking dot. */
  readonly recordingFor: number;
  /** 0..1 progress of a tap ripple on the record button, or null. */
  readonly tap: number | null;
}

/** The app's camera screen (CameraStage markup) with the real WordPanel and ResultSheet, driven by time. */
export function WordStage({ word, state }: { readonly word: SessionWord; readonly state: StageState }) {
  const { t } = useI18n();
  const recording = state.voice !== null;
  const vars = {
    '--blink': Math.floor(state.recordingFor * 2) % 2 === 0 ? 1 : 0.25,
    '--strike': 1 - state.strike,
    '--fix': state.fix,
  } as CSSProperties;
  return (
    <div className={`stage ${state.sheet > 0 ? 'stage--dimmed' : ''}`} style={vars}>
      <div className="stage__camera">
        <FaceCamera {...CAMERA} footage={word.footage} seconds={state.footageAt} target={recording || state.sheet > 0 ? null : TARGET_MOUTH[word.drill.sound]} voice={state.voice} />
      </div>
      <div className="stage__bar">
        <TopBar tone="night">
          <button type="button" className="icon-btn" aria-label={t('test.exit')}>
            <CloseIcon />
          </button>
        </TopBar>
        {state.sheet > 0 ? null : (
          <p className={`chip chip--${recording ? 'live' : 'plain'}`} role="status">
            <span className="chip__dot" aria-hidden="true" />
            {t(recording ? 'word.recording' : 'word.shape')}
          </p>
        )}
      </div>
      <div className="stage__panel">
        <WordPanel drill={word.drill} index={0} count={3} recording={recording} active={false} ready onRecord={noop} onStop={noop} onRecalibrate={noop} />
      </div>
      {state.tap !== null ? (
        <span className="tap" style={{ left: '50%', top: 'calc(100% - 88px)', opacity: 1 - state.tap, transform: `scale(${0.5 + 0.7 * state.tap})` }} />
      ) : null}
      {state.sheet > 0 ? (
        <div className="sheet-slot" style={{ transform: `translateY(${(1 - state.sheet) * 100}%)` }}>
          <ResultSheet drill={word.drill} result={word.result} take={word.take} isLast={false} onRetry={noop} onNext={noop} />
        </div>
      ) : null}
    </div>
  );
}

/** The friend's report (FinalScreen's markup) after they took the challenge: their card against the sender's score. */
export function FriendResult({ session, name, reveal }: { readonly session: Session; readonly name: string; readonly reveal: number }) {
  const { t } = useI18n();
  const { friend, learner } = session;
  return (
    <div className="final">
      <TopBar />
      <p className="final__vs">{t('final.vs.win', { name, me: friend.card.score, them: learner.card.score })}</p>
      <div className="card">
        <Card card={friend.card} reveal={reveal} className="card__canvas" />
        <span className="btn btn--ink">{t('final.share')}</span>
      </div>
      <WordRows drills={friend.words.map((w) => w.drill)} results={friend.words.map((w) => w.result)} />
    </div>
  );
}
