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
const LINES = scaleStyle({ ...LIVE_STYLE, lines: 3 }, 0.8);

/** The learner in the sun: the camera follows the face, thin lines show that the lips are being read. */
export function CameraFace({ session, baseline, motion }: CameraFaceProps) {
  const { tracker, video, attachVideo } = session;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  /** Width of the sun on screen. */
  const sun = useRef(0);
  const latest = useLatest({ baseline, motion });

  // Sizes change when the phone is turned, not from frame to frame: asking for them on every frame would cost a layout.
  // Before the first tracked frame, and without tracking at all, the plain picture fills the sun.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!video || !canvas) return undefined;
    const place = (): void => {
      const { videoWidth: w, videoHeight: h } = video;
      const size = sun.current;
      if (!w || size === 0) return;
      video.style.width = `${w}px`;
      video.style.height = `${h}px`;
      video.style.transform = sunTransform(coverView({ w, h }, size), size);
    };
    const observer = new ResizeObserver(([entry]) => {
      sun.current = entry?.contentRect.width ?? 0;
      const px = Math.round(sun.current * Math.min(window.devicePixelRatio || 1, MAX_DPR));
      [canvas.width, canvas.height] = [px, px];
      place();
    });
    observer.observe(canvas);
    video.addEventListener('loadedmetadata', place);
    video.addEventListener('resize', place);
    return () => {
      observer.disconnect();
      video.removeEventListener('loadedmetadata', place);
      video.removeEventListener('resize', place);
    };
  }, [video]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!tracker || !video || !canvas || !ctx) return undefined;
    let view: SunView | null = null;
    return tracker.subscribe(({ points, features }, { width, height }) => {
      const size = sun.current;
      if (size === 0) return;
      if (points || !view) view = easeSun(view, faceView(points, { w: width, h: height }, size));
      video.style.transform = sunTransform(view, size);

      const dpr = canvas.width / size;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      if (!points) return;
      drawLipOverlay(ctx, points, LINES, sunMap(view, size));
      const { baseline: rest, motion: cat } = latest.current;
      if (features) cat?.face(mouthOf(features, rest), headTilt(points), eyesShut(points));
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
