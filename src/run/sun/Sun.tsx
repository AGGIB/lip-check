import { useEffect, useRef, type ReactNode } from 'react';
import { useLatest } from '../../app/useLatest';
import { COUNT, drawRays } from './drawRays';
import { easeRay, rays } from './sunView';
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

const MAX_DPR = 2;
/** Length of a ray that is lit without a voice. */
const LIT = 0.42;
/** A change of this much, a fraction of a pixel, is not worth a new picture. */
const SEEN = 0.006;
/** In the quiet it listens this often. */
const LISTEN_MS = 32;
const INK: Readonly<Record<SunTone, readonly [string, string]>> = {
  plain: ['#ffb92e', '#ffcf6b'],
  good: ['#ff9d1c', '#ffc53a'],
  almost: ['#ffc53a', '#ffe08f'],
  bad: ['#ff7da2', '#ffb3c7'],
};
const SILENCE: readonly number[] = Array.from({ length: 24 }, () => 0);

/**
 * The sun over the run. Its rays are the learner's voice. In the quiet it does not even ask for a frame: each one makes the
 * page go through everything that moves, although the browser moves it alone. The slow turn is such an animation, too.
 */
export function Sun({ tone, filled, spectrum, risen, children }: SunProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const look = useLatest({ tone, filled, spectrum });

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return undefined;
    let lengths: readonly number[] = Array.from({ length: COUNT }, () => 0);
    let drawn: { readonly lengths: readonly number[]; readonly look: string } | null = null;
    let [handle, timer] = [0, 0];
    let before = 0;

    const frame = (now: number): void => {
      const { tone: colour, filled: share, spectrum: voice } = look.current;
      const wanted = share === null ? rays(voice?.() ?? SILENCE, COUNT) : lengths.map((_, i) => (i < share * COUNT ? LIT : 0));
      const passed = now - before;
      before = now;
      lengths = lengths.map((v, i) => easeRay(v, wanted[i] ?? 0, passed));

      const next = `${colour} ${share}`;
      const same = drawn?.look === next && drawn.lengths.every((v, i) => Math.abs(v - lengths[i]!) < SEEN);
      if (same || canvas.width === 0) {
        timer = window.setTimeout(() => frame(performance.now()), LISTEN_MS);
        return;
      }
      drawn = { lengths, look: next };
      drawRays(ctx, canvas.width, lengths, { inks: INK[colour], lit: share === null ? COUNT : share * COUNT });
      handle = requestAnimationFrame(frame);
    };
    // Asking for the size on every frame would cost a layout each time.
    const observer = new ResizeObserver(([entry]) => {
      const size = Math.round((entry?.contentRect.width ?? 0) * Math.min(window.devicePixelRatio || 1, MAX_DPR));
      if (canvas.width === size) return;
      [canvas.width, canvas.height] = [size, size];
      drawn = null;
    });
    observer.observe(canvas);
    handle = requestAnimationFrame(frame);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
      cancelAnimationFrame(handle);
    };
  }, [look]);

  return (
    <div className="sun" data-tone={tone} data-risen={risen}>
      <canvas ref={canvasRef} className="sun__rays" width={0} height={0} aria-hidden="true" />
      <div className="sun__disc">{children}</div>
    </div>
  );
}
