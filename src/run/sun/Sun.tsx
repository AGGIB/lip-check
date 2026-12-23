import { useEffect, useRef, type ReactNode } from 'react';
import { useLatest } from '../../app/useLatest';
import { rays } from './sunView';
import './sun.css';

export type SunTone = 'plain' | 'good' | 'almost' | 'bad';

interface SunProps {
  readonly tone: SunTone;
  /** Share of the rays that are lit while the resting lips are measured; null once the voice moves them. */
  readonly filled: number | null;
  /** Live loudness from low to high pitch, or null without a microphone. */
  readonly spectrum: (() => readonly number[]) | null;
  readonly risen: boolean;
  /** The face: a camera window or a drawn one. */
  readonly children: ReactNode;
}

const COUNT = 28;
const MAX_DPR = 2;
/** The canvas is this many times wider than the sun itself. */
const REACH = 2;
const INK: Readonly<Record<SunTone, readonly [string, string]>> = {
  plain: ['#ffb92e', '#ffcf6b'],
  good: ['#ff9d1c', '#ffc53a'],
  almost: ['#ffc53a', '#ffe08f'],
  bad: ['#ff7da2', '#ffb3c7'],
};
const SILENCE: readonly number[] = Array.from({ length: 24 }, () => 0);

/** The sun over the run. Its rays are the learner's voice. */
export function Sun({ tone, filled, spectrum, risen, children }: SunProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const look = useLatest({ tone, filled, spectrum });

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return undefined;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lengths: readonly number[] = Array.from({ length: COUNT }, () => 0);
    let handle = 0;
    let odd = false;

    const draw = (now: number): void => {
      handle = requestAnimationFrame(draw);
      odd = !odd;
      if (odd) return; // 30 times a second is enough and leaves time for face tracking
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const size = Math.round(canvas.clientWidth * dpr);
      if (size === 0) return;
      if (canvas.width !== size) [canvas.width, canvas.height] = [size, size];
      const { tone: colour, filled: share, spectrum: voice } = look.current;
      const wanted = share === null ? rays(voice?.() ?? SILENCE, COUNT) : Array.from({ length: COUNT }, (_, i) => (i < share * COUNT ? 0.42 : 0));
      lengths = lengths.map((v, i) => v + ((wanted[i] ?? 0) - v) * ((wanted[i] ?? 0) > v ? 0.62 : 0.24));

      const middle = size / 2;
      const radius = size / REACH / 2;
      ctx.clearRect(0, 0, size, size);
      ctx.lineCap = 'round';
      ctx.lineWidth = radius * 0.095;
      const drift = calm ? 0 : now / 26000;
      lengths.forEach((v, i) => {
        const angle = -Math.PI / 2 + (i * 2 * Math.PI) / COUNT + drift;
        const lit = share === null || i < share * COUNT;
        const from = radius * 1.17;
        const to = from + radius * (0.07 + (i % 2 ? 0.05 : 0) + 0.52 * v);
        ctx.strokeStyle = INK[colour][i % 2]!;
        ctx.globalAlpha = lit ? 1 : 0.4;
        ctx.beginPath();
        ctx.moveTo(middle + from * Math.cos(angle), middle + from * Math.sin(angle));
        ctx.lineTo(middle + to * Math.cos(angle), middle + to * Math.sin(angle));
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
    };
    handle = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(handle);
  }, [look]);

  return (
    <div className="sun" data-tone={tone} data-risen={risen}>
      <canvas ref={canvasRef} className="sun__rays" aria-hidden="true" />
      <div className="sun__disc">{children}</div>
    </div>
  );
}
