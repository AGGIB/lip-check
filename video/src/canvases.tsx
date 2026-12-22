import { useLayoutEffect, useMemo, useRef, type DependencyList, type RefObject } from 'react';
import { MOUTH_CORNER_LEFT, MOUTH_CORNER_RIGHT } from '../../src/lips/landmarks';
import type { Point } from '../../src/lips/types';
import { drawLipOverlay, facePose, LIVE_STYLE, scaleStyle, trackedMouth } from '../../src/render/drawLips';
import { drawLipPrint, lipPrintLines, smoothPath } from '../../src/render/lipPrint';
import { mouthShape, placeMouth, type MouthShape } from '../../src/render/lipShapes';
import { lipView, viewMap } from '../../src/render/lipView';
import { CLIP, type ClipScene } from '../../src/share/clipTimeline';
import { drawClipFrame, type ClipContent } from '../../src/share/drawClip';
import { frameIndex, type Footage } from './footage';

/**
 * Canvases that draw synchronously in a layout effect, so a frame is complete as soon as React commits it:
 * the renderer can take the screenshot right after seek(t).
 */
export function useDraw(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void, deps: DependencyList): RefObject<HTMLCanvasElement | null> {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    draw(ctx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

const mouthWidth = (points: readonly Point[]): number => {
  const l = points[MOUTH_CORNER_LEFT];
  const r = points[MOUTH_CORNER_RIGHT];
  return l && r ? Math.hypot(l.x - r.x, l.y - r.y) : 0;
};

export const mouthCentre = (points: readonly Point[]): Point => {
  const l = points[MOUTH_CORNER_LEFT] ?? { x: 0, y: 0 };
  const r = points[MOUTH_CORNER_RIGHT] ?? { x: 0, y: 0 };
  return { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 };
};

/** Median mouth width and centre over a clip: a steady "camera" that does not breathe with every frame. */
export function useSteadyMouth(footage: Footage): { readonly width: number; readonly centre: Point } {
  return useMemo(() => {
    const tracked = footage.frames.flatMap((f) => (f.points ? [f.points] : []));
    const median = (values: number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
    return {
      width: median(tracked.map(mouthWidth)) || 1,
      centre: { x: median(tracked.map((p) => mouthCentre(p).x)), y: median(tracked.map((p) => mouthCentre(p).y)) },
    };
  }, [footage]);
}

/** The voice as rings around a mouth: the video's signature and the app's own drawing. */
export interface Rings {
  /** Loudness rows, oldest first. Empty = calm rings. */
  readonly voice: readonly (readonly number[])[];
  readonly count: number;
  readonly color: string;
  /** Distance between rings, as a share of the mouth's half-width, and how far the voice bends them. */
  readonly gap?: number;
  readonly swing?: number;
  readonly width?: number;
  readonly far?: number;
}

export function drawRings(ctx: CanvasRenderingContext2D, mouth: Parameters<typeof lipPrintLines>[0]['mouth'], rings: Rings): void {
  if (rings.count < 1) return;
  const { ripples } = lipPrintLines({ mouth, voice: rings.voice, inside: 0, outside: rings.count, gap: rings.gap ?? 0.1, swing: rings.swing ?? 2 });
  const ink = { line: rings.color, cavity: 'transparent', teeth: 'transparent', tongue: 'transparent', width: rings.width ?? 4, near: 1, far: rings.far ?? 0.12 };
  drawLipPrint(ctx, { lips: [], ripples }, ink);
}

interface FaceProps {
  readonly footage: Footage;
  readonly seconds: number;
  /** The app's camera area in CSS pixels; the canvas is drawn `density` times finer for a sharp push-in. */
  readonly box: { readonly w: number; readonly h: number };
  readonly density: number;
  readonly accent: string;
  /** The shape to copy, dashed over the mouth, as before a take. */
  readonly target: MouthShape | null;
  /** The voice while a word is recorded. */
  readonly voice: readonly (readonly number[])[] | null;
}

/** The app's camera as useLipStage draws it: the lips held in a mirrored close-up, contour lines, target or voice. */
export function FaceCamera({ footage, seconds, box, density, accent, target, voice }: FaceProps) {
  const [width, height] = [box.w * density, box.h * density];
  const view = useMemo(() => {
    const first = footage.frames.find((f) => f.points)?.points;
    if (!first) throw new Error(`no tracked face in ${footage.id}`);
    return lipView(first, { w: footage.width, h: footage.height }, box);
  }, [footage, box]);
  const ref = useDraw(
    width,
    height,
    (ctx) => {
      const i = frameIndex(footage, seconds);
      const image = footage.images[i];
      const points = footage.frames[i]?.points;
      if (!image) return;
      const css = viewMap(view, box);
      const map = (p: Point): Point => {
        const q = css(p);
        return { x: q.x * density, y: q.y * density };
      };
      const [topRight, bottomLeft] = [map({ x: 0, y: 0 }), map({ x: footage.width, y: footage.height })];
      ctx.save();
      ctx.imageSmoothingQuality = 'high';
      ctx.translate(topRight.x, topRight.y);
      ctx.scale(-1, 1);
      ctx.drawImage(image, 0, 0, topRight.x - bottomLeft.x, bottomLeft.y - topRight.y);
      ctx.restore();
      const mouth = points ? trackedMouth(points, map) : null;
      if (!points || !mouth) return;
      if (voice) drawRings(ctx, mouth, { voice, count: 11, color: accent, gap: 0.09, swing: 2.4, width: 2.6 * density, far: 0.15 });
      drawLipOverlay(ctx, points, scaleStyle(LIVE_STYLE, density), map);
      const pose = facePose(points, map);
      if (!target || !pose) return;
      const [left, right] = [map(points[MOUTH_CORNER_LEFT] ?? { x: 0, y: 0 }), map(points[MOUTH_CORNER_RIGHT] ?? { x: 0, y: 0 })];
      const shape = placeMouth(mouthShape(target), (left.x + right.x) / 2, (left.y + right.y) / 2, Math.hypot(right.x - left.x, right.y - left.y) / 2, pose.angle);
      ctx.save();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3 * density;
      ctx.lineCap = 'round';
      ctx.setLineDash([9 * density, 7 * density]);
      for (const outline of [shape.outer, shape.inner]) {
        ctx.beginPath();
        smoothPath(ctx, outline);
        ctx.stroke();
      }
      ctx.restore();
    },
    [footage, seconds, view, box, density, accent, target, voice],
  );
  return <canvas ref={ref} width={width} height={height} aria-hidden="true" />;
}

interface ShareClipProps {
  readonly content: ClipContent;
  readonly scenes: readonly ClipScene[];
  /** Clip time in ms. */
  readonly ms: number;
  readonly className?: string;
}

/** The app's own 9:16 share clip, drawn by its renderer at an exact time (the app records the same frames). */
export function ShareClip({ content, scenes, ms, className }: ShareClipProps) {
  const ref = useDraw(CLIP.width, CLIP.height, (ctx) => drawClipFrame(ctx, content, scenes, ms), [content, scenes, ms]);
  return <canvas ref={ref} width={CLIP.width} height={CLIP.height} className={className} aria-hidden="true" />;
}

export interface HalftoneLook {
  /** Dot colour and the background the dots sit on. */
  readonly dot: string;
  readonly ground: string;
  /** Dots grow with brightness on a dark ground, with darkness on a light one. */
  readonly bright: boolean;
}

interface HalftoneProps {
  readonly footage: Footage;
  readonly seconds: number;
  readonly width: number;
  readonly height: number;
  /** Frame width in mouth widths: how tight the shot is. */
  readonly zoom: number;
  /** Where the mouth sits in the frame, as shares of its width and height. */
  readonly mouthX?: number;
  readonly mouthY?: number;
  /** Halftone cell in pixels. */
  readonly cell?: number;
  readonly look: HalftoneLook;
  /** 0..1: the lips as contour lines, in `lineColor`. */
  readonly contour?: number;
  readonly lineColor?: string;
  /** Rings spreading from the lips. */
  readonly rings?: Rings | null;
  /** 0..1: how much of the 478-point face mesh has appeared. */
  readonly mesh?: number;
  readonly meshColor?: string;
}

const LUMA_FLOOR = 0.16;
const LUMA_CEILING = 0.78;
/**
 * Dot sizes come in steps, like a coarse print screen. Besides the look, it keeps the picture still where the face
 * is still: sensor noise no longer nudges every dot on every frame, so only the moving mouth changes.
 */
const TONE_STEPS = 8;

/**
 * The face as the model sees it: a halftone of the real footage with the real tracked landmarks on top. The source
 * is 360 × 288 studio video, so it is drawn as crisp dots rather than blown up into blur.
 */
export function HalftoneFace({ footage, seconds, width, height, zoom, mouthX = 0.5, mouthY = 0.5, cell = 16, look, contour = 0, lineColor = '#FFFAF4', rings = null, mesh = 0, meshColor = '#FFFAF4' }: HalftoneProps) {
  const steady = useSteadyMouth(footage);
  const sampler = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(width / cell) + 1;
    canvas.height = Math.ceil(height / (cell * 0.866)) + 1;
    return canvas;
  }, [width, height, cell]);
  const ref = useDraw(
    width,
    height,
    (ctx) => {
      const i = frameIndex(footage, seconds);
      const image = footage.images[i];
      const sample = sampler.getContext('2d', { willReadFrequently: true });
      if (!image || !sample) return;
      const bw = steady.width * zoom;
      const bh = (bw * height) / width;
      // The picture is mirrored like a selfie, so the mouth's horizontal share is taken from the other side.
      const bx = steady.centre.x - bw * (1 - mouthX);
      const by = steady.centre.y - bh * mouthY;
      const k = width / bw;
      sample.save();
      sample.translate(sampler.width, 0);
      sample.scale(-1, 1);
      sample.imageSmoothingQuality = 'high';
      sample.drawImage(image, bx, by, bw, bh, 0, 0, sampler.width, sampler.height);
      sample.restore();
      const pixels = sample.getImageData(0, 0, sampler.width, sampler.height).data;
      const rowH = cell * 0.866;
      ctx.fillStyle = look.ground;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = look.dot;
      ctx.beginPath();
      for (let row = 0; row < sampler.height; row += 1) {
        const offset = row % 2 === 0 ? 0 : cell / 2;
        for (let col = 0; col < sampler.width; col += 1) {
          const p = (row * sampler.width + col) * 4;
          const luma = (0.299 * (pixels[p] ?? 0) + 0.587 * (pixels[p + 1] ?? 0) + 0.114 * (pixels[p + 2] ?? 0)) / 255;
          const tone = Math.round(Math.min(1, Math.max(0, (luma - LUMA_FLOOR) / (LUMA_CEILING - LUMA_FLOOR))) * TONE_STEPS) / TONE_STEPS;
          const radius = cell * 0.62 * Math.sqrt(look.bright ? tone : 1 - tone);
          if (radius < 0.6) continue;
          const x = col * cell + offset;
          const y = row * rowH;
          ctx.moveTo(x + radius, y);
          ctx.arc(x, y, radius, 0, Math.PI * 2);
        }
      }
      ctx.fill();
      const points = footage.frames[i]?.points;
      if (!points) return;
      ctx.save();
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
      const map = (p: Point): Point => ({ x: (p.x - bx) * k, y: (p.y - by) * k });
      if (mesh > 0) {
        const shown = Math.floor(points.length * Math.min(1, mesh));
        ctx.fillStyle = meshColor;
        ctx.beginPath();
        for (let j = 0; j < shown; j += 1) {
          const q = map(points[j] ?? { x: 0, y: 0 });
          ctx.moveTo(q.x + 3.2, q.y);
          ctx.arc(q.x, q.y, 3.2, 0, Math.PI * 2);
        }
        ctx.fill();
      }
      const mouth = trackedMouth(points, map);
      if (rings && mouth) drawRings(ctx, mouth, rings);
      if (contour > 0) {
        // drawLipOverlay sets its own opacity per line, so the entrance grows the lines instead of fading them.
        drawLipOverlay(ctx, points, { line: lineColor, lines: 6, lineWidth: Math.max(2.4, k / 2.6) * Math.min(1, contour) }, map);
      }
      ctx.restore();
    },
    [footage, seconds, width, height, zoom, mouthX, mouthY, cell, look, contour, lineColor, rings, mesh, meshColor, steady, sampler],
  );
  return <canvas ref={ref} width={width} height={height} aria-hidden="true" />;
}
