import { useEffect, type RefObject } from 'react';
import { useLatest } from '../app/useLatest';
import type { Baseline } from '../lips/types';
import type { LipSession } from '../tracking/useLipSession';
import { drawLipOverlay, facePose, LIVE_STYLE, scaleStyle, trackedMouth } from './drawLips';
import { drawLipPrint, lipPrintLines, smoothPath } from './lipPrint';
import { mouthShape, placeMouth, type MouthShape } from './lipShapes';
import { easeView, lipView, viewMap, viewTransform, wideView, type LipView } from './lipView';

const MAX_DPR = 2;
/** Moments of voice kept around the lips, newest at the lips. */
const VOICE_ROWS = 20;
const RIPPLES = 11;
const PAPER = '#FFFAF4';
const GOOD = '#4FD896';

export interface StageLook {
  /** Zoom from the whole face to the lips. */
  readonly closeUp: boolean;
  /** Draw the voice as ripples around the lips. */
  readonly recording: boolean;
  /** The shape to copy, drawn dashed around the learner's mouth. */
  readonly target: MouthShape | null;
  readonly matched: boolean;
  readonly baseline: Baseline | null;
  /** Colour of the voice. */
  readonly accent: string;
}

function drawTarget(ctx: CanvasRenderingContext2D, look: StageLook, cx: number, cy: number, half: number, angle: number, dpr: number): void {
  if (!look.target) return;
  const mouth = placeMouth(mouthShape(look.target), cx, cy, half, angle);
  ctx.save();
  ctx.strokeStyle = look.matched ? GOOD : look.accent;
  ctx.lineWidth = (look.matched ? 4 : 3) * dpr;
  if (!look.matched) ctx.setLineDash([9 * dpr, 7 * dpr]);
  ctx.lineCap = 'round';
  for (const outline of [mouth.outer, mouth.inner]) {
    ctx.beginPath();
    smoothPath(ctx, outline);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Everything drawn over the camera, on every tracked frame and outside React renders: moves the picture onto the lips,
 * then draws their contour lines, the shape to copy and, while a word is recorded, the voice.
 */
export function useLipStage(session: LipSession, canvasRef: RefObject<HTMLCanvasElement | null>, look: StageLook): void {
  const { tracker, video, meter } = session;
  const lookRef = useLatest(look);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!tracker || !video || !canvas || !ctx) return undefined;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let view: LipView | null = null;
    let voice: readonly (readonly number[])[] = [];

    const unsubscribe = tracker.subscribe((frame) => {
      const now = lookRef.current;
      const box = { w: canvas.clientWidth, h: canvas.clientHeight };
      const source = { w: video.videoWidth, h: video.videoHeight };
      if (box.w === 0 || box.h === 0) return;
      const wanted = now.closeUp && frame.points ? lipView(frame.points, source, box) : now.closeUp && view ? view : wideView(source, box);
      view = still ? wanted : easeView(view, wanted);
      video.style.width = `${source.w}px`;
      video.style.height = `${source.h}px`;
      video.style.transform = viewTransform(view, box);

      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const [w, h] = [Math.round(box.w * dpr), Math.round(box.h * dpr)];
      if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
      ctx.clearRect(0, 0, w, h);
      voice = now.recording && meter ? [...voice.slice(1 - VOICE_ROWS), meter.spectrum()] : [];
      if (!frame.points) return;

      const css = viewMap(view, box);
      const map = (p: { x: number; y: number }): { x: number; y: number } => {
        const q = css(p);
        return { x: q.x * dpr, y: q.y * dpr };
      };
      const mouth = trackedMouth(frame.points, map);
      if (!mouth) return;
      if (now.recording) {
        const { ripples } = lipPrintLines({ mouth, voice, inside: 0, outside: RIPPLES, gap: 0.09, swing: 2.4 });
        drawLipPrint(ctx, { lips: [], ripples }, { line: now.accent, cavity: 'transparent', teeth: PAPER, tongue: PAPER, width: 2.6 * dpr, near: 1, far: 0.15 });
      }
      drawLipOverlay(ctx, frame.points, scaleStyle(LIVE_STYLE, dpr), map);
      const pose = facePose(frame.points, map);
      if (!now.recording && pose && now.baseline) {
        const [left, right] = [mouth.outer[0], mouth.outer[mouth.outer.length / 2]];
        if (left && right) {
          drawTarget(ctx, now, (left.x + right.x) / 2, (left.y + right.y) / 2, (now.baseline.mouthWidth * pose.eyes) / 2, pose.angle, dpr);
        }
      }
    });
    return () => {
      unsubscribe();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [tracker, video, meter, canvasRef, lookRef]);
}
