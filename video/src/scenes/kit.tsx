import type { CSSProperties, ReactNode } from 'react';
import { enter, hash01 } from '../motion';

interface LineProps {
  /** Scene-local time and the moment the line starts rising (seconds). */
  readonly t: number;
  readonly at: number;
  readonly duration?: number;
  /** 0..1: fades the line back once newer lines take over. */
  readonly dim?: number;
  readonly className?: string;
  readonly children: ReactNode;
}

/** A line of type that rises out of its baseline: the video's single entrance, used for every caption. */
export function Line({ t, at, duration = 0.6, dim = 0, className, children }: LineProps) {
  const p = enter(t, at, duration);
  const style: CSSProperties = { transform: `translateY(${(1 - p) * 105}%)`, opacity: 1 - dim * 0.72 };
  return (
    <span className={`line ${className ?? ''}`}>
      <span className="line__inner" style={style}>
        {children}
      </span>
    </span>
  );
}

/** Lines that appear one after another; earlier lines dim when a later one is on screen. */
export function Stack({ t, at, lines, className }: { readonly t: number; readonly at: readonly number[]; readonly lines: readonly string[]; readonly className?: string }) {
  return (
    <div className={className}>
      {lines.map((text, i) => {
        const next = at[i + 1];
        const dim = next === undefined ? 0 : enter(t, next, 0.4);
        return (
          <p key={text} className="display">
            <Line t={t} at={at[i] ?? 0} dim={dim}>
              {text}
            </Line>
          </p>
        );
      })}
    </div>
  );
}

/** A decaying, frame-locked shake for impacts (pixels). */
export function shake(t: number, at: number, amplitude: number, decay = 9): { readonly x: number; readonly y: number } {
  const since = t - at;
  if (since < 0) return { x: 0, y: 0 };
  const frame = Math.floor(since * 30);
  const k = amplitude * Math.exp(-since * decay);
  return { x: (hash01(frame) - 0.5) * 2 * k, y: (hash01(frame + 99) - 0.5) * 2 * k };
}

interface CapHeadProps {
  readonly t: number;
  readonly at?: number;
  readonly lines: readonly string[];
  readonly fine?: string;
  readonly tone?: 'ink' | 'light';
  /** Fine print under the heading's column (product shots), or across the frame on the same edge (full-bleed). */
  readonly fineAt?: 'below' | 'across';
}

/**
 * A capability card, as in the reference launches: a stacked upper-case heading that slams in line by line, and a
 * small block of fine print that says what the picture is showing.
 */
export function CapHead({ t, at = 0, lines, fine, tone = 'ink', fineAt = 'below' }: CapHeadProps) {
  return (
    <div className={`cap cap--${tone} cap--fine-${fineAt}`}>
      <h2 className="cap__head">
        {lines.map((line, i) => (
          <Line key={line} t={t} at={at + i * 0.07} duration={0.42}>
            {line}
          </Line>
        ))}
      </h2>
      {fine ? (
        <p className="cap__fine" style={{ opacity: enter(t, at + 0.28, 0.35) }}>
          {fine}
        </p>
      ) : null}
    </div>
  );
}

interface BracketsProps {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** 0..1: the corners close in from a wider box as they lock on. */
  readonly lock: number;
  readonly color?: string;
  readonly label?: string;
}

/** Tracking corners around what the model is looking at. */
export function Brackets({ x, y, w, h, lock, color = '#FFFAF4', label }: BracketsProps) {
  const grow = (1 - lock) * 70;
  const style: CSSProperties = { left: x - grow, top: y - grow, width: w + grow * 2, height: h + grow * 2, color, opacity: Math.min(1, lock * 1.6) };
  return (
    <div className="brackets" style={style}>
      <i />
      <i />
      <i />
      <i />
      {label ? (
        <span className="brackets__label">
          <b>{label}</b>
        </span>
      ) : null}
    </div>
  );
}

/** A tap on glass: a ring that swells and fades. `p` runs 0..1, outside that nothing is drawn. */
export function TapRing({ x, y, p, size = 150 }: { readonly x: number; readonly y: number; readonly p: number; readonly size?: number }) {
  if (p <= 0 || p >= 1) return null;
  return <span className="tapring" style={{ left: x, top: y, width: size, height: size, opacity: 1 - p, transform: `translate(-50%, -50%) scale(${0.45 + 0.75 * p})` }} />;
}
