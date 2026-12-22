import { useEffect, useRef } from 'react';
import type { ArticulationClass } from '../../lips/types';
import { LIVE_STYLE } from '../../render/drawLips';
import { drawMouthFrame } from '../../render/drawMouthFrame';
import { CROP_SIZE } from '../../tracking/mouthCrop';
import type { RecordedFrame } from '../../tracking/takeRecorder';

interface EvidenceStillProps {
  readonly frame: RecordedFrame;
  readonly focus: ArticulationClass | null;
  readonly focusColor: string;
  readonly label: string;
}

const STILL_STYLE = { ...LIVE_STYLE, lineWidth: 1.6 };

export const hasCloseUp = (frame: RecordedFrame | undefined): frame is RecordedFrame => Boolean(frame?.crop && frame.cropBox);

/** The exact frame the verdict is based on, with the lips outlined: proof, not just a score. */
export function EvidenceStill({ frame, focus, focusColor, label }: EvidenceStillProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, CROP_SIZE.w, CROP_SIZE.h);
    drawMouthFrame(ctx, frame, { x: 0, y: 0, w: CROP_SIZE.w, h: CROP_SIZE.h }, { overlay: STILL_STYLE, focus, focusColor, strokeScale: 1 });
  }, [frame, focus, focusColor]);

  return <canvas ref={canvasRef} className="still" width={CROP_SIZE.w} height={CROP_SIZE.h} role="img" aria-label={label} />;
}
