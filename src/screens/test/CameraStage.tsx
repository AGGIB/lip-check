import { useRef, type ReactNode } from 'react';
import { CloseIcon } from '../../components/icons';
import { TopBar } from '../../components/TopBar';
import { useI18n } from '../../i18n/I18n';
import { useLipOverlay } from '../../render/useLipOverlay';
import { useFaceLost } from '../../tracking/useFacePresence';
import type { LipSession } from '../../tracking/useLipSession';
import './test-flow.css';

interface CameraStageProps {
  readonly session: LipSession;
  readonly recording: boolean;
  readonly dimmed: boolean;
  readonly onExit: () => void;
  readonly children: ReactNode;
  /** Rendered over the whole stage (the result sheet), not inside the lower panel. */
  readonly overlay?: ReactNode;
}

function LiveChip({ recording, faceLost }: { readonly recording: boolean; readonly faceLost: boolean }) {
  const { t } = useI18n();
  if (!recording && !faceLost) return null;
  return (
    <p className={`chip ${faceLost ? 'chip--warn' : ''}`} role="status" data-testid="live-chip">
      <span className="chip__dot" aria-hidden="true" />
      {t(faceLost ? 'word.noFaceLive' : 'word.recording')}
    </p>
  );
}

/** Dark camera screen shared by calibration, the word prompt and the result: mirrored preview + live lip contour. */
export function CameraStage({ session, recording, dimmed, onExit, children, overlay }: CameraStageProps) {
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useLipOverlay(session.tracker, session.video, canvasRef);
  const faceLost = useFaceLost(session.tracker);

  return (
    <div className={`stage ${dimmed ? 'stage--dimmed' : ''}`}>
      <div className="stage__bar">
        <TopBar tone="night">
          <button type="button" className="icon-btn" aria-label={t('test.exit')} onClick={onExit}>
            <CloseIcon />
          </button>
        </TopBar>
      </div>
      <div className="stage__camera">
        <video ref={session.attachVideo} className="stage__video" muted playsInline autoPlay aria-hidden="true" />
        <canvas ref={canvasRef} className="stage__overlay" aria-hidden="true" />
        <LiveChip recording={recording} faceLost={faceLost} />
      </div>
      <div className="stage__panel">{children}</div>
      {overlay}
    </div>
  );
}
