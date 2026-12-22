import type { Copy, Lang } from '../copy';
import type { HalftoneLook } from '../canvases';
import { frameIndex, type Footage } from '../footage';
import type { Session, SessionWord } from '../session';

/** What every shot gets: its own clock (seconds since the cut), the copy and the staged session. */
export interface ShotProps {
  readonly t: number;
  readonly copy: Copy;
  readonly lang: Lang;
  readonly session: Session;
}

export const FRAME = { w: 1920, h: 1080 } as const;

export const COLORS = { ink: '#1C1612', paper: '#FFFAF4', night: '#15100D', orange: '#FF6A13', yellow: '#FFC21A', pink: '#FF7DA2' } as const;

/** The two ways the footage is printed: glowing dots at night, ink on paper. */
export const LOOKS = {
  ember: { dot: '#FF6A13', ground: '#15100D', bright: true },
  print: { dot: '#1C1612', ground: '#FFFAF4', bright: false },
} as const satisfies Record<string, HalftoneLook>;

/**
 * A push-in on halftone footage, as a zoom (frame width in mouth widths). The footage plays in slow motion, and the
 * camera only moves when the footage moves on a frame: the picture steps under a dot screen that stays put, as in
 * print. Dots that hold still between steps also cost the encoder almost nothing.
 */
export function pushIn(footage: Footage, zoom: number, from: number, now: number, perFrame: number): number {
  return zoom / (1 + perFrame * (frameIndex(footage, now) - frameIndex(footage, from)));
}

/** The word whose verdict the video follows: WELL said with a V. */
export function mistakeWord(session: Session): SessionWord {
  const word = session.learner.words.find((w) => w.result.status === 'mistake');
  if (!word) throw new Error('the staged session has no mistake');
  return word;
}

/** The recorded word up to now: its newest sound is what the rings nearest the lips carry. */
export function heardSoFar(session: Session, p: number): Session['voice']['rows'] {
  const { rows } = session.voice;
  return rows.slice(0, Math.round(rows.length * Math.min(1, Math.max(0, p))));
}
