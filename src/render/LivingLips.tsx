import { useEffect, useRef } from 'react';
import { drawLipPrint, lipPrintLines, type LipPrintInk } from './lipPrint';
import { placeMouth } from './lipShapes';
import { drawnVoice, speakingAt, type Speech } from './speaking';

interface LivingLipsProps {
  readonly speech: Speech;
  readonly line: string;
  /** Mouth width as a share of the canvas width. */
  readonly size: number;
  /** Vertical centre of the mouth, 0–1. */
  readonly centerY?: number;
  readonly ripples: number;
  readonly insideLines?: number;
  readonly gap?: number;
  readonly lineWidth?: number;
  readonly className?: string;
  /** Leave empty when the picture only decorates text that already says the same. */
  readonly label?: string;
}

const MAX_DPR = 2;
const HISTORY = 26;
const STEP_MS = 40;
const INK: Omit<LipPrintInk, 'line' | 'cavity' | 'width'> = { teeth: '#fffaf4', tongue: '#ff7a80', near: 0.95, far: 0.28 };

/** A drawn mouth that says a word on a loop, its voice rippling outwards. Stands still for reduced motion. */
export function LivingLips(props: LivingLipsProps) {
  const { speech, line, size, centerY = 0.5, ripples, insideLines = 6, gap = 0.1, lineWidth = 2, className, label } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return undefined;
    const draw = (ms: number, still: boolean): void => {
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const [w, h] = [Math.round(canvas.clientWidth * dpr), Math.round(canvas.clientHeight * dpr)];
      if (w === 0 || h === 0) return;
      if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
      ctx.clearRect(0, 0, w, h);
      const { mouth } = speakingAt(speech, ms);
      const placed = placeMouth(mouth, w / 2, h * centerY, (w * size) / 2);
      const voice = Array.from({ length: HISTORY }, (_, i) => {
        const at = ms - (HISTORY - 1 - i) * STEP_MS;
        return drawnVoice(at < 0 && !still ? 0 : speakingAt(speech, at).voice, at);
      });
      const lines = lipPrintLines({ mouth: placed, voice, inside: insideLines, outside: ripples, gap, swing: 1.1 });
      drawLipPrint(ctx, lines, { ...INK, line, cavity: line, width: lineWidth * dpr }, placed);
    };

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) {
      const drawStill = (): void => draw(speech.key, true);
      drawStill();
      const observer = new ResizeObserver(drawStill);
      observer.observe(canvas);
      return () => observer.disconnect();
    }
    let handle = 0;
    const start = performance.now();
    const loop = (now: number): void => {
      draw(now - start, false);
      handle = requestAnimationFrame(loop);
    };
    handle = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(handle);
  }, [speech, line, size, centerY, ripples, insideLines, gap, lineWidth]);

  return <canvas ref={canvasRef} className={className} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} />;
}
