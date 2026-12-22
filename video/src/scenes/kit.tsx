import type { CSSProperties, ReactNode } from 'react';
import { enter, hash01 } from '../motion';

interface LineProps {
  /** Scene-local time and the moment the line starts rising (seconds). */
  readonly t: number;
  readonly at: number;
  readonly duration?: number;
  readonly className?: string;
  readonly children: ReactNode;
}

/** A line of type that rises out of its baseline: the video's single entrance, used for every caption. */
export function Line({ t, at, duration = 0.6, className, children }: LineProps) {
  const p = enter(t, at, duration);
  const style: CSSProperties = { transform: `translateY(${(1 - p) * 105}%)` };
  return (
    <span className={`line ${className ?? ''}`}>
      <span className="line__inner" style={style}>
        {children}
      </span>
    </span>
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

/** Clears the ground around type when lines run behind it, like names on a map: wrap the whole block of type. */
export function Halo({ children }: { readonly children: ReactNode }) {
  return (
    <>
      <div className="halo halo--ground" aria-hidden="true">
        {children}
      </div>
      <div className="halo">{children}</div>
    </>
  );
}

interface CapHeadProps {
  readonly t: number;
  readonly at?: number;
  readonly lines: readonly string[];
  readonly fine?: string;
  readonly tone?: 'ink' | 'light';
  /** Fine print under the heading's column (product shots), or across the frame on the same edge (full-bleed). */
  readonly fineAt?: 'below' | 'across';
  /** Lines run behind the type: see Halo. */
  readonly halo?: boolean;
}

/**
 * A capability card, as in the reference launches: a stacked upper-case heading that slams in line by line, and a
 * small block of fine print that says what the picture is showing.
 */
export function CapHead({ t, at = 0, lines, fine, tone = 'ink', fineAt = 'below', halo = false }: CapHeadProps) {
  const card = (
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
  return halo ? <Halo>{card}</Halo> : card;
}

/** A tap on glass: a ring that swells and fades. `p` runs 0..1, outside that nothing is drawn. */
export function TapRing({ x, y, p, size = 150 }: { readonly x: number; readonly y: number; readonly p: number; readonly size?: number }) {
  if (p <= 0 || p >= 1) return null;
  return <span className="tapring" style={{ left: x, top: y, width: size, height: size, opacity: 1 - p, transform: `translate(-50%, -50%) scale(${0.45 + 0.75 * p})` }} />;
}
