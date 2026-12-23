import { useEffect, useRef } from 'react';
import { useLatest } from '../../app/useLatest';
import type { Baseline } from '../../lips/types';
import { drawLipOverlay, LIVE_STYLE, scaleStyle } from '../../render/drawLips';
import type { LipSession } from '../../tracking/useLipSession';
import { mouthOf } from '../catMouth';
import type { SceneMotion } from '../scene/SceneMotion';
import { coverView, easeSun, eyesShut, faceView, headTilt, sunMap, sunTransform, type SunView } from './sunView';

interface CameraFaceProps {
  readonly session: LipSession;
  readonly baseline: Baseline | null;
  /** The cat, who repeats what the face does. */
  readonly motion: SceneMotion | null;
}

const MAX_DPR = 2;

/** The learner in the sun: the camera follows the face, thin lines show that the lips are being read. */
export function CameraFace({ session, baseline, motion }: CameraFaceProps) {
  const { tracker, video, attachVideo } = session;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const latest = useLatest({ baseline, motion });

  // Before the first tracked frame, and without tracking at all, the plain picture fills the sun.
  useEffect(() => {
    if (!video) return undefined;
    const place = (): void => {
      const size = video.parentElement?.clientWidth ?? 0;
      if (!video.videoWidth || size === 0) return;
      video.style.width = `${video.videoWidth}px`;
      video.style.height = `${video.videoHeight}px`;
      video.style.transform = sunTransform(coverView({ w: video.videoWidth, h: video.videoHeight }, size), size);
    };
    place();
    video.addEventListener('loadedmetadata', place);
    return () => video.removeEventListener('loadedmetadata', place);
  }, [video]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!tracker || !video || !canvas || !ctx) return undefined;
    let view: SunView | null = null;
    return tracker.subscribe((frame) => {
      const size = canvas.clientWidth;
      if (size === 0 || !video.videoWidth) return;
      const source = { w: video.videoWidth, h: video.videoHeight };
      if (frame.points || !view) view = easeSun(view, faceView(frame.points, source, size));
      video.style.width = `${source.w}px`;
      video.style.height = `${source.h}px`;
      video.style.transform = sunTransform(view, size);

      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const px = Math.round(size * dpr);
      if (canvas.width !== px) [canvas.width, canvas.height] = [px, px];
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      const { baseline: rest, motion: cat } = latest.current;
      if (!frame.points) return;
      drawLipOverlay(ctx, frame.points, scaleStyle({ ...LIVE_STYLE, lines: 3 }, 0.8), sunMap(view, size));
      if (frame.features) cat?.face(mouthOf(frame.features, rest), headTilt(frame.points), eyesShut(frame.points));
    });
  }, [tracker, video, latest]);

  return (
    <>
      <video ref={attachVideo} className="sun__video" muted playsInline autoPlay aria-hidden="true" />
      <canvas ref={canvasRef} className="sun__lips" aria-hidden="true" />
      <span className="sun__light" />
    </>
  );
}
