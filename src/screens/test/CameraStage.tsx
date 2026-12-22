import { useRef, type ReactNode } from 'react';
import { CheckIcon, CloseIcon } from '../../components/icons';
import { TopBar } from '../../components/TopBar';
import { TARGET_MOUTH } from '../../render/speaking';
import type { Drill, Sound } from '../../drills/drills';
import { useI18n } from '../../i18n/I18n';
import type { StringKey } from '../../i18n/strings';
import type { ArticulationClass, Baseline } from '../../lips/types';
import { useLipStage } from '../../render/useLipStage';
import { useFaceLost } from '../../tracking/useFacePresence';
import type { LipSession } from '../../tracking/useLipSession';
import { useShapeMatch } from '../../tracking/useShapeMatch';
import './test-flow.css';

interface CameraStageProps {
  readonly session: LipSession;
  /** Null while the resting lips are being measured: the whole face is shown then. */
  readonly drill: Drill | null;
  readonly baseline: Baseline | null;
  readonly recording: boolean;
  /** The verdict is open on top: the panel below must not react to taps or keys. */
  readonly dimmed: boolean;
  readonly onExit: () => void;
  readonly children: ReactNode;
  /** Rendered over the whole stage (the result sheet), not inside the lower panel. */
  readonly overlay?: ReactNode;
}

/** Shapes the camera reliably tells from resting lips. Closed lips, tongue and a silent H look like resting ones. */
const VISIBLE: Readonly<Partial<Record<Sound, ArticulationClass>>> = { W: 'round', O: 'round', V: 'lipTeeth' };
const ACCENT = { en: '#FF6A13', es: '#FFC21A' } as const;

type ChipTone = 'live' | 'warn' | 'good' | 'plain';

function chipFor(faceLost: boolean, recording: boolean, coached: boolean, matched: boolean): { readonly key: StringKey; readonly tone: ChipTone } | null {
  if (faceLost) return { key: 'word.noFaceLive', tone: 'warn' };
  if (recording) return { key: 'word.recording', tone: 'live' };
  if (!coached) return null;
  return matched ? { key: 'word.shapeOk', tone: 'good' } : { key: 'word.shape', tone: 'plain' };
}

/** The camera, full screen: the whole face while measuring, then a close-up of the lips with the shape to copy on top. */
export function CameraStage({ session, drill, baseline, recording, dimmed, onExit, children, overlay }: CameraStageProps) {
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const faceLost = useFaceLost(session.tracker);
  const visible = drill && !dimmed ? (VISIBLE[drill.sound] ?? null) : null;
  const matched = useShapeMatch(session.tracker, baseline, visible);
  // A silent H has no shape of its own to copy.
  const target = drill && !dimmed && drill.sound !== 'H' ? TARGET_MOUTH[drill.sound] : null;
  useLipStage(session, canvasRef, {
    closeUp: drill !== null,
    recording,
    target,
    matched,
    baseline,
    accent: ACCENT[drill?.course ?? 'en'],
  });
  const chip = chipFor(faceLost, recording, target !== null, matched);

  return (
    <div className={`stage ${dimmed ? 'stage--dimmed' : ''}`}>
      <div className="stage__camera">
        <video ref={session.attachVideo} className="stage__video" muted playsInline autoPlay aria-hidden="true" />
        <canvas ref={canvasRef} className="stage__overlay" aria-hidden="true" />
      </div>
      <div className="stage__bar">
        <TopBar tone="night">
          <button type="button" className="icon-btn" aria-label={t('test.exit')} onClick={onExit}>
            <CloseIcon />
          </button>
        </TopBar>
        {chip ? (
          <p className={`chip chip--${chip.tone}`} role="status" data-testid="live-chip">
            {chip.tone === 'good' ? <CheckIcon size={16} /> : <span className="chip__dot" aria-hidden="true" />}
            {t(chip.key)}
          </p>
        ) : null}
      </div>
      <div className="stage__panel" inert={dimmed}>
        {children}
      </div>
      {overlay}
    </div>
  );
}
