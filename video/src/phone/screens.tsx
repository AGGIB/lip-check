import type { CSSProperties } from 'react';
import { CloseIcon } from '../../../src/components/icons';
import { TopBar } from '../../../src/components/TopBar';
import { useI18n } from '../../../src/i18n/I18n';
import type { StringKey } from '../../../src/i18n/strings';
import type { Tier } from '../../../src/lips/scoring';
import '../../../src/screens/final/final.css';
import { ResultSheet } from '../../../src/screens/test/ResultSheet';
import '../../../src/screens/test/test-flow.css';
import { WordPanel } from '../../../src/screens/test/WordPanel';
import { CLIP } from '../../../src/share/clipTimeline';
import { FaceCamera, ShareClip } from '../canvases';
import { clamp01 } from '../motion';
import type { Session, SessionWord } from '../session';
import { PHONE } from './Phone';

const noop = (): void => undefined;
const APP_H = PHONE.screenH - PHONE.statusH;
/** The camera block is 54% of the stage (test-flow.css); the canvas is drawn at 2× for a sharp push-in. */
const CAMERA = { w: PHONE.screenW * 2, h: Math.round(APP_H * 0.54) * 2 } as const;

export interface StageState {
  /** Seconds into the footage shown by the selfie camera. */
  readonly footageAt: number;
  readonly recording: boolean;
  /** 0 = hidden below the screen, 1 = fully up. */
  readonly sheet: number;
  /** Correction mark progress: strike 0..1, then the fix 0..1. */
  readonly strike: number;
  readonly fix: number;
  /** Seconds since recording started, for the blinking dot and the pulse ring. */
  readonly recordingFor: number;
  /** 0..1 progress of a tap ripple on the record button, or null. */
  readonly tap: number | null;
}

/** The app's camera screen (CameraStage markup) with the real WordPanel and ResultSheet, driven by time. */
export function WordStage({ word, state }: { readonly word: SessionWord; readonly state: StageState }) {
  const { t } = useI18n();
  const pulse = (state.recordingFor % 1.1) / 1.1;
  const vars = {
    '--blink': Math.floor(state.recordingFor * 2) % 2 === 0 ? 1 : 0.25,
    '--pulse-opacity': 0.9 * (1 - pulse),
    '--pulse-scale': 1 + 0.4 * (1 - (1 - pulse) ** 3),
    '--strike': 1 - state.strike,
    '--fix': state.fix,
  } as CSSProperties;
  return (
    <div className={`stage ${state.sheet > 0 ? 'stage--dimmed' : ''}`} style={vars}>
      <div className="stage__bar">
        <TopBar tone="night">
          <button type="button" className="icon-btn" aria-label={t('test.exit')}>
            <CloseIcon />
          </button>
        </TopBar>
      </div>
      <div className="stage__camera">
        <FaceCamera footage={word.footage} seconds={state.footageAt} width={CAMERA.w} height={CAMERA.h} zoom={4.4} mouthAt={0.56} />
        {state.recording ? (
          <p className="chip" role="status">
            <span className="chip__dot" aria-hidden="true" />
            {t('word.recording')}
          </p>
        ) : null}
      </div>
      <div className="stage__panel">
        <WordPanel drill={word.drill} index={0} count={3} recording={state.recording} ready onRecord={noop} onStop={noop} onRecalibrate={noop} />
      </div>
      {state.tap !== null ? (
        <span
          className="tap"
          style={{ left: '50%', top: 'calc(100% - 146px)', opacity: 1 - state.tap, transform: `scale(${0.5 + 0.7 * state.tap})` }}
        />
      ) : null}
      {state.sheet > 0 ? (
        <div className="sheet-slot" style={{ transform: `translateY(${(1 - state.sheet) * 100}%)` }}>
          <ResultSheet drill={word.drill} result={word.result} take={word.take} isLast={false} onRetry={noop} onNext={noop} />
        </div>
      ) : null}
    </div>
  );
}

const TIER: Readonly<Record<Tier, StringKey>> = {
  native: 'final.tier.native',
  close: 'final.tier.close',
  accent: 'final.tier.accent',
  strong: 'final.tier.strong',
};

/** The friend's result screen (FinalScreen's hero and rows), after they took the challenge. */
export function FriendResult({ session, name, count }: { readonly session: Session; readonly name: string; readonly count: number }) {
  const { t } = useI18n();
  const { summary, rows } = session.friend;
  const shown = Math.round(summary.score * clamp01(count));
  return (
    <div className="final">
      <TopBar />
      <section className="final__hero">
        <p className="final__score">
          <span className="final__number">{shown}</span>
          <span className="final__outof">{t('final.outOf')}</span>
        </p>
        <h1 className="final__tier">{t(TIER[summary.tier])}</h1>
        <p className="final__vs">{t('final.vs.win', { name, me: summary.score, them: session.summary.score })}</p>
      </section>
      <ol className="rows">
        {rows.map((row) => (
          <li key={row.drill.id} className={`row row--${row.tone}`}>
            <span className="row__word">
              <span className="row__sound">{row.drill.word.slice(0, row.drill.soundLetters)}</span>
              {row.drill.word.slice(row.drill.soundLetters)}
            </span>
            <span className="row__status">{row.row}</span>
            <span className="row__score">{row.score}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The share clip as the learner sees it before posting: full width, with the app's share button under it. */
export function ClipViewer({ session, ms }: { readonly session: Session; readonly ms: number }) {
  const { t } = useI18n();
  const height = (PHONE.screenW * CLIP.height) / CLIP.width;
  return (
    <div className="viewer">
      <ShareClip content={session.clip} scenes={session.clipScenes} ms={ms} className="viewer__clip" />
      <div className="viewer__actions" style={{ top: height + 12 }}>
        <button type="button" className="btn btn--primary">
          {t('final.shareVideoNow')}
        </button>
      </div>
    </div>
  );
}
