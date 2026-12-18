import { useEffect, type RefObject } from 'react';
import type { LipTracker } from '../tracking/lipTracker';
import { coverTransform } from './cover';
import { drawLipOverlay, LIVE_STYLE, scaleStyle } from './drawLips';

const MAX_DPR = 2;

/** Draws the tracked lip contour over the mirrored camera preview, every tracked frame, outside React renders. */
export function useLipOverlay(tracker: LipTracker | null, video: HTMLVideoElement | null, canvasRef: RefObject<HTMLCanvasElement | null>): void {
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!tracker || !video || !canvas || !ctx) return undefined;
    const unsubscribe = tracker.subscribe((frame) => {
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const width = Math.round(canvas.clientWidth * dpr);
      const height = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      ctx.clearRect(0, 0, width, height);
      if (!frame.points) return;
      const { map } = coverTransform(video.videoWidth, video.videoHeight, width, height, true);
      drawLipOverlay(ctx, frame.points, scaleStyle(LIVE_STYLE, dpr), map);
    });
    return () => {
      unsubscribe();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [tracker, video, canvasRef]);
}
