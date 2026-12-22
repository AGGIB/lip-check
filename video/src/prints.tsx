import { useMemo } from 'react';
import { drawLipPrint, lipPrintLines, type LipPrintInk } from '../../src/render/lipPrint';
import { placeMouth, type Mouth } from '../../src/render/lipShapes';
import { drawnVoice, speakingAt, type Speech } from '../../src/render/speaking';
import { CARD, drawCard } from '../../src/share/drawCard';
import { normaliseMouth, type CardContent } from '../../src/share/cardContent';
import { useDraw } from './canvases';
import { pointsAt, type Footage } from './footage';

/** The lip print in the video: the app's own contour drawing, at an exact time instead of on an animation frame. */

export interface PrintLook {
  readonly line: string;
  readonly cavity: string;
  readonly width: number;
  readonly near?: number;
  readonly far?: number;
}

const TEETH = '#FFFAF4';
const TONGUE = '#FF7A80';
/** Voice kept in the rings: one row every 40 ms, as in the app. */
const HISTORY = 26;
const STEP_MS = 40;

const inkOf = (look: PrintLook): LipPrintInk => ({ line: look.line, cavity: look.cavity, teeth: TEETH, tongue: TONGUE, width: look.width, near: look.near ?? 1, far: look.far ?? 0.35 });

interface PrintBox {
  readonly width: number;
  readonly height: number;
  /** Centre of the mouth and half its width, in canvas pixels. */
  readonly x: number;
  readonly y: number;
  readonly half: number;
  readonly rings: number;
  readonly inside?: number;
  readonly gap?: number;
  readonly swing?: number;
  readonly look: PrintLook;
}

function usePrint(box: PrintBox, mouth: Mouth | null, voice: readonly (readonly number[])[]) {
  const { width, height, x, y, half, rings, inside = 8, gap = 0.09, swing = 1.3, look } = box;
  return useDraw(
    width,
    height,
    (ctx) => {
      if (!mouth) return;
      const placed = placeMouth(mouth, x, y, half);
      drawLipPrint(ctx, lipPrintLines({ mouth: placed, voice, inside, outside: rings, gap, swing }), inkOf(look), placed);
    },
    [width, height, x, y, half, rings, inside, gap, swing, look, mouth, voice],
  );
}

/** A drawn mouth saying a word, its voice running outwards (LivingLips, driven by the video's clock). */
export function SpeakingPrint({ speech, ms, ...box }: PrintBox & { readonly speech: Speech; readonly ms: number }) {
  const { mouth, voice } = useMemo(
    () => ({
      mouth: speakingAt(speech, ms).mouth,
      voice: Array.from({ length: HISTORY }, (_, i) => {
        const at = ms - (HISTORY - 1 - i) * STEP_MS;
        return drawnVoice(at < 0 ? 0 : speakingAt(speech, at).voice, at);
      }),
    }),
    [speech, ms],
  );
  const ref = usePrint(box, mouth, voice);
  return <canvas ref={ref} width={box.width} height={box.height} aria-hidden="true" />;
}

/** The real speaker's mouth as nothing but lines, with a recorded voice around it. */
export function TrackedPrint({ footage, seconds, voice, ...box }: PrintBox & { readonly footage: Footage; readonly seconds: number; readonly voice: readonly (readonly number[])[] }) {
  const mouth = useMemo(() => {
    const points = pointsAt(footage, seconds);
    return points ? normaliseMouth(points) : null;
  }, [footage, seconds]);
  const ref = usePrint(box, mouth, voice);
  return <canvas ref={ref} width={box.width} height={box.height} aria-hidden="true" />;
}

/** The app's collectible card, drawn by its renderer. `reveal` 0..1 grows the print and counts the score. */
export function Card({ card, reveal, className }: { readonly card: CardContent; readonly reveal: number; readonly className?: string }) {
  const ref = useDraw(CARD.width, CARD.height, (ctx) => drawCard(ctx, card, reveal), [card, reveal]);
  return <canvas ref={ref} width={CARD.width} height={CARD.height} className={className} aria-hidden="true" />;
}

interface SpectrumProps {
  readonly rows: readonly (readonly number[])[];
  /** 0..1: how much of the word has been heard. */
  readonly heard: number;
  readonly width: number;
  readonly height: number;
  readonly color: string;
  readonly rest: string;
}

const REST_DOT = 0.12;

/** The word as the listening model gets it: pitch upwards, time to the right, dots as big as the sound is loud. */
export function Spectrum({ rows, heard, width, height, color, rest }: SpectrumProps) {
  const ref = useDraw(
    width,
    height,
    (ctx) => {
      const bands = rows[0]?.length ?? 1;
      const [dx, dy] = [width / rows.length, height / bands];
      const now = heard * rows.length;
      rows.forEach((row, r) => {
        const on = Math.min(1, Math.max(0, now - r));
        row.forEach((level, b) => {
          const size = Math.max(REST_DOT, level * on) * Math.min(dx, dy) * 0.62;
          ctx.fillStyle = level * on > REST_DOT ? color : rest;
          ctx.beginPath();
          ctx.arc((r + 0.5) * dx, height - (b + 0.5) * dy, size, 0, Math.PI * 2);
          ctx.fill();
        });
      });
    },
    [rows, heard, width, height, color, rest],
  );
  return <canvas ref={ref} width={width} height={height} aria-hidden="true" />;
}
