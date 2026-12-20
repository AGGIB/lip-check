import { useLayoutEffect, useMemo, useRef, type DependencyList, type RefObject } from 'react';
import { MOUTH_CORNER_LEFT, MOUTH_CORNER_RIGHT } from '../../src/lips/landmarks';
import type { Point } from '../../src/lips/types';
import { drawLipOverlay, LIVE_STYLE, scaleStyle } from '../../src/render/drawLips';
import { CLIP, type ClipScene } from '../../src/share/clipTimeline';
import { drawClipFrame, type ClipContent } from '../../src/share/drawClip';
import { frameIndex, pointsAt, type Footage } from './footage';

/**
 * Canvases that draw synchronously in a layout effect, so a frame is complete as soon as React commits it:
 * the renderer can take the screenshot right after seek(t).
 */
function useDraw(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void, deps: DependencyList): RefObject<HTMLCanvasElement | null> {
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

const mouthCentre = (points: readonly Point[]): Point => {
  const l = points[MOUTH_CORNER_LEFT] ?? { x: 0, y: 0 };
  const r = points[MOUTH_CORNER_RIGHT] ?? { x: 0, y: 0 };
  return { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 };
};

/** Median mouth width and centre over a clip: a steady "camera" that does not breathe with every frame. */
function useSteadyMouth(footage: Footage): { readonly width: number; readonly centre: Point } {
  return useMemo(() => {
    const tracked = footage.frames.flatMap((f) => (f.points ? [f.points] : []));
    const median = (values: number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
    return {
      width: median(tracked.map(mouthWidth)) || 1,
      centre: { x: median(tracked.map((p) => mouthCentre(p).x)), y: median(tracked.map((p) => mouthCentre(p).y)) },
    };
  }, [footage]);
}

interface FaceProps {
  readonly footage: Footage;
  readonly seconds: number;
  readonly width: number;
  readonly height: number;
  /** Box width in mouth widths: how close the selfie camera is. */
  readonly zoom?: number;
  /** Where the mouth sits vertically, as a share of the height. */
  readonly mouthAt?: number;
  readonly overlay?: boolean;
  readonly className?: string;
}

/** The selfie camera as the app shows it: mirrored, lower face, with the live lip contour. */
export function FaceCamera({ footage, seconds, width, height, zoom = 4.2, mouthAt = 0.5, overlay = true, className }: FaceProps) {
  const steady = useSteadyMouth(footage);
  const ref = useDraw(
    width,
    height,
    (ctx) => {
      const i = frameIndex(footage, seconds);
      const image = footage.images[i];
      const points = footage.frames[i]?.points;
      if (!image) return;
      const bw = steady.width * zoom;
      const bh = (bw * height) / width;
      const bx = steady.centre.x - bw / 2;
      const by = steady.centre.y - bh * mouthAt;
      const k = width / bw;
      ctx.save();
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, bx, by, bw, bh, 0, 0, width, height);
      if (overlay && points) {
        drawLipOverlay(ctx, points, scaleStyle(LIVE_STYLE, k / 3.2), (p) => ({ x: (p.x - bx) * k, y: (p.y - by) * k }));
      }
      ctx.restore();
    },
    [footage, seconds, width, height, zoom, mouthAt, overlay, steady],
  );
  return <canvas ref={ref} width={width} height={height} className={className} aria-hidden="true" />;
}

interface LipsArtProps {
  readonly footage: Footage;
  readonly seconds: number;
  readonly width: number;
  readonly height: number;
  /** Mouth width on screen, in canvas pixels. */
  readonly size: number;
  /** 0..1: landmark dots fade in ("the AI is reading"). */
  readonly dots: number;
  /** 0..1 position of the scan line, outside (0, 1) for none. */
  readonly scan: number;
  readonly colors: { readonly lip: string; readonly cavity: string; readonly dot: string; readonly scan: string };
}

const OUTER = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
const INNER = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];

function smoothRing(ctx: CanvasRenderingContext2D, pts: readonly Point[]): void {
  const n = pts.length;
  const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const last = pts[n - 1];
  const first = pts[0];
  if (!last || !first) return;
  const start = mid(last, first);
  ctx.moveTo(start.x, start.y);
  pts.forEach((p, i) => {
    const next = pts[(i + 1) % n] ?? p;
    const m = mid(p, next);
    ctx.quadraticCurveTo(p.x, p.y, m.x, m.y);
  });
  ctx.closePath();
}

/** Big vector lips driven by real landmarks: the shape of the mouth, with no pixels of the face. */
export function LipsArt({ footage, seconds, width, height, size, dots, scan, colors }: LipsArtProps) {
  const steady = useSteadyMouth(footage);
  const ref = useDraw(
    width,
    height,
    (ctx) => {
      const points = pointsAt(footage, seconds);
      if (!points) return;
      const scale = size / steady.width;
      const c = mouthCentre(points);
      const map = (j: number): Point => {
        const p = points[j] ?? c;
        return { x: width / 2 - (p.x - c.x) * scale, y: height / 2 + (p.y - c.y) * scale };
      };
      const outer = OUTER.map(map);
      const inner = INNER.map(map);
      ctx.beginPath();
      smoothRing(ctx, outer);
      smoothRing(ctx, inner);
      ctx.fillStyle = colors.lip;
      ctx.fill('evenodd');
      ctx.beginPath();
      smoothRing(ctx, inner);
      ctx.fillStyle = colors.cavity;
      ctx.fill();
      if (dots > 0) {
        ctx.globalAlpha = dots;
        ctx.fillStyle = colors.dot;
        for (const p of [...outer, ...inner]) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, size / 90, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      if (scan > 0 && scan < 1) {
        // The scan sweeps the mouth only, so it never crosses the type beside it.
        const xs = outer.map((p) => p.x);
        const ys = outer.map((p) => p.y);
        const left = Math.min(...xs) - size * 0.08;
        const right = Math.max(...xs) + size * 0.08;
        const top = Math.min(...ys) - size * 0.06;
        const y = top + (Math.max(...ys) + size * 0.06 - top) * scan;
        const glow = ctx.createLinearGradient(0, y - 90, 0, y);
        glow.addColorStop(0, 'rgba(255, 250, 244, 0)');
        glow.addColorStop(1, 'rgba(255, 250, 244, 0.22)');
        ctx.fillStyle = glow;
        ctx.fillRect(left, y - 90, right - left, 90);
        ctx.fillStyle = colors.scan;
        ctx.fillRect(left, y - 1.5, right - left, 3);
      }
    },
    [footage, seconds, width, height, size, dots, scan, colors, steady],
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
  /** 0..1: the tracked lip contour. */
  readonly contour?: number;
  /** 0..1: how much of the 478-point face mesh has appeared. */
  readonly mesh?: number;
  readonly meshColor?: string;
  readonly className?: string;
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
export function HalftoneFace({ footage, seconds, width, height, zoom, mouthX = 0.5, mouthY = 0.5, cell = 16, look, contour = 0, mesh = 0, meshColor = '#FFFAF4', className }: HalftoneProps) {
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
      if (contour > 0) {
        ctx.globalAlpha = Math.min(1, contour);
        drawLipOverlay(ctx, points, scaleStyle({ ...LIVE_STYLE, stroke: meshColor, inner: meshColor }, Math.max(1.6, k / 2.4)), map);
      }
      ctx.restore();
    },
    [footage, seconds, width, height, zoom, mouthX, mouthY, cell, look, contour, mesh, meshColor, steady, sampler],
  );
  return <canvas ref={ref} width={width} height={height} className={className} aria-hidden="true" />;
}

/** Real measurements of the mouth at a moment, in mouth widths at rest: what the readouts in the video print. */
export function mouthReadout(footage: Footage, seconds: number): { readonly width: number; readonly opening: number } | null {
  const points = pointsAt(footage, seconds);
  if (!points) return null;
  const rest = footage.frames.find((f) => f.points)?.points;
  const base = rest ? mouthWidth(rest) : 0;
  const top = points[13];
  const bottom = points[14];
  if (!base || !top || !bottom) return null;
  return { width: mouthWidth(points) / base, opening: Math.hypot(top.x - bottom.x, top.y - bottom.y) / base };
}
