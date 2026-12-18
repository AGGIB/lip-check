import { useEffect, useRef } from 'react';
import type { ArticulationClass } from '../../lips/types';
import { drawMouthFrame } from '../../render/drawMouthFrame';
import { LIVE_STYLE } from '../../render/drawLips';
import { CROP_SIZE } from '../../tracking/mouthCrop';
import type { RecordedFrame } from '../../tracking/takeRecorder';

interface EvidenceStillProps {
  readonly frame: RecordedFrame | undefined;
  readonly focus: ArticulationClass | null;
  readonly focusColor: string;
  readonly label: string;
}

const STILL_STYLE = { ...LIVE_STYLE, lineWidth: 1.6, dotRadius: 1.6, inner: 'rgba(255, 250, 244, 0.55)' };

/** The exact frame the verdict is based on, with the lips outlined — proof, not just a score. */
export function EvidenceStill({ frame, focus, focusColor, label }: EvidenceStillProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hasImage = Boolean(frame?.crop && frame.cropBox);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx || !frame) return;
    ctx.clearRect(0, 0, CROP_SIZE.w, CROP_SIZE.h);
    drawMouthFrame(ctx, frame, { x: 0, y: 0, w: CROP_SIZE.w, h: CROP_SIZE.h }, { overlay: STILL_STYLE, focus, focusColor, strokeScale: 1 });
  }, [frame, focus, focusColor]);

  if (!hasImage) return <div className="still still--empty" role="img" aria-label={label} />;
  return <canvas ref={canvasRef} className="still" width={CROP_SIZE.w} height={CROP_SIZE.h} role="img" aria-label={label} />;
}
